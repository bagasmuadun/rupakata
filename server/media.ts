import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ProposedClip, SilenceRange, VideoMeta } from './types.ts';

const execFileAsync = promisify(execFile);

export async function probeVideo(filePath: string): Promise<{
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codec: string;
  size: number;
}> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const data = JSON.parse(stdout);
  const streams: Array<Record<string, unknown>> = data.streams || [];
  const vStream = streams.find((s) => s.codec_type === 'video') as Record<string, unknown> | undefined;
  const aStream = streams.find((s) => s.codec_type === 'audio');

  let width = Number(vStream?.width || 1080);
  let height = Number(vStream?.height || 1920);
  // Check rotation metadata (common for iPhone vertical videos)
  const sideData = (vStream?.side_data_list as Array<Record<string, unknown>> | undefined) || [];
  const rotSide = sideData.find((d) => typeof d.rotation === 'number');
  const tags = (vStream?.tags as Record<string, string> | undefined) || {};
  const rotation = Math.abs(Number(rotSide?.rotation ?? tags.rotate ?? 0));
  if (rotation === 90 || rotation === 270) {
    [width, height] = [height, width];
  }

  let fps = 30;
  const rFrameRate = String(vStream?.r_frame_rate || '30/1');
  if (rFrameRate.includes('/')) {
    const [num, den] = rFrameRate.split('/').map(Number);
    if (den > 0 && num > 0) fps = Math.round((num / den) * 100) / 100;
  }

  const duration = Number(data.format?.duration || vStream?.duration || 0);
  const size = Number(data.format?.size || fs.statSync(filePath).size);
  const codec = String(vStream?.codec_name || 'unknown');

  return {
    duration,
    width,
    height,
    fps: fps > 0 && fps <= 120 ? fps : 30,
    hasAudio: Boolean(aStream),
    codec,
    size,
  };
}

export async function extractWaveform(filePath: string, targetPeaks = 600): Promise<number[]> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', [
      '-v',
      'error',
      '-i',
      filePath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '4000',
      '-f',
      's16le',
      'pipe:1',
    ]);

    const chunks: Buffer[] = [];
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.on('error', () => resolve([]));
    proc.on('close', (code) => {
      if (code !== 0 || chunks.length === 0) {
        resolve([]);
        return;
      }
      const buf = Buffer.concat(chunks);
      const totalSamples = Math.floor(buf.length / 2);
      if (totalSamples === 0) {
        resolve([]);
        return;
      }
      const count = Math.min(targetPeaks, Math.max(80, Math.floor(totalSamples / 40)));
      const blockSize = totalSamples / count;
      const peaks: number[] = [];
      let maxPeak = 0.01;
      for (let i = 0; i < count; i++) {
        const start = Math.floor(i * blockSize);
        const end = Math.min(totalSamples, Math.floor((i + 1) * blockSize));
        let peak = 0;
        for (let j = start; j < end; j++) {
          const val = Math.abs(buf.readInt16LE(j * 2)) / 32768;
          if (val > peak) peak = val;
        }
        peaks.push(peak);
        if (peak > maxPeak) maxPeak = peak;
      }
      resolve(peaks.map((p) => Math.round((p / maxPeak) * 1000) / 1000));
    });
  });
}

export async function extractThumbnails(
  filePath: string,
  outDir: string,
  videoId: string,
  duration: number
): Promise<string[]> {
  const thumbDir = path.join(outDir, `${videoId}_thumbs`);
  fs.mkdirSync(thumbDir, { recursive: true });
  const count = Math.min(24, Math.max(6, Math.ceil(duration / 2)));
  const fps = Math.max(0.2, count / Math.max(duration, 1));

  try {
    await execFileAsync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      filePath,
      '-vf',
      `fps=${fps.toFixed(4)},scale=120:-1`,
      '-q:v',
      '5',
      path.join(thumbDir, 'thumb_%03d.jpg'),
    ]);
    const files = fs
      .readdirSync(thumbDir)
      .filter((f) => f.endsWith('.jpg'))
      .sort();
    return files.map((f) => `/media/${videoId}_thumbs/${f}`);
  } catch {
    return [];
  }
}

export async function detectSilences(
  filePath: string,
  duration: number,
  options: {
    thresholdDb?: number;
    minSilenceSec?: number;
    paddingSec?: number;
  } = {}
): Promise<{
  silences: SilenceRange[];
  proposedClips: ProposedClip[];
  savedSeconds: number;
}> {
  const thresholdDb = options.thresholdDb ?? -32;
  const minSilenceSec = options.minSilenceSec ?? 0.45;
  const paddingSec = options.paddingSec ?? 0.08;

  const stderr = await new Promise<string>((resolve, reject) => {
    const proc = spawn('ffmpeg', [
      '-hide_banner',
      '-i',
      filePath,
      '-vn',
      '-af',
      `silencedetect=noise=${thresholdDb}dB:d=${minSilenceSec}`,
      '-f',
      'null',
      '-',
    ]);
    let err = '';
    proc.stderr.on('data', (chunk) => {
      err += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', () => resolve(err));
  });

  const silences: SilenceRange[] = [];
  let currentStart: number | null = null;
  const lines = stderr.split(/\r?\n/);

  for (const line of lines) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      currentStart = Math.max(0, Number(startMatch[1]));
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/);
    if (endMatch) {
      const end = Math.min(duration, Number(endMatch[1]));
      const start = currentStart ?? Math.max(0, end - Number(endMatch[2]));
      const dur = end - start;
      if (dur >= minSilenceSec * 0.8) {
        silences.push({
          start: round3(start),
          end: round3(end),
          duration: round3(dur),
        });
      }
      currentStart = null;
    }
  }
  if (currentStart !== null && duration - currentStart >= minSilenceSec * 0.8) {
    silences.push({
      start: round3(currentStart),
      end: round3(duration),
      duration: round3(duration - currentStart),
    });
  }

  // Convert silences into kept speech clips with padding
  const proposedClips: ProposedClip[] = [];
  let cursor = 0;
  for (const s of silences) {
    const cutStart = Math.min(duration, s.start + paddingSec);
    const cutEnd = Math.max(0, s.end - paddingSec);
    if (cutEnd <= cutStart) continue;
    if (cutStart - cursor >= 0.12) {
      proposedClips.push({
        sourceStart: round3(cursor),
        sourceEnd: round3(cutStart),
      });
    }
    cursor = Math.max(cursor, cutEnd);
  }
  if (duration - cursor >= 0.12) {
    proposedClips.push({
      sourceStart: round3(cursor),
      sourceEnd: round3(duration),
    });
  }

  if (proposedClips.length === 0) {
    proposedClips.push({ sourceStart: 0, sourceEnd: round3(duration) });
  }

  const keptTotal = proposedClips.reduce((acc, c) => acc + (c.sourceEnd - c.sourceStart), 0);
  const savedSeconds = round3(Math.max(0, duration - keptTotal));

  return { silences, proposedClips, savedSeconds };
}

export async function analyzeUploadedVideo(
  filePath: string,
  uploadsDir: string,
  videoId: string,
  originalName: string
): Promise<VideoMeta> {
  const filename = path.basename(filePath);
  const probe = await probeVideo(filePath);
  const [waveform, thumbnails] = await Promise.all([
    probe.hasAudio ? extractWaveform(filePath, 600) : Promise.resolve([]),
    extractThumbnails(filePath, uploadsDir, videoId, probe.duration),
  ]);

  return {
    id: videoId,
    filename,
    originalName,
    path: filePath,
    url: `/media/${encodeURIComponent(filename)}`,
    duration: round3(probe.duration),
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    hasAudio: probe.hasAudio,
    codec: probe.codec,
    size: probe.size,
    waveform,
    thumbnails,
    createdAt: new Date().toISOString(),
  };
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
