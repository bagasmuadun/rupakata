import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { ColorGrade, ExportRequestPayload } from './types.ts';

export interface ExportJobState {
  jobId: string;
  status: 'uploading' | 'preparing' | 'rendering' | 'done' | 'error';
  progress: number;
  message: string;
  outputUrl?: string;
  outputPath?: string;
  fileSize?: number;
  duration?: number;
  error?: string;
}

function buildColorFilter(grade: ColorGrade): string {
  const filters: string[] = [];
  const brightness = clamp(grade.brightness ?? 0, -0.5, 0.5);
  const contrast = clamp(grade.contrast ?? 1, 0.5, 1.8);
  const saturation = clamp(grade.saturation ?? 1, 0, 2);

  if (Math.abs(brightness) > 0.005 || Math.abs(contrast - 1) > 0.005 || Math.abs(saturation - 1) > 0.005) {
    filters.push(`eq=brightness=${brightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`);
  }

  const warmth = clamp(grade.warmth ?? 0, -1, 1);
  if (Math.abs(warmth) > 0.01) {
    const rm = (warmth * 0.16).toFixed(3);
    const bm = (-warmth * 0.16).toFixed(3);
    filters.push(`colorbalance=rm=${rm}:bm=${bm}`);
  }

  // Curves support (shadows / midtones / highlights + per-channel R/G/B)
  const sh = clamp(grade.curveShadows ?? 0, -0.35, 0.35);
  const md = clamp(grade.curveMidtones ?? 0, -0.35, 0.35);
  const hi = clamp(grade.curveHighlights ?? 0, -0.35, 0.35);
  const cR = clamp(grade.curveR ?? 0, -0.35, 0.35);
  const cG = clamp(grade.curveG ?? 0, -0.35, 0.35);
  const cB = clamp(grade.curveB ?? 0, -0.35, 0.35);

  const curveParts: string[] = [];
  if (Math.abs(sh) > 0.008 || Math.abs(md) > 0.008 || Math.abs(hi) > 0.008) {
    const p1y = clamp(0.25 + sh, 0.02, 0.98).toFixed(3);
    const p2y = clamp(0.5 + md, 0.02, 0.98).toFixed(3);
    const p3y = clamp(0.75 + hi, 0.02, 0.98).toFixed(3);
    curveParts.push(`master='0/0 0.25/${p1y} 0.5/${p2y} 0.75/${p3y} 1/1'`);
  }
  if (Math.abs(cR) > 0.008) {
    curveParts.push(`r='0/0 0.5/${clamp(0.5 + cR, 0.05, 0.95).toFixed(3)} 1/1'`);
  }
  if (Math.abs(cG) > 0.008) {
    curveParts.push(`g='0/0 0.5/${clamp(0.5 + cG, 0.05, 0.95).toFixed(3)} 1/1'`);
  }
  if (Math.abs(cB) > 0.008) {
    curveParts.push(`b='0/0 0.5/${clamp(0.5 + cB, 0.05, 0.95).toFixed(3)} 1/1'`);
  }
  if (curveParts.length > 0) {
    filters.push(`curves=${curveParts.join(':')}`);
  }

  // HSL per warna via FFmpeg huesaturation filter
  if (grade.hsl) {
    const colorMap: Record<string, string> = {
      red: 'r',
      yellow: 'y',
      green: 'g',
      cyan: 'c',
      blue: 'b',
      magenta: 'm',
    };
    for (const [key, adj] of Object.entries(grade.hsl)) {
      if (!adj) continue;
      const hue = clamp(adj.hue ?? 0, -30, 30);
      const sat = clamp((adj.sat ?? 0) / 100, -1, 1);
      const lum = clamp((adj.lum ?? 0) / 100, -0.5, 0.5);
      if (Math.abs(hue) < 0.5 && Math.abs(sat) < 0.02 && Math.abs(lum) < 0.02) continue;
      const code = colorMap[key];
      if (code) {
        filters.push(
          `huesaturation=hue=${hue.toFixed(1)}:saturation=${sat.toFixed(3)}:intensity=${lum.toFixed(3)}:colors=${code}`
        );
      } else if (key === 'orange') {
        filters.push(
          `huesaturation=hue=${hue.toFixed(1)}:saturation=${(sat * 0.65).toFixed(3)}:intensity=${(lum * 0.65).toFixed(3)}:colors=r+y`
        );
      } else if (key === 'purple') {
        filters.push(
          `huesaturation=hue=${hue.toFixed(1)}:saturation=${(sat * 0.65).toFixed(3)}:intensity=${(lum * 0.65).toFixed(3)}:colors=b+m`
        );
      }
    }
  }

  return filters.join(',');
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function resolveAssetPath(urlOrFile: string, sfxDir: string, bgmDir: string, uploadsDir: string): string | null {
  if (!urlOrFile) return null;
  if (urlOrFile.startsWith('/assets-sfx/')) {
    const name = decodeURIComponent(urlOrFile.replace('/assets-sfx/', ''));
    const full = path.join(sfxDir, name);
    return fs.existsSync(full) ? full : null;
  }
  if (urlOrFile.startsWith('/assets-bgm/')) {
    const name = decodeURIComponent(urlOrFile.replace('/assets-bgm/', ''));
    const full = path.join(bgmDir, name);
    return fs.existsSync(full) ? full : null;
  }
  if (urlOrFile.startsWith('/media/')) {
    const name = decodeURIComponent(urlOrFile.replace('/media/', ''));
    const full = path.join(uploadsDir, name);
    return fs.existsSync(full) ? full : null;
  }
  const direct = path.join(sfxDir, path.basename(urlOrFile));
  return fs.existsSync(direct) ? direct : null;
}

function sanitizeFilename(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'rupakata-video'
  );
}

export async function runExportJob(options: {
  payload: ExportRequestPayload;
  videoPath: string;
  hasVideoAudio: boolean;
  frameDir: string;
  exportsDir: string;
  sfxDir: string;
  bgmDir: string;
  uploadsDir: string;
  onUpdate: (state: Partial<ExportJobState>) => void;
}): Promise<ExportJobState> {
  const { payload, videoPath, hasVideoAudio, frameDir, exportsDir, sfxDir, bgmDir, uploadsDir, onUpdate } = options;

  fs.mkdirSync(exportsDir, { recursive: true });
  const width = payload.width || 1080;
  const height = payload.height || 1920;
  const fps = payload.fps || 30;
  const safeName = sanitizeFilename(payload.projectTitle || 'rupakata');
  const outFilename = `${safeName}_${Date.now()}.mp4`;
  const outPath = path.join(exportsDir, outFilename);

  const validClips = (payload.clips || []).filter((c) => c.sourceEnd - c.sourceStart >= 0.05);
  if (validClips.length === 0) {
    throw new Error('Tidak ada klip video yang bisa diekspor.');
  }

  const totalDuration = validClips.reduce((acc, c) => acc + (c.sourceEnd - c.sourceStart) / Math.max(0.25, c.speed || 1), 0);

  onUpdate({ status: 'preparing', progress: 12, message: 'Menyiapkan filter timeline & audio...' });

  // Deduplicate extra audio files to keep FFmpeg input count lean
  const extraInputs: Array<{ path: string; index: number }> = [];
  const pathToInputIndex = new Map<string, number>();

  // Input 0 is always the source video
  let nextInputIdx = 1;

  // Optional Input for caption concat sequence
  let captionInputIdx: number | null = null;
  let ffconcatPath: string | null = null;
  if (payload.captionMode === 'frames' && payload.captionFrames && payload.captionFrames.length > 0) {
    ffconcatPath = path.join(frameDir, 'captions.ffconcat');
    const lines = ['ffconcat version 1.0'];
    for (const f of payload.captionFrames) {
      const fullFrame = path.join(frameDir, f.filename);
      if (!fs.existsSync(fullFrame)) continue;
      lines.push(`file '${fullFrame.replace(/'/g, "'\\''")}'`);
      lines.push(`duration ${Math.max(0.01, f.duration).toFixed(4)}`);
    }
    const last = payload.captionFrames[payload.captionFrames.length - 1];
    const lastFull = path.join(frameDir, last.filename);
    if (fs.existsSync(lastFull)) {
      lines.push(`file '${lastFull.replace(/'/g, "'\\''")}'`);
    }
    fs.writeFileSync(ffconcatPath, lines.join('\n') + '\n', 'utf-8');
    captionInputIdx = nextInputIdx++;
  }

  const registerFile = (filePath: string) => {
    const existing = pathToInputIndex.get(filePath);
    if (existing !== undefined) return existing;
    const idx = nextInputIdx++;
    pathToInputIndex.set(filePath, idx);
    extraInputs.push({ path: filePath, index: idx });
    return idx;
  };

  const sfxItems = (payload.sfxEvents || [])
    .filter((s) => !s.muted && s.volume > 0.005 && s.start >= 0 && s.start <= totalDuration + 0.5)
    .map((s) => {
      const resolved = resolveAssetPath(s.sfxUrl || s.sfxFile || '', sfxDir, bgmDir, uploadsDir);
      return resolved ? { ...s, filePath: resolved, inputIdx: registerFile(resolved) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const bgmItems = (payload.audioClips || [])
    .filter((a) => !a.muted && a.volume > 0.005 && a.duration > 0.05)
    .map((a) => {
      const resolved = resolveAssetPath(a.url, sfxDir, bgmDir, uploadsDir);
      return resolved ? { ...a, filePath: resolved, inputIdx: registerFile(resolved) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Build filter_complex
  const fc: string[] = [];

  // 1. Per-clip video & audio trimming
  const vLabels: string[] = [];
  const aLabels: string[] = [];

  validClips.forEach((clip, i) => {
    const speed = clamp(clip.speed || 1, 0.5, 2.0);
    const clipDur = (clip.sourceEnd - clip.sourceStart) / speed;
    const zoom = clamp(clip.zoom || 1, 1, 1.5);
    const scaledW = Math.round(width * zoom);
    const scaledH = Math.round(height * zoom);
    const setPts = speed === 1 ? 'PTS-STARTPTS' : `(PTS-STARTPTS)/${speed.toFixed(4)}`;

    const vLabel = `[v${i}]`;
    fc.push(
      `[0:v]trim=start=${clip.sourceStart.toFixed(4)}:end=${clip.sourceEnd.toFixed(4)},setpts=${setPts},scale=${scaledW}:${scaledH}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps}${vLabel}`
    );
    vLabels.push(vLabel);

    const aLabel = `[a${i}]`;
    if (hasVideoAudio && !clip.muted && (clip.volume ?? 1) > 0.005) {
      const fadeOutStart = Math.max(0, clipDur - 0.014);
      const tempoFilter = speed !== 1 ? `,atempo=${speed.toFixed(4)}` : '';
      fc.push(
        `[0:a]atrim=start=${clip.sourceStart.toFixed(4)}:end=${clip.sourceEnd.toFixed(4)},asetpts=PTS-STARTPTS${tempoFilter},aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clamp(clip.volume ?? 1, 0, 2).toFixed(3)},afade=t=in:st=0:d=0.012,afade=t=out:st=${fadeOutStart.toFixed(4)}:d=0.012${aLabel}`
      );
    } else {
      fc.push(
        `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${clipDur.toFixed(4)},asetpts=PTS-STARTPTS${aLabel}`
      );
    }
    aLabels.push(aLabel);
  });

  // Concat video and base audio
  if (validClips.length === 1) {
    fc.push(`${vLabels[0]}null[vconcat]`);
    fc.push(`${aLabels[0]}anull[abase]`);
  } else {
    const interleaved = validClips.map((_, i) => `${vLabels[i]}${aLabels[i]}`).join('');
    fc.push(`${interleaved}concat=n=${validClips.length}:v=1:a=1[vconcat][abase]`);
  }

  // 2. Manual Cinema Camera (Zoom + Pan + Tilt/Rotation + 6 Easing Curves!)
  let cameraFilter = '';
  const kfs =
    payload.cameraEnabled !== false && payload.cameraKeyframes && payload.cameraKeyframes.length > 0
      ? [...payload.cameraKeyframes].sort((a, b) => a.time - b.time)
      : [];

  if (kfs.length > 0) {
    const buildEasedExpr = (getter: (k: typeof kfs[0]) => number, timeVar: 'time' | 't' = 'time'): string => {
      if (kfs.length === 1) return getter(kfs[0]).toFixed(4);
      let expr = getter(kfs[kfs.length - 1]).toFixed(4);
      for (let i = kfs.length - 2; i >= 0; i--) {
        const a = kfs[i];
        const b = kfs[i + 1];
        const v0 = getter(a);
        const v1 = getter(b);
        const dv = v1 - v0;
        const span = Math.max(0.01, b.time - a.time);
        const p = `max(0,min(1,(${timeVar}-${a.time.toFixed(3)})/${span.toFixed(3)}))`;
        const easing = b.easing || 'smooth';
        let easedP = p;
        if (easing === 'hold') {
          easedP = `gte(${timeVar},${b.time.toFixed(3)})`;
        } else if (easing === 'snappy') {
          easedP = `(1-pow(1-${p},3.8))`;
        } else if (easing === 'cinema') {
          easedP = `(1-pow(2,-9*${p}))`;
        } else if (easing === 'elastic') {
          easedP = `(1+2.25*pow(${p}-1,3)+1.25*pow(${p}-1,2))`;
        } else if (easing === 'smooth') {
          easedP = `if(lt(${p},0.5),4*pow(${p},3),1-pow(-2*${p}+2,3)/2)`;
        }
        const lerp = `${v0.toFixed(4)}+(${dv.toFixed(4)})*${easedP}`;
        expr = `if(lt(${timeVar},${b.time.toFixed(3)}),${lerp},${expr})`;
      }
      return `if(lt(${timeVar},${kfs[0].time.toFixed(3)}),${getter(kfs[0]).toFixed(4)},${expr})`;
    };

    const hasRotation = kfs.some((k) => Math.abs(k.rotation || 0) > 0.05);
    const zExpr = buildEasedExpr((k) => {
      const rot = Math.abs(k.rotation || 0);
      const minZ = rot > 0.05 ? Math.cos((rot * Math.PI) / 180) + Math.sin((rot * Math.PI) / 180) * 1.78 : 1;
      return clamp(Math.max(minZ, k.zoom || 1), 1, 2.2);
    }, 'time');
    const pxExpr = buildEasedExpr((k) => clamp(k.panX || 0, -0.3, 0.3), 'time');
    const pyExpr = buildEasedExpr((k) => clamp(k.panY || 0, -0.3, 0.3), 'time');

    const parts: string[] = [];
    if (hasRotation) {
      const rExpr = buildEasedExpr((k) => (clamp(k.rotation || 0, -8, 8) * Math.PI) / 180, 't');
      parts.push(`rotate=a='${rExpr}':ow=iw:oh=ih:fillcolor=black`);
    }
    parts.push(
      `zoompan=z='${zExpr}':x='max(0,min(iw-iw/zoom,iw/2-(iw/zoom/2)+(${pxExpr})*iw))':y='max(0,min(ih-ih/zoom,ih/2-(ih/zoom/2)+(${pyExpr})*ih))':d=1:s=${width}x${height}:fps=${fps}`
    );
    cameraFilter = parts.join(',');
  }

  if (cameraFilter) {
    fc.push(`[vconcat]${cameraFilter}[vcam]`);
  } else {
    fc.push(`[vconcat]null[vcam]`);
  }

  // 3. Color grade
  const colorFilter = buildColorFilter(payload.colorGrade || ({} as ColorGrade));
  if (colorFilter) {
    fc.push(`[vcam]${colorFilter}[vgraded]`);
  } else {
    fc.push(`[vcam]null[vgraded]`);
  }

  // 4. Caption & Overlay 1/2 PNG sequence (exact WYSIWYG from browser Canvas 2D renderer!)
  if (captionInputIdx !== null) {
    fc.push(`[${captionInputIdx}:v]format=rgba,fps=${fps}[vcap]`);
    fc.push(`[vgraded][vcap]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[vout]`);
  } else {
    fc.push(`[vgraded]format=yuv420p[vout]`);
  }

  // 4. Audio mixing (Base + SFX teks + Suara 1 BGM/SFX)
  const mixLabels: string[] = ['[abase]'];
  // Prepare split counts for reused input indices
  const usageCounts = new Map<number, number>();
  for (const s of sfxItems) usageCounts.set(s.inputIdx, (usageCounts.get(s.inputIdx) || 0) + 1);
  for (const b of bgmItems) usageCounts.set(b.inputIdx, (usageCounts.get(b.inputIdx) || 0) + 1);

  const splitQueue = new Map<number, string[]>();
  for (const [idx, count] of usageCounts.entries()) {
    if (count === 1) {
      splitQueue.set(idx, [`[${idx}:a]`]);
    } else {
      const outs: string[] = [];
      for (let k = 0; k < count; k++) outs.push(`[spl_${idx}_${k}]`);
      fc.push(`[${idx}:a]asplit=${count}${outs.join('')}`);
      splitQueue.set(idx, outs);
    }
  }

  const nextStreamFor = (idx: number) => splitQueue.get(idx)!.shift()!;

  sfxItems.forEach((s, i) => {
    const delayMs = Math.max(0, Math.round(s.start * 1000));
    const lbl = `[sfx_${i}]`;
    const src = nextStreamFor(s.inputIdx);
    fc.push(
      `${src}aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clamp(s.volume, 0, 2).toFixed(3)},adelay=${delayMs}|${delayMs}${lbl}`
    );
    mixLabels.push(lbl);
  });

  bgmItems.forEach((b, i) => {
    const delayMs = Math.max(0, Math.round(b.start * 1000));
    const trimStart = Math.max(0, b.sourceStart || 0);
    const dur = Math.max(0.05, Math.min(b.duration, totalDuration - b.start + 0.5));
    const fadeIn = Math.max(0, b.fadeIn || 0);
    const fadeOut = Math.max(0, b.fadeOut || 0);
    const lbl = `[bgm_${i}]`;
    const src = nextStreamFor(b.inputIdx);
    let chain = `${src}atrim=start=${trimStart.toFixed(3)}:duration=${dur.toFixed(3)},asetpts=PTS-STARTPTS,aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clamp(b.volume, 0, 2).toFixed(3)}`;
    if (fadeIn > 0.01) chain += `,afade=t=in:st=0:d=${fadeIn.toFixed(3)}`;
    if (fadeOut > 0.01 && dur > fadeOut) chain += `,afade=t=out:st=${(dur - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`;
    if (delayMs > 0) chain += `,adelay=${delayMs}|${delayMs}`;
    fc.push(`${chain}${lbl}`);
    mixLabels.push(lbl);
  });

  if (mixLabels.length === 1) {
    fc.push(`[abase]alimiter=limit=0.95[aout]`);
  } else {
    fc.push(
      `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`
    );
  }

  // Write filter_complex to script file to avoid OS arg-length limits on long videos with 100+ SFX!
  const filterScriptPath = path.join(frameDir, 'filter_complex.txt');
  fs.writeFileSync(filterScriptPath, fc.join(';\n'), 'utf-8');

  // Build input args
  const baseArgs: string[] = ['-y', '-hide_banner', '-i', videoPath];
  if (ffconcatPath) {
    baseArgs.push('-f', 'concat', '-safe', '0', '-i', ffconcatPath);
  }
  for (const inp of extraInputs) {
    baseArgs.push('-i', inp.path);
  }

  const qualityBitrate =
    payload.quality === 'high' ? '12M' : payload.quality === 'draft' ? '4M' : '8M';
  const qualityCrf = payload.quality === 'high' ? '18' : payload.quality === 'draft' ? '26' : '21';

  const runEncoder = (useHardware: boolean) =>
    new Promise<void>((resolve, reject) => {
      const args = [
        ...baseArgs,
        '-/filter_complex',
        filterScriptPath,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-t',
        totalDuration.toFixed(3),
        ...(useHardware
          ? ['-c:v', 'h264_videotoolbox', '-b:v', qualityBitrate, '-profile:v', 'high', '-allow_sw', '1']
          : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', qualityCrf]),
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        '-progress',
        'pipe:1',
        outPath,
      ];

      onUpdate({
        status: 'rendering',
        progress: 20,
        message: useHardware ? 'Rendering 9:16 MP4 (Apple Silicon GPU)...' : 'Rendering 9:16 MP4 (libx264)...',
      });

      const proc = spawn('ffmpeg', args);
      let stderrBuf = '';

      proc.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString();
        const match = text.match(/out_time_us=(\d+)/) || text.match(/out_time_ms=(\d+)/);
        if (match) {
          const sec = Number(match[1]) / 1_000_000;
          const pct = Math.min(97, Math.round(20 + (sec / Math.max(0.5, totalDuration)) * 77));
          onUpdate({
            status: 'rendering',
            progress: pct,
            message: `Rendering ${Math.min(100, Math.round((sec / Math.max(0.5, totalDuration)) * 100))}% (${sec.toFixed(1)}s / ${totalDuration.toFixed(1)}s)`,
          });
        }
      });

      proc.stderr.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString();
        if (stderrBuf.length > 12000) stderrBuf = stderrBuf.slice(-12000);
      });

      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outPath)) {
          resolve();
        } else {
          reject(new Error(`FFmpeg gagal (code ${code}): ${stderrBuf.slice(-600)}`));
        }
      });
    });

  try {
    await runEncoder(true);
  } catch (hwErr) {
    console.warn('VideoToolbox failed, falling back to libx264:', hwErr);
    await runEncoder(false);
  }

  const stat = fs.statSync(outPath);
  const finalState: ExportJobState = {
    jobId: payload.jobId,
    status: 'done',
    progress: 100,
    message: 'Export selesai! Siap diunduh.',
    outputUrl: `/exports/${encodeURIComponent(outFilename)}`,
    outputPath: outPath,
    fileSize: stat.size,
    duration: Math.round(totalDuration * 100) / 100,
  };
  onUpdate(finalState);
  return finalState;
}
