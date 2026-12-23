import {
  Bookmark,
  Heart,
  Maximize2,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { evaluateCameraAtTime } from '../lib/cameraEngine.ts';
import { getActiveCueAtTime, renderCaptionToCanvas } from '../lib/captionRenderer.ts';
import { renderOverlaysToCanvas } from '../lib/overlayRenderer.ts';
import { personSegmenter, type SegmenterStatus } from '../lib/personSegmenter.ts';
import { formatTimecode } from '../lib/timeMapping.ts';
import type {
  CameraSettings,
  CaptionCue,
  CaptionTemplateStyle,
  ColorGrade,
  OverlayItem,
  VideoMeta,
} from '../types.ts';

interface PreviewPanelProps {
  video: VideoMeta | null;
  videoARef: React.RefObject<HTMLVideoElement | null>;
  videoBRef: React.RefObject<HTMLVideoElement | null>;
  activeVideoSlot: 0 | 1;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onPrevCue: () => void;
  onNextCue: () => void;
  captions: CaptionCue[];
  overlays: OverlayItem[];
  captionStyle: CaptionTemplateStyle;
  colorGrade: ColorGrade;
  camera: CameraSettings;
  activeClipZoom: number;
  isKeyframeSelected: boolean;
  onInteractiveCameraChange?: (patch: { panX?: number; panY?: number; zoom?: number }) => void;
  showSafeZone: boolean;
  onToggleSafeZone: () => void;
  onUploadClick: () => void;
}

export function PreviewPanel({
  video,
  videoARef,
  videoBRef,
  activeVideoSlot,
  currentTime,
  totalDuration,
  isPlaying,
  onTogglePlay,
  onSeek,
  onPrevCue,
  onNextCue,
  captions,
  overlays,
  captionStyle,
  colorGrade,
  camera,
  activeClipZoom,
  isKeyframeSelected,
  onInteractiveCameraChange,
  showSafeZone,
  onToggleSafeZone,
  onUploadClick,
}: PreviewPanelProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null); // front caption canvas
  const bgPlateCanvasRef = useRef<HTMLCanvasElement>(null); // synchronized bg frame (matches cutout color & timing)
  const behindCaptionCanvasRef = useRef<HTMLCanvasElement>(null); // behind-subject caption canvas
  const behindOverlayCanvasRef = useRef<HTMLCanvasElement>(null); // behind-subject overlay canvas
  const personCutoutCanvasRef = useRef<HTMLCanvasElement>(null); // AI cutout mask layer (head & body)
  const [zoomUi, setZoomUi] = useState(100);
  const [segStatus, setSegStatus] = useState<SegmenterStatus>(() => personSegmenter.getStatus());

  useEffect(() => personSegmenter.subscribe((s) => setSegStatus(s)), []);

  const hasBehindLayer = useMemo(
    () =>
      Boolean(video) &&
      (Boolean(captionStyle.behindSubject) || overlays.some((o) => o.behindSubject)),
    [video, captionStyle.behindSubject, overlays]
  );

  const activeCue = useMemo(
    () => getActiveCueAtTime(captions, currentTime),
    [captions, currentTime]
  );

  // Only show/composite AI cutout + synced bg plate when a behind-subject layer is actually visible NOW!
  const hasBehindNow = useMemo(() => {
    if (!video) return false;
    if (captionStyle.behindSubject && activeCue) return true;
    return overlays.some(
      (o) => o.behindSubject && currentTime >= o.start - 0.05 && currentTime <= o.start + o.duration + 0.05
    );
  }, [video, captionStyle.behindSubject, activeCue, overlays, currentTime]);

  const hasBehindNowRef = useRef(hasBehindNow);
  hasBehindNowRef.current = hasBehindNow;
  const depthFeatherRef = useRef(captionStyle.depthFeather ?? 3);
  depthFeatherRef.current = captionStyle.depthFeather ?? 3;
  const activeSlotRef = useRef(activeVideoSlot);
  activeSlotRef.current = activeVideoSlot;

  // Lazy-load AI Person Segmenter ONLY when user toggles "Di Belakang Subjek" ON!
  useEffect(() => {
    if (hasBehindLayer && segStatus === 'idle') {
      personSegmenter.ensureLoaded().catch(() => {});
    }
  }, [hasBehindLayer, segStatus]);

  // Compute CSS preview filter approximating FFmpeg color grading
  const videoFilter = useMemo(() => {
    const b = 1 + (colorGrade.brightness || 0) * 1.1 + (colorGrade.curveMidtones || 0) * 0.6;
    const c = (colorGrade.contrast || 1) + (colorGrade.curveHighlights || 0) * 0.35 - (colorGrade.curveShadows || 0) * 0.25;
    const s = colorGrade.saturation ?? 1;
    const sepia = colorGrade.warmth > 0 ? colorGrade.warmth * 0.25 : 0;
    const hue = colorGrade.warmth < 0 ? colorGrade.warmth * 18 : 0;
    return `brightness(${Math.max(0.2, b).toFixed(3)}) contrast(${Math.max(0.4, c).toFixed(3)}) saturate(${Math.max(0, s).toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)`;
  }, [colorGrade]);

  // Evaluate manual cinema camera transform (zoom + pan + tilt/rotation with zero black border!)
  const cameraTransform = useMemo(
    () => evaluateCameraAtTime(camera, currentTime, activeClipZoom),
    [camera, currentTime, activeClipZoom]
  );

  // Camera transform CSS: scale + tilt/rotation + clamped screen-space translate
  const cameraTransformCss = useMemo(() => {
    const z = cameraTransform.zoom;
    const rot = cameraTransform.rotation || 0;
    const tx = -cameraTransform.panX * 100;
    const ty = -cameraTransform.panY * 100;
    return `scale(${z.toFixed(4)}) rotate(${rot.toFixed(2)}deg) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`;
  }, [cameraTransform]);

  // Respect user's toggle: move caption with camera or keep locked on top
  const trackCaptionWithCamera = camera.enabled && camera.moveCaptions && camera.keyframes.length > 0;

  // Interactive drag-to-pan & scroll-to-zoom when a camera keyframe is selected
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number; moved: boolean } | null>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (!isKeyframeSelected || !onInteractiveCameraChange || !video) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: cameraTransform.panX,
      panY: cameraTransform.panY,
      moved: false,
    };
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      const box = previewBoxRef.current;
      if (!d || !box) return;
      const rect = box.getBoundingClientRect();
      const dx = (ev.clientX - d.startX) / Math.max(1, rect.width);
      const dy = (ev.clientY - d.startY) / Math.max(1, rect.height);
      if (Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005) d.moved = true;
      onInteractiveCameraChange({
        panX: Math.round((d.panX - dx / Math.max(1, cameraTransform.zoom * 0.85)) * 1000) / 1000,
        panY: Math.round((d.panY - dy / Math.max(1, cameraTransform.zoom * 0.85)) * 1000) / 1000,
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragRef.current && !dragRef.current.moved) {
        onTogglePlay();
      }
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleStageWheel = (e: React.WheelEvent) => {
    if (!isKeyframeSelected || !onInteractiveCameraChange || !video) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0012;
    const nextZoom = Math.max(1, Math.min(2.2, Math.round((cameraTransform.zoom + delta) * 100) / 100));
    onInteractiveCameraChange({ zoom: nextZoom });
  };

  const overlayCanvasRef = useRef<HTMLCanvasElement>(null); // front overlay canvas

  const frontOverlays = useMemo(() => overlays.filter((o) => !o.behindSubject), [overlays]);
  const behindOverlays = useMemo(() => overlays.filter((o) => o.behindSubject), [overlays]);

  // Draw live caption layers (front OR behind-subject AI depth!)
  useEffect(() => {
    const w = 540;
    const h = 960;

    const frontCanvas = canvasRef.current;
    if (frontCanvas) {
      if (frontCanvas.width !== w || frontCanvas.height !== h) {
        frontCanvas.width = w;
        frontCanvas.height = h;
      }
      const ctx = frontCanvas.getContext('2d');
      if (ctx) {
        renderCaptionToCanvas(ctx, w, h, captionStyle.behindSubject ? null : activeCue, captionStyle, currentTime);
      }
    }

    const behindCanvas = behindCaptionCanvasRef.current;
    if (behindCanvas) {
      if (behindCanvas.width !== w || behindCanvas.height !== h) {
        behindCanvas.width = w;
        behindCanvas.height = h;
      }
      const ctx = behindCanvas.getContext('2d');
      if (ctx) {
        renderCaptionToCanvas(ctx, w, h, captionStyle.behindSubject ? activeCue : null, captionStyle, currentTime);
      }
    }
  }, [activeCue, captionStyle, currentTime]);

  // Draw Overlay 1/2 layers (front AND behind-subject!)
  useEffect(() => {
    const w = 540;
    const h = 960;

    const frontOvCanvas = overlayCanvasRef.current;
    if (frontOvCanvas) {
      if (frontOvCanvas.width !== w || frontOvCanvas.height !== h) {
        frontOvCanvas.width = w;
        frontOvCanvas.height = h;
      }
      const ctx = frontOvCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        renderOverlaysToCanvas(ctx, w, h, frontOverlays, currentTime);
      }
    }

    const behindOvCanvas = behindOverlayCanvasRef.current;
    if (behindOvCanvas) {
      if (behindOvCanvas.width !== w || behindOvCanvas.height !== h) {
        behindOvCanvas.width = w;
        behindOvCanvas.height = h;
      }
      const ctx = behindOvCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        renderOverlaysToCanvas(ctx, w, h, behindOverlays, currentTime);
      }
    }
  }, [frontOverlays, behindOverlays, currentTime]);

  // Live AI Person Cutout loop during PLAYBACK (decoupled from currentTime so React never stalls rAF!)
  useEffect(() => {
    if (!isPlaying) return;
    const cutoutCanvas = personCutoutCanvasRef.current;
    const bgPlateCanvas = bgPlateCanvasRef.current;
    if (!cutoutCanvas) return;
    const ctx = cutoutCanvas.getContext('2d');
    const bgCtx = bgPlateCanvas ? bgPlateCanvas.getContext('2d') : null;
    if (!ctx) return;
    const w = 360;
    const h = 640;
    if (cutoutCanvas.width !== w || cutoutCanvas.height !== h) {
      cutoutCanvas.width = w;
      cutoutCanvas.height = h;
    }
    if (bgPlateCanvas && (bgPlateCanvas.width !== w || bgPlateCanvas.height !== h)) {
      bgPlateCanvas.width = w;
      bgPlateCanvas.height = h;
    }

    if (!hasBehindLayer || segStatus !== 'ready') {
      ctx.clearRect(0, 0, w, h);
      bgCtx?.clearRect(0, 0, w, h);
      return;
    }

    let raf = 0;
    let lastPassMs = 0;
    let cancelled = false;
    const minIntervalMs = 50; // ~20fps smooth AI mask so native video & UI stay butter-smooth!

    const loop = (now: number) => {
      if (cancelled) return;
      if (hasBehindNowRef.current && now - lastPassMs >= minIntervalMs) {
        const activeVid = activeSlotRef.current === 0 ? videoARef.current : videoBRef.current;
        if (activeVid && activeVid.readyState >= 2 && !activeVid.seeking) {
          lastPassMs = now;
          personSegmenter.renderCutout(ctx, activeVid, w, h, {
            featherPx: depthFeatherRef.current,
            threshold: 0.48,
            bgCtx,
          });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [hasBehindLayer, segStatus, isPlaying, videoARef, videoBRef]);

  // Single-shot AI Person Cutout pass when PAUSED / scrubbing timeline
  useEffect(() => {
    if (isPlaying) return;
    const cutoutCanvas = personCutoutCanvasRef.current;
    const bgPlateCanvas = bgPlateCanvasRef.current;
    if (!cutoutCanvas) return;
    const ctx = cutoutCanvas.getContext('2d');
    const bgCtx = bgPlateCanvas ? bgPlateCanvas.getContext('2d') : null;
    if (!ctx) return;
    const w = 360;
    const h = 640;
    if (cutoutCanvas.width !== w || cutoutCanvas.height !== h) {
      cutoutCanvas.width = w;
      cutoutCanvas.height = h;
    }
    if (bgPlateCanvas && (bgPlateCanvas.width !== w || bgPlateCanvas.height !== h)) {
      bgPlateCanvas.width = w;
      bgPlateCanvas.height = h;
    }

    if (!hasBehindNow || segStatus !== 'ready') {
      ctx.clearRect(0, 0, w, h);
      bgCtx?.clearRect(0, 0, w, h);
      return;
    }

    const runPass = () => {
      const activeVid = activeVideoSlot === 0 ? videoARef.current : videoBRef.current;
      if (activeVid && activeVid.readyState >= 2) {
        personSegmenter.renderCutout(ctx, activeVid, w, h, {
          featherPx: captionStyle.depthFeather ?? 3,
          threshold: 0.48,
          bgCtx,
        });
      }
    };
    runPass();
    const activeVid = activeVideoSlot === 0 ? videoARef.current : videoBRef.current;
    const onSeeked = () => runPass();
    if (activeVid) {
      activeVid.addEventListener('seeked', onSeeked);
    }
    const timer = window.setTimeout(runPass, 90);
    return () => {
      clearTimeout(timer);
      if (activeVid) {
        activeVid.removeEventListener('seeked', onSeeked);
      }
    };
  }, [hasBehindNow, segStatus, isPlaying, activeVideoSlot, currentTime, captionStyle.depthFeather, videoARef, videoBRef]);

  const handleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      stageRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <section className="rk-panel flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
      <div className="rk-panel-header shrink-0">
        <span>Preview</span>
        <span className="text-[10px] font-mono text-[#6a7596]">
          {video ? `${video.width}×${video.height}` : '1080×1920'}
        </span>
      </div>

      {/* Stage Area */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 flex items-center justify-center p-2.5 bg-[#0a0c13] relative overflow-hidden"
      >
        <div
          ref={previewBoxRef}
          onWheel={handleStageWheel}
          className={`relative h-full max-h-full aspect-[9/16] rounded-xl overflow-hidden bg-[#0e1018] shadow-[0_14px_45px_rgba(0,0,0,0.65)] ring-1 transition-transform duration-150 ${
            isKeyframeSelected && video ? 'ring-sky-400/70' : 'ring-white/10'
          }`}
          style={{ transform: `scale(${zoomUi / 100})` }}
        >
          {/* Camera Stage: A/B double-buffered <video> + optional Caption layer */}
          {video ? (
            <div
              onPointerDown={handleStagePointerDown}
              onClick={() => {
                if (!isKeyframeSelected) onTogglePlay();
              }}
              className={`absolute inset-0 will-change-transform ${
                isKeyframeSelected ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              }`}
              style={{
                transformOrigin: '50% 50%',
                transform: cameraTransformCss,
              }}
            >
              {/* Double-buffered Video A */}
              <video
                ref={videoARef}
                src={video.url}
                playsInline
                preload="auto"
                className="absolute inset-0 w-full h-full object-cover"
                style={{
                  filter: videoFilter,
                  opacity: activeVideoSlot === 0 ? 1 : 0,
                  zIndex: activeVideoSlot === 0 ? 2 : 1,
                }}
              />
              {/* Double-buffered Video B (pre-seeked to next cut for 0ms seamless jump cuts!) */}
              <video
                ref={videoBRef}
                src={video.url}
                playsInline
                preload="auto"
                className="absolute inset-0 w-full h-full object-cover"
                style={{
                  filter: videoFilter,
                  opacity: activeVideoSlot === 1 ? 1 : 0,
                  zIndex: activeVideoSlot === 1 ? 2 : 1,
                }}
              />
              {/* LAYER 1.5 (SYNCED BG PLATE): exact same frame & GPU CSS color grade as cutout */}
              <canvas
                ref={bgPlateCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-[3]"
                style={{
                  filter: videoFilter,
                  opacity: hasBehindNow && segStatus === 'ready' ? 1 : 0,
                }}
              />
              {/* LAYER 2 (BEHIND HEAD): Behind-Subject Caption & Overlay Canvases */}
              <canvas
                ref={behindOverlayCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
              />
              <canvas
                ref={behindCaptionCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-[6]"
              />
              {/* LAYER 3 (TOP PERSON MASK): AI Selfie Segmenter Cutout (head, hair & body!) */}
              <canvas
                ref={personCutoutCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-[8]"
                style={{
                  filter: videoFilter,
                  opacity: hasBehindNow && segStatus === 'ready' ? 1 : 0,
                }}
              />
              {/* Live Caption Canvas locked to camera when tracking caption! */}
              {trackCaptionWithCamera && (
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none z-10"
                />
              )}
            </div>
          ) : (
            <div
              onClick={onUploadClick}
              className="w-full h-full flex flex-col items-center justify-center px-7 pb-24 text-center cursor-pointer bg-gradient-to-b from-[#131726] via-[#0e111b] to-[#0a0c14] hover:from-[#171c2e] transition group"
            >
              {overlays.length === 0 && (
                <>
                  <div className="w-11 h-11 rounded-2xl bg-[#5e7bff]/15 border border-[#5e7bff]/35 flex items-center justify-center mb-2.5 group-hover:scale-105 transition">
                    <Upload className="w-5 h-5 text-[#8ea4ff]" />
                  </div>
                  <p className="text-[12.5px] font-semibold text-white mb-1 leading-snug">
                    Import Video Talking Head
                  </p>
                  <p className="text-[10.5px] text-[#7e88a6] leading-relaxed max-w-[165px]">
                    Klik untuk upload MP4, MOV, atau WebM (9:16 / 16:9).
                  </p>
                  <span className="mt-3 text-[9.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#1a2033] border border-[#2a314a] text-[#a6b4d6]">
                    RupaKata · bagasstudio.lab
                  </span>
                </>
              )}
            </div>
          )}

          {/* Static Caption layer when camera is static / gentle-push */}
          {(!video || !trackCaptionWithCamera) && (
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            />
          )}

          {/* Overlay 1 & 2 Motion Graphics Layer (crisp & readable above camera motion) */}
          <canvas
            ref={overlayCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
          />

          {/* Live Camera Zoom / Tilt indicator + Framing Crosshair when keyframe selected */}
          {video && isKeyframeSelected && (
            <div className="absolute inset-0 pointer-events-none z-25">
              {/* Rule-of-thirds subtle hairlines */}
              <div className="absolute inset-y-0 left-1/3 w-px bg-sky-300/20" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-sky-300/20" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-sky-300/20" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-sky-300/20" />
              {/* Center crosshair */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-sky-300/75" />
                <div className="absolute top-1/2 left-0 right-0 h-px bg-sky-300/75" />
              </div>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/70 border border-sky-400/40 text-[9px] text-sky-200 whitespace-nowrap">
                Drag untuk geser · Scroll untuk zoom
              </div>
            </div>
          )}

          {video && (cameraTransform.zoom > 1.02 || Math.abs(cameraTransform.rotation) > 0.1) && (
            <div className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded bg-black/60 border border-sky-400/40 text-[9px] font-mono text-sky-300 pointer-events-none z-30">
              CAM {Math.round(cameraTransform.zoom * 100)}%
              {Math.abs(cameraTransform.rotation) > 0.1
                ? ` · ${cameraTransform.rotation > 0 ? '+' : ''}${cameraTransform.rotation.toFixed(1)}°`
                : ''}
            </div>
          )}

          {/* Live AI Rotoscoping / Depth status badge */}
          {hasBehindLayer && (
            <div
              className={`absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded border text-[8.5px] font-mono pointer-events-none z-30 ${
                segStatus === 'ready'
                  ? 'bg-emerald-950/75 border-emerald-400/45 text-emerald-300'
                  : segStatus === 'error'
                    ? 'bg-rose-950/80 border-rose-400/50 text-rose-200'
                    : 'bg-amber-950/75 border-amber-400/45 text-amber-200'
              }`}
            >
              {segStatus === 'ready'
                ? 'AI DEPTH'
                : segStatus === 'error'
                  ? 'AI ERROR'
                  : 'AI LOADING...'}
            </div>
          )}

          {/* TikTok / Reels Safe Zone Overlay (never burned into export!) */}
          {showSafeZone && (
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 text-white/85">
              {/* Top tabs */}
              <div className="flex items-center justify-center gap-3 pt-1.5 text-[11px] font-semibold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                <span className="text-white/60">Mengikuti</span>
                <span className="text-white border-b-2 border-white pb-0.5">Untuk Anda</span>
              </div>

              {/* Bottom + Right side icons */}
              <div className="flex items-end justify-between pb-1">
                <div className="pr-10 pb-1 max-w-[78%] drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                  <p className="text-[11px] font-bold leading-tight mb-0.5">@bagasstudio.lab</p>
                  <p className="text-[9.5px] text-white/80 leading-snug line-clamp-2">
                    Tulisan caption videomu tampil di sini sampai dua baris ... lainnya
                  </p>
                  <div className="flex items-center gap-1 mt-1 text-[9px] text-white/80">
                    <Music2 className="w-2.5 h-2.5" />
                    <span>Suara asli</span>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-2.5 pb-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                  <div className="w-7 h-7 rounded-full bg-white/25 border border-white/60 backdrop-blur-sm" />
                  <div className="flex flex-col items-center">
                    <Heart className="w-4 h-4 fill-white/85 text-white" />
                    <span className="text-[8.5px] font-semibold">4.445</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <MessageCircle className="w-4 h-4 fill-white/80 text-white" />
                    <span className="text-[8.5px] font-semibold">64</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <Bookmark className="w-4 h-4 fill-white/80 text-white" />
                    <span className="text-[8.5px] font-semibold">238</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <Share2 className="w-4 h-4 text-white" />
                    <span className="text-[8.5px] font-semibold">Bagikan</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Subtle demo caption preview tucked cleanly below upload card when empty */}
          {!video && captions.length === 0 && (
            <div className="absolute inset-x-0 bottom-[18%] text-center pointer-events-none px-4">
              <span className="block text-[13px] font-semibold text-white/80 tracking-tight">
                orang
              </span>
              <span
                className="block text-[30px] leading-[0.92] text-[#f5c451] italic"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                kebanyakan
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="shrink-0 px-3 py-2 bg-[#0d1018] border-t border-[#1f2438] flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => onSeek(0)}
              title="Ke Awal"
              className="w-6 h-6 rounded hover:bg-[#1a1f32] text-[#8d98b6] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onPrevCue}
              title="Caption Sebelumnya"
              className="w-6 h-6 rounded hover:bg-[#1a1f32] text-[#8d98b6] hover:text-white flex items-center justify-center cursor-pointer text-[11px] font-bold"
            >
              ‹
            </button>
            <button
              onClick={onTogglePlay}
              disabled={!video}
              title="Play / Pause (Space)"
              className="w-8 h-8 rounded-full bg-[#6b86ff] hover:bg-[#7d95ff] disabled:opacity-40 text-white flex items-center justify-center shadow-[0_2px_10px_rgba(94,123,255,0.4)] transition cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white ml-0.5" />}
            </button>
            <button
              onClick={onNextCue}
              title="Caption Berikutnya"
              className="w-6 h-6 rounded hover:bg-[#1a1f32] text-[#8d98b6] hover:text-white flex items-center justify-center cursor-pointer text-[11px] font-bold"
            >
              ›
            </button>
            <button
              onClick={() => onSeek(totalDuration)}
              title="Ke Akhir"
              className="w-6 h-6 rounded hover:bg-[#1a1f32] text-[#8d98b6] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="font-mono text-[10.5px] text-[#cfd7ec] tabular-nums">
            {formatTimecode(currentTime)}{' '}
            <span className="text-[#5e6887]">/ {formatTimecode(totalDuration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-[#7f89a8]">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-[#161b2b] border border-[#23283d] font-mono text-[#aeb9d8]">
              9:16
            </span>
            <button
              onClick={onToggleSafeZone}
              className={`p-1 rounded transition cursor-pointer ${
                showSafeZone ? 'text-[#8ea4ff] bg-[#5e7bff]/15' : 'hover:text-white'
              }`}
              title="Toggle Safe Zone Overlay"
            >
              <Smartphone className="w-3 h-3" />
            </button>
            <span className="px-1.5 py-0.5 rounded bg-[#161b2b] border border-[#23283d] text-[9px] font-semibold text-[#97a3c4]">
              HD
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setZoomUi((z) => Math.max(70, z - 10))}
              className="hover:text-white px-1 cursor-pointer"
            >
              −
            </button>
            <span className="font-mono w-8 text-center">{zoomUi}%</span>
            <button
              onClick={() => setZoomUi((z) => Math.min(130, z + 10))}
              className="hover:text-white px-1 cursor-pointer"
            >
              +
            </button>
            <button
              onClick={handleFullscreen}
              title="Fullscreen"
              className="ml-1 hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
