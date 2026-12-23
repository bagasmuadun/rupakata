import type { RupaKataProject } from '../types.ts';
import { getActiveCueAtTime, renderCaptionToCanvas } from './captionRenderer.ts';
import { preloadOverlayImages, renderOverlaysToCanvas } from './overlayRenderer.ts';
import { personSegmenter } from './personSegmenter.ts';
import { getTotalTimelineDuration, timelineToSource } from './timeMapping.ts';

export interface ExportProgressUpdate {
  phase: 'frames' | 'uploading' | 'rendering' | 'done' | 'error';
  progress: number;
  message: string;
  outputUrl?: string;
  fileSize?: number;
  duration?: number;
  error?: string;
}

interface TimelineSlice {
  time: number;
  duration: number;
  isBlank: boolean;
}

/**
 * Build smart variable-duration slices covering BOTH Captions AND Overlay 1/2 motion graphics:
 * - Blank transparent gaps = single reused blank.png frame
 * - Active caption/overlay animation entrances/exits = crisp 15-20fps frames
 * - Steady holds = single static frame (super fast!)
 */
function buildCompositeSlices(
  project: RupaKataProject,
  totalDuration: number,
  includeCaptions: boolean,
  includeOverlays: boolean
): TimelineSlice[] {
  const cues = includeCaptions ? [...project.captions].sort((a, b) => a.start - b.start) : [];
  const overlays = includeOverlays ? [...(project.overlays || [])].sort((a, b) => a.start - b.start) : [];
  const style = project.captionStyle;
  const motionDur = Math.max(0.06, style.motionDuration || 0.18);

  // Collect all active intervals
  const rawIntervals: Array<{ start: number; end: number; dynamicStep: number }> = [];
  const depthStep = 0.067; // ~15fps cutout tracking so moving head/body stays synced during hold
  for (const c of cues) {
    const s = Math.max(0, c.start);
    const e = Math.min(totalDuration, c.end);
    if (e - s < 0.02) continue;
    rawIntervals.push({ start: s, end: Math.min(e, s + motionDur), dynamicStep: style.motion === 'none' ? 0.5 : 0.06 });
    if (style.layout === 'single-word' || style.motion === 'karaoke') {
      for (const w of c.words) {
        if (w.start >= s && w.start < e) {
          rawIntervals.push({ start: w.start, end: Math.min(e, w.start + 0.14), dynamicStep: 0.06 });
        }
      }
    }
    rawIntervals.push({ start: s, end: e, dynamicStep: style.behindSubject ? depthStep : 10 });
  }
  for (const ov of overlays) {
    const s = Math.max(0, ov.start);
    const e = Math.min(totalDuration, ov.start + ov.duration);
    if (e - s < 0.02) continue;
    // Count-up stats / progress bars / list stagger animate for first 1.0s
    const animDur =
      ov.templateId === 'stat-counter' || ov.templateId === 'progress-bar' || ov.templateId === 'list-poin'
        ? 1.05
        : ov.templateId === 'cta-pill'
          ? e - s
          : 0.36;
    rawIntervals.push({ start: s, end: Math.min(e, s + animDur), dynamicStep: 0.08 });
    rawIntervals.push({ start: Math.max(s, e - 0.24), end: e, dynamicStep: 0.08 });
    rawIntervals.push({ start: s, end: e, dynamicStep: ov.behindSubject ? depthStep : 10 });
  }

  // Merge active cover bounds to identify blank gaps
  const boundaries = new Set<number>([0, Math.round(totalDuration * 1000) / 1000]);
  for (const it of rawIntervals) {
    boundaries.add(Math.round(it.start * 1000) / 1000);
    boundaries.add(Math.round(it.end * 1000) / 1000);
  }
  const sortedBounds = [...boundaries].sort((a, b) => a - b);

  const slices: TimelineSlice[] = [];
  for (let i = 0; i < sortedBounds.length - 1; i++) {
    const a = sortedBounds[i];
    const b = sortedBounds[i + 1];
    if (b - a < 0.015) continue;
    const mid = (a + b) / 2;

    const covering = rawIntervals.filter((it) => it.start <= mid && it.end >= mid);
    if (covering.length === 0) {
      slices.push({ time: a, duration: b - a, isBlank: true });
    } else {
      const minStep = Math.min(...covering.map((it) => it.dynamicStep));
      if (minStep >= 5) {
        slices.push({ time: a, duration: b - a, isBlank: false });
      } else {
        for (let t = a; t < b - 0.01; t += minStep) {
          const dt = Math.min(minStep, b - t);
          slices.push({ time: t, duration: dt, isBlank: false });
        }
      }
    }
  }

  // Merge consecutive blank slices
  const compact: TimelineSlice[] = [];
  for (const sl of slices) {
    const prev = compact[compact.length - 1];
    if (prev && prev.isBlank && sl.isBlank) {
      prev.duration += sl.duration;
    } else {
      compact.push({ ...sl });
    }
  }
  return compact;
}

export async function exportProjectToMp4(
  project: RupaKataProject,
  options: {
    width?: number;
    height?: number;
    fps?: number;
    quality: 'draft' | 'standard' | 'high';
    includeCaptions: boolean;
    includeOverlays?: boolean;
    includeSfx: boolean;
    includeBgm: boolean;
  },
  onProgress: (update: ExportProgressUpdate) => void
): Promise<ExportProgressUpdate> {
  if (!project.video) {
    throw new Error('Belum ada video di timeline.');
  }

  const width = options.width || 1080;
  const height = options.height || 1920;
  const fps = options.fps || 30;
  const totalDuration = getTotalTimelineDuration(project.clips);
  const includeOverlays = options.includeOverlays !== false;

  try {
    await document.fonts.ready;
    if (includeOverlays && project.overlays?.length > 0) {
      await preloadOverlayImages(project.overlays);
    }
  } catch {
    // ignore
  }

  onProgress({ phase: 'frames', progress: 3, message: 'Inisialisasi job export...' });
  const initRes = await fetch('/api/export/init', { method: 'POST' });
  const { jobId } = (await initRes.json()) as { jobId: string };
  if (!jobId) throw new Error('Gagal membuat job export.');

  const captionFramesMeta: Array<{ filename: string; duration: number }> = [];
  const hasVisualLayers =
    (options.includeCaptions && project.captions.length > 0) ||
    (includeOverlays && (project.overlays?.length || 0) > 0);
  const needsPersonDepth =
    (options.includeCaptions && Boolean(project.captionStyle.behindSubject)) ||
    (includeOverlays && (project.overlays || []).some((o) => o.behindSubject));

  let depthVideo: HTMLVideoElement | null = null;
  let cutoutCanvas: HTMLCanvasElement | null = null;
  let cutoutCtx: CanvasRenderingContext2D | null = null;
  if (needsPersonDepth) {
    onProgress({ phase: 'frames', progress: 4, message: 'Memuat AI Segmenter (Di Belakang Subjek)...' });
    const seg = await personSegmenter.ensureLoaded();
    if (seg) {
      depthVideo = document.createElement('video');
      depthVideo.src = project.video.url;
      depthVideo.muted = true;
      depthVideo.playsInline = true;
      depthVideo.crossOrigin = 'anonymous';
      await new Promise<void>((resolve) => {
        depthVideo!.onloadeddata = () => resolve();
        depthVideo!.onerror = () => resolve();
      });
      cutoutCanvas = document.createElement('canvas');
      cutoutCanvas.width = Math.min(540, width);
      cutoutCanvas.height = Math.min(960, height);
      cutoutCtx = cutoutCanvas.getContext('2d');
    }
  }

  const seekDepthVideo = async (timelineTime: number) => {
    if (!depthVideo) return;
    const mapped = timelineToSource(project.clips, timelineTime);
    if (!mapped) return;
    const targetT = Math.max(0, Math.min(depthVideo.duration || mapped.sourceTime, mapped.sourceTime));
    if (Math.abs(depthVideo.currentTime - targetT) < 0.025) return;
    await new Promise<void>((resolve) => {
      const done = () => {
        depthVideo!.removeEventListener('seeked', done);
        resolve();
      };
      depthVideo!.addEventListener('seeked', done);
      depthVideo!.currentTime = targetT;
      setTimeout(done, 350);
    });
  };

  if (hasVisualLayers) {
    const cues = options.includeCaptions ? [...project.captions].sort((a, b) => a.start - b.start) : [];
    const overlays = includeOverlays ? project.overlays || [] : [];
    const slices = buildCompositeSlices(project, totalDuration, options.includeCaptions, includeOverlays);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, width, height);
    const blankDataUrl = canvas.toDataURL('image/png');
    await fetch(`/api/export/${jobId}/frames`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frames: [{ filename: 'blank.png', dataUrl: blankDataUrl }] }),
    });

    const batch: Array<{ filename: string; dataUrl: string }> = [];
    let frameCounter = 0;

    for (let i = 0; i < slices.length; i++) {
      const slice = slices[i];
      if (slice.isBlank) {
        captionFramesMeta.push({ filename: 'blank.png', duration: slice.duration });
      } else {
        ctx.clearRect(0, 0, width, height);
        const cue = options.includeCaptions && cues.length > 0 ? getActiveCueAtTime(cues, slice.time) : null;
        const behindOvs = includeOverlays ? overlays.filter((o) => o.behindSubject) : [];
        const frontOvs = includeOverlays ? overlays.filter((o) => !o.behindSubject) : [];

        // 1. Draw behind-subject layers (overlays + caption marked Di Belakang Subjek)
        if (behindOvs.length > 0) {
          renderOverlaysToCanvas(ctx, width, height, behindOvs, slice.time);
        }
        if (cue && project.captionStyle.behindSubject) {
          renderCaptionToCanvas(ctx, width, height, cue, project.captionStyle, slice.time, { clear: false });
        }

        // 2. Composite AI Person Cutout mask (head, hair & body!) right over behind layers
        if (needsPersonDepth && depthVideo && cutoutCanvas && cutoutCtx) {
          const hasBehindAtMoment =
            behindOvs.some((o) => slice.time >= o.start && slice.time <= o.start + o.duration) ||
            Boolean(cue && project.captionStyle.behindSubject);
          if (hasBehindAtMoment) {
            await seekDepthVideo(slice.time);
            const cg = project.colorGrade;
            const b = 1 + (cg.brightness || 0) * 1.1 + (cg.curveMidtones || 0) * 0.6;
            const c = (cg.contrast || 1) + (cg.curveHighlights || 0) * 0.35 - (cg.curveShadows || 0) * 0.25;
            const s = cg.saturation ?? 1;
            const sepia = cg.warmth > 0 ? cg.warmth * 0.25 : 0;
            const hue = cg.warmth < 0 ? cg.warmth * 18 : 0;
            const exportVideoFilter = `brightness(${Math.max(0.2, b).toFixed(3)}) contrast(${Math.max(0.4, c).toFixed(3)}) saturate(${Math.max(0, s).toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)`;
            const ok = personSegmenter.renderCutout(cutoutCtx, depthVideo, cutoutCanvas.width, cutoutCanvas.height, {
              featherPx: project.captionStyle.depthFeather ?? 3,
              threshold: 0.48,
              videoFilter: exportVideoFilter,
            });
            if (ok) {
              ctx.drawImage(cutoutCanvas, 0, 0, width, height);
            }
          }
        }

        // 3. Draw normal front layers on top of person cutout
        if (cue && !project.captionStyle.behindSubject) {
          renderCaptionToCanvas(ctx, width, height, cue, project.captionStyle, slice.time, { clear: false });
        }
        if (frontOvs.length > 0) {
          renderOverlaysToCanvas(ctx, width, height, frontOvs, slice.time);
        }

        const filename = `ov_${String(frameCounter++).padStart(4, '0')}.png`;
        batch.push({ filename, dataUrl: canvas.toDataURL('image/png') });
        captionFramesMeta.push({ filename, duration: slice.duration });
      }

      if (batch.length >= 16) {
        await fetch(`/api/export/${jobId}/frames`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ frames: batch }),
        });
        batch.length = 0;
        const pct = Math.round(5 + ((i + 1) / slices.length) * 18);
        onProgress({
          phase: 'uploading',
          progress: pct,
          message: `Menyiapkan frame caption & overlay ${i + 1}/${slices.length}...`,
        });
      }
    }

    if (batch.length > 0) {
      await fetch(`/api/export/${jobId}/frames`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frames: batch }),
      });
    }
  }

  onProgress({ phase: 'rendering', progress: 24, message: 'Memulai render FFmpeg 9:16...' });

  const startRes = await fetch(`/api/export/${jobId}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jobId,
      videoId: project.video.id,
      projectTitle: project.title,
      width,
      height,
      fps,
      quality: options.quality,
      clips: project.clips.map((c) => ({
        id: c.id,
        sourceStart: c.sourceStart,
        sourceEnd: c.sourceEnd,
        volume: c.volume,
        muted: c.muted,
        speed: c.speed,
        zoom: c.zoom,
      })),
      sfxEvents: options.includeSfx ? project.sfxEvents : [],
      audioClips: options.includeBgm ? project.audioClips : [],
      colorGrade: project.colorGrade,
      cameraEnabled: project.camera.enabled,
      cameraKeyframes: project.camera.enabled ? project.camera.keyframes || [] : [],
      captionFrames: captionFramesMeta,
      captionMode: hasVisualLayers && captionFramesMeta.length > 0 ? 'frames' : 'none',
    }),
  });

  if (!startRes.ok) {
    const err = await startRes.json();
    throw new Error(err.error || 'Gagal memulai render.');
  }

  while (true) {
    await new Promise((r) => setTimeout(r, 450));
    const stRes = await fetch(`/api/export/${jobId}/status`);
    const st = await stRes.json();
    if (st.status === 'done') {
      const done: ExportProgressUpdate = {
        phase: 'done',
        progress: 100,
        message: st.message || 'Export selesai!',
        outputUrl: st.outputUrl,
        fileSize: st.fileSize,
        duration: st.duration,
      };
      onProgress(done);
      return done;
    }
    if (st.status === 'error') {
      throw new Error(st.error || 'Export gagal');
    }
    onProgress({
      phase: 'rendering',
      progress: st.progress || 25,
      message: st.message || 'Rendering MP4...',
    });
  }
}
