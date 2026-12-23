import {
  Eye,
  EyeOff,
  Magnet,
  Maximize,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../lib/audioEngine.ts';
import { getClipSpans } from '../lib/timeMapping.ts';
import type {
  AudioClip,
  CameraKeyframe,
  CaptionCue,
  OverlayItem,
  SfxEvent,
  TimelineClip,
  VideoMeta,
} from '../types.ts';

interface TimelinePanelProps {
  video: VideoMeta | null;
  clips: TimelineClip[];
  captions: CaptionCue[];
  overlays: OverlayItem[];
  cameraKeyframes: CameraKeyframe[];
  sfxEvents: SfxEvent[];
  audioClips: AudioClip[];
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  onSeek: (t: number) => void;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  selectedCueId: string | null;
  onSelectCue: (id: string | null) => void;
  selectedOverlayId: string | null;
  onSelectOverlay: (id: string | null) => void;
  selectedKeyframeId: string | null;
  onSelectKeyframe: (id: string | null) => void;
  selectedSfxId: string | null;
  onSelectSfx: (id: string | null) => void;
  onSplitAtPlayhead: () => void;
  onDeleteSelected: () => void;
  onAddCaptionAtPlayhead: () => void;
  onOpenClipper: () => void;
  onOpenAutoCaption: () => void;
  onTrimClip: (clipId: string, edge: 'left' | 'right', deltaSec: number) => void;
  onMoveCue: (cueId: string, newStart: number) => void;
  onMoveOverlay: (id: string, newStart: number) => void;
  onResizeOverlay: (id: string, deltaSec: number) => void;
  onMoveKeyframe: (id: string, newTime: number) => void;
  onDoubleClickCameraTrack: (time: number) => void;
  onMoveSfx: (sfxId: string, newStart: number) => void;
  onMoveAudioClip: (id: string, newStart: number) => void;
  captionsVisible: boolean;
  onToggleCaptionsVisible: () => void;
  overlay1Visible: boolean;
  onToggleOverlay1Visible: () => void;
  overlay2Visible: boolean;
  onToggleOverlay2Visible: () => void;
  sfxMuted: boolean;
  onToggleSfxMuted: () => void;
  bgmMuted: boolean;
  onToggleBgmMuted: () => void;
}

function WaveformBar({
  waveform,
  videoDuration,
  sourceStart,
  sourceEnd,
  widthPx,
}: {
  waveform: number[];
  videoDuration: number;
  sourceStart: number;
  sourceEnd: number;
  widthPx: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || waveform.length === 0 || videoDuration <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = Math.max(8, Math.round(widthPx));
    const h = 24;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    const startRatio = sourceStart / videoDuration;
    const endRatio = sourceEnd / videoDuration;
    const step = 3;
    const bars = Math.max(2, Math.floor(w / step));

    ctx.fillStyle = 'rgba(130, 224, 184, 0.72)';
    for (let i = 0; i < bars; i++) {
      const r = startRatio + ((endRatio - startRatio) * i) / bars;
      const idx = Math.min(waveform.length - 1, Math.max(0, Math.floor(r * waveform.length)));
      const peak = waveform[idx] || 0;
      const bh = Math.max(2, peak * (h - 2));
      ctx.fillRect(i * step, h - bh, 2, bh);
    }
  }, [waveform, videoDuration, sourceStart, sourceEnd, widthPx]);

  return <canvas ref={ref} className="w-full h-full block pointer-events-none" />;
}

export function TimelinePanel({
  video,
  clips,
  captions,
  overlays,
  cameraKeyframes,
  sfxEvents,
  audioClips,
  currentTime,
  totalDuration,
  isPlaying,
  onSeek,
  selectedClipId,
  onSelectClip,
  selectedCueId,
  onSelectCue,
  selectedOverlayId,
  onSelectOverlay,
  selectedKeyframeId,
  onSelectKeyframe,
  selectedSfxId,
  onSelectSfx,
  onSplitAtPlayhead,
  onDeleteSelected,
  onAddCaptionAtPlayhead,
  onOpenClipper,
  onOpenAutoCaption,
  onTrimClip,
  onMoveCue,
  onMoveOverlay,
  onResizeOverlay,
  onMoveKeyframe,
  onDoubleClickCameraTrack,
  onMoveSfx,
  onMoveAudioClip,
  captionsVisible,
  onToggleCaptionsVisible,
  overlay1Visible,
  onToggleOverlay1Visible,
  overlay2Visible,
  onToggleOverlay2Visible,
  sfxMuted,
  onToggleSfxMuted,
  bgmMuted,
  onToggleBgmMuted,
}: TimelinePanelProps) {
  const [pxPerSec, setPxPerSec] = useState(52);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [vuLevel, setVuLevel] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const spans = useMemo(() => getClipSpans(clips), [clips]);
  const timelineWidth = Math.max(1320, Math.ceil((totalDuration + 4) * pxPerSec));

  // Live VU meter polling
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const lvl = isPlaying ? audioEngine.getMeterLevel() : 0;
      setVuLevel((prev) => (lvl > prev ? lvl : prev * 0.86));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const handleFit = () => {
    if (!scrollRef.current || totalDuration <= 0) return;
    const avail = Math.max(400, scrollRef.current.clientWidth - 40);
    setPxPerSec(Math.max(18, Math.min(180, avail / totalDuration)));
  };

  // Ruler ticks spanning full track width
  const ticks = useMemo(() => {
    const step = pxPerSec < 28 ? 5 : pxPerSec < 60 ? 2 : 1;
    const arr: number[] = [];
    const maxT = Math.ceil(Math.max(totalDuration + 4, timelineWidth / pxPerSec));
    for (let t = 0; t <= maxT; t += step) arr.push(t);
    return arr;
  }, [totalDuration, pxPerSec, timelineWidth]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const x = Math.max(0, clientX - rect.left);
      const t = Math.min(Math.max(0.1, totalDuration), x / pxPerSec);
      onSeek(t);
    };
    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startDrag = (
    e: React.PointerEvent,
    onDelta: (deltaSec: number) => void
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    let lastDelta = 0;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dSec = dx / pxPerSec;
      const stepDelta = dSec - lastDelta;
      if (Math.abs(stepDelta) > 0.01) {
        onDelta(stepDelta);
        lastDelta = dSec;
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startAbsoluteDrag = (
    e: React.PointerEvent,
    initialStart: number,
    onNewStart: (t: number) => void
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      let target = Math.max(0, initialStart + dx / pxPerSec);
      if (snapEnabled && Math.abs(target - currentTime) < 0.12) target = currentTime;
      onNewStart(Math.round(target * 100) / 100);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const formatRuler = (s: number) => {
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const meterSegments = 18;
  const activeSegments = Math.round(vuLevel * meterSegments);

  return (
    <section className="rk-panel flex flex-col min-h-0 h-full overflow-hidden select-none">
      {/* Header */}
      <div className="rk-panel-header shrink-0 py-1.5 gap-2">
        <span className="shrink-0">Timeline</span>
        <span className="font-mono text-[9.5px] sm:text-[10.5px] text-[#8a95b5] tabular-nums truncate">
          <span className="sm:hidden">{clips.length} klip · {captions.length} teks · {overlays.length} ov</span>
          <span className="hidden sm:inline">
            {clips.length} klip · {captions.length} teks · {overlays.length} overlay · {cameraKeyframes.length} kamera · {sfxEvents.length + audioClips.length} suara
          </span>
        </span>
      </div>

      {/* Toolbar */}
      <div className="shrink-0 h-9 px-2 bg-[#0d1019] border-b border-[#1f2438] flex items-center justify-between gap-2 overflow-x-auto rk-no-scrollbar">
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onSplitAtPlayhead}
            disabled={!video}
            title="Split klip di playhead (S)"
            className="h-7 px-2 rounded-md hover:bg-[#1a2034] disabled:opacity-35 text-[#c8d2ec] hover:text-white flex items-center gap-1 text-[11px] font-medium cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Split</span>
          </button>
          <button
            onClick={onDeleteSelected}
            disabled={!selectedClipId && !selectedCueId && !selectedSfxId && !selectedOverlayId && !selectedKeyframeId}
            title="Hapus item terpilih (Del)"
            className="h-7 px-2 rounded-md hover:bg-rose-500/15 disabled:opacity-35 text-[#9aa5c4] hover:text-rose-300 flex items-center gap-1 text-[11px] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#232940] mx-1" />

          <button
            onClick={onAddCaptionAtPlayhead}
            disabled={!video}
            title="Tambah Caption di playhead"
            className="h-7 px-2 rounded-md hover:bg-[#1a2034] disabled:opacity-35 text-[#c8d2ec] hover:text-white flex items-center gap-1 text-[11px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#7f96ff]" />
            <span className="hidden sm:inline">T+</span>
          </button>
          <button
            onClick={onOpenClipper}
            className="h-7 px-2 rounded-md bg-[#161c2e] hover:bg-[#1f2842] border border-[#28324f] text-[10.5px] font-medium text-[#cbd6f2] flex items-center gap-1 cursor-pointer"
          >
            <Scissors className="w-3 h-3 text-emerald-400" />
            <span>Clipper</span>
          </button>
          <button
            onClick={onOpenAutoCaption}
            className="h-7 px-2 rounded-md bg-[#161c2e] hover:bg-[#1f2842] border border-[#28324f] text-[10.5px] font-medium text-[#cbd6f2] flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#7f96ff]" />
            <span>Auto Caption</span>
          </button>
        </div>

        {/* Right: Snap & Zoom */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSnapEnabled((s) => !s)}
            title="Snap ke playhead"
            className={`h-6 w-6 rounded flex items-center justify-center transition cursor-pointer ${
              snapEnabled ? 'bg-[#5e7bff]/25 text-[#9eb2ff] border border-[#5e7bff]/50' : 'text-[#7f89a8] hover:text-white'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleFit}
            title="Fit timeline ke layar"
            className="h-6 w-6 rounded hover:bg-[#1a2034] text-[#8d98b6] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={18}
            max={180}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="rk-slider w-24 hidden sm:block"
          />
        </div>
      </div>

      {/* Main Tracks Area + Right VU Meter */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Track Labels Column (narrower on mobile phones!) */}
        <div className="w-[74px] sm:w-[104px] shrink-0 bg-[#0c0f17] border-r border-[#1f2438] flex flex-col whitespace-nowrap">
          {/* Ruler corner */}
          <div className="h-5 shrink-0 border-b border-[#1c2235]" />

          {/* Kamera label */}
          <div className="h-[26px] shrink-0 px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[10px] font-medium text-sky-300/90">
            <span>Kamera</span>
            <span className="text-[9px] text-sky-400">◆</span>
          </div>

          {/* Caption label */}
          <div className="h-7 shrink-0 px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[10px] font-medium text-[#b8c4e0]">
            <span>Caption</span>
            <button onClick={onToggleCaptionsVisible} className="text-[#7c87a6] hover:text-white cursor-pointer">
              {captionsVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-rose-400" />}
            </button>
          </div>

          {/* Overlay 2 label */}
          <div className="h-[26px] shrink-0 px-2 sm:px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[9.5px] sm:text-[10px] font-medium text-fuchsia-300/90">
            <span className="sm:hidden">OV 2</span>
            <span className="hidden sm:inline">Overlay 2</span>
            <button onClick={onToggleOverlay2Visible} className="text-[#7c87a6] hover:text-white cursor-pointer">
              {overlay2Visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-rose-400" />}
            </button>
          </div>

          {/* Overlay 1 label */}
          <div className="h-[26px] shrink-0 px-2 sm:px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[9.5px] sm:text-[10px] font-medium text-violet-300/90">
            <span className="sm:hidden">OV 1</span>
            <span className="hidden sm:inline">Overlay 1</span>
            <button onClick={onToggleOverlay1Visible} className="text-[#7c87a6] hover:text-white cursor-pointer">
              {overlay1Visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-rose-400" />}
            </button>
          </div>

          {/* Video label */}
          <div className="h-[42px] shrink-0 px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[10px] font-medium text-[#d4ddf3]">
            <span>Video</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#6b86ff]" />
          </div>

          {/* SFX teks label */}
          <div className="h-[26px] shrink-0 px-2.5 flex items-center justify-between border-b border-[#171c2c] text-[10px] font-medium text-emerald-300/90">
            <span>SFX teks</span>
            <button onClick={onToggleSfxMuted} className="text-[#7c87a6] hover:text-white cursor-pointer">
              {sfxMuted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>

          {/* Suara 1 label */}
          <div className="h-[26px] shrink-0 px-2.5 flex items-center justify-between text-[10px] font-medium text-amber-200/85">
            <span>Suara 1</span>
            <button onClick={onToggleBgmMuted} className="text-[#7c87a6] hover:text-white cursor-pointer">
              {bgmMuted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Scrollable Tracks Canvas */}
        <div ref={scrollRef} className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden relative bg-[#090c13]">
          <div style={{ width: `${timelineWidth}px`, minWidth: '100%' }} className="relative h-full flex flex-col">
            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-5 shrink-0 border-b border-[#1e2438] bg-[#0e111b] relative cursor-ew-resize"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <span className="text-[8.5px] font-mono text-[#7682a3] pl-1 leading-none pt-0.5">
                    {formatRuler(t)}
                  </span>
                  <span className="w-px h-1.5 bg-[#2c3450]" />
                </div>
              ))}
            </div>

            {/* KAMERA TRACK (diamond keyframes ◆) */}
            <div
              onDoubleClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const t = Math.max(0, Math.round(((e.clientX - rect.left) / pxPerSec) * 100) / 100);
                onDoubleClickCameraTrack(t);
              }}
              title="Double-click untuk tambah keyframe kamera"
              className="h-[26px] shrink-0 border-b border-[#171c2c] relative bg-[#0b101d]/70"
            >
              {cameraKeyframes.length > 1 && (
                <div
                  style={{
                    left: `${Math.min(...cameraKeyframes.map((k) => k.time)) * pxPerSec}px`,
                    width: `${(Math.max(...cameraKeyframes.map((k) => k.time)) - Math.min(...cameraKeyframes.map((k) => k.time))) * pxPerSec}px`,
                  }}
                  className="absolute top-1/2 -translate-y-1/2 h-[2px] bg-sky-400/35 pointer-events-none"
                />
              )}
              {cameraKeyframes.map((kf) => {
                const active = selectedKeyframeId === kf.id;
                return (
                  <div
                    key={kf.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectKeyframe(kf.id);
                      onSeek(kf.time);
                    }}
                    onPointerDown={(e) =>
                      startAbsoluteDrag(e, kf.time, (t) => onMoveKeyframe(kf.id, t))
                    }
                    style={{ left: `${kf.time * pxPerSec - 6}px` }}
                    title={`${kf.label || 'Keyframe'} · ${kf.time.toFixed(2)}s · ${Math.round(kf.zoom * 100)}%`}
                    className={`absolute top-1/2 -translate-y-1/2 w-3 h-3 rotate-45 rounded-[2px] cursor-grab active:cursor-grabbing border transition z-10 ${
                      active
                        ? 'bg-sky-300 border-white scale-125 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                        : 'bg-sky-400/90 border-sky-200/70 hover:scale-110'
                    }`}
                  />
                );
              })}
            </div>

            {/* CAPTION TRACK */}
            <div className="h-7 shrink-0 border-b border-[#171c2c] relative">
              {captionsVisible &&
                captions.map((cue) => {
                  const left = cue.start * pxPerSec;
                  const width = Math.max(18, (cue.end - cue.start) * pxPerSec);
                  const hasHi = cue.words.some((w) => w.isHighlight);
                  const active = selectedCueId === cue.id;
                  return (
                    <div
                      key={cue.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCue(cue.id);
                        onSeek(cue.start);
                      }}
                      onPointerDown={(e) =>
                        startAbsoluteDrag(e, cue.start, (t) => onMoveCue(cue.id, t))
                      }
                      style={{ left: `${left}px`, width: `${width}px` }}
                      title={`${cue.text}`}
                      className={`absolute top-1 bottom-1 rounded-md px-1.5 flex items-center gap-1 overflow-hidden cursor-grab active:cursor-grabbing transition-colors ${
                        active
                          ? 'bg-[#6b86ff] text-white ring-1 ring-white/80'
                          : 'bg-[#7fa4ff]/85 hover:bg-[#8fb0ff] text-[#0c1224]'
                      }`}
                    >
                      {hasHi && <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />}
                      <span className="text-[9.5px] font-semibold truncate">{cue.text}</span>
                    </div>
                  );
                })}
            </div>

            {/* OVERLAY 2 TRACK */}
            <div className="h-[26px] shrink-0 border-b border-[#171c2c] relative">
              {overlay2Visible &&
                overlays
                  .filter((o) => o.track === 2)
                  .map((ov) => {
                    const left = ov.start * pxPerSec;
                    const width = Math.max(24, ov.duration * pxPerSec);
                    const active = selectedOverlayId === ov.id;
                    return (
                      <div
                        key={ov.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectOverlay(ov.id);
                          onSeek(ov.start);
                        }}
                        onPointerDown={(e) =>
                          startAbsoluteDrag(e, ov.start, (t) => onMoveOverlay(ov.id, t))
                        }
                        style={{ left: `${left}px`, width: `${width}px` }}
                        className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center overflow-hidden cursor-grab active:cursor-grabbing border ${
                          active
                            ? 'bg-fuchsia-500 border-white text-white'
                            : 'bg-fuchsia-500/35 border-fuchsia-400/55 text-fuchsia-100 hover:bg-fuchsia-500/50'
                        }`}
                      >
                        <span className="text-[9.5px] font-medium truncate pr-1.5">{ov.title}</span>
                        <div
                          onPointerDown={(e) => startDrag(e, (d) => onResizeOverlay(ov.id, d))}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-white/60"
                        />
                      </div>
                    );
                  })}
            </div>

            {/* OVERLAY 1 TRACK */}
            <div className="h-[26px] shrink-0 border-b border-[#171c2c] relative">
              {overlay1Visible &&
                overlays
                  .filter((o) => o.track === 1)
                  .map((ov) => {
                    const left = ov.start * pxPerSec;
                    const width = Math.max(24, ov.duration * pxPerSec);
                    const active = selectedOverlayId === ov.id;
                    return (
                      <div
                        key={ov.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectOverlay(ov.id);
                          onSeek(ov.start);
                        }}
                        onPointerDown={(e) =>
                          startAbsoluteDrag(e, ov.start, (t) => onMoveOverlay(ov.id, t))
                        }
                        style={{ left: `${left}px`, width: `${width}px` }}
                        className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center overflow-hidden cursor-grab active:cursor-grabbing border ${
                          active
                            ? 'bg-violet-500 border-white text-white'
                            : 'bg-violet-500/35 border-violet-400/55 text-violet-100 hover:bg-violet-500/50'
                        }`}
                      >
                        <span className="text-[9.5px] font-medium truncate pr-1.5">{ov.title}</span>
                        <div
                          onPointerDown={(e) => startDrag(e, (d) => onResizeOverlay(ov.id, d))}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-white/60"
                        />
                      </div>
                    );
                  })}
            </div>

            {/* VIDEO TRACK (thumbnails + real waveform + edge trim handles) */}
            <div className="h-[42px] shrink-0 border-b border-[#171c2c] relative bg-[#0b0e16]">
              {!video ? (
                <div className="h-full flex items-center px-4 text-[11px] text-[#5e6888]">
                  Belum ada footage di timeline. Import video untuk mulai mengedit.
                </div>
              ) : (
                spans.map((span) => {
                  const left = span.timelineStart * pxPerSec;
                  const width = Math.max(14, span.duration * pxPerSec);
                  const isSel = selectedClipId === span.clip.id;
                  const thumbs = video.thumbnails || [];
                  const thumbCount = Math.max(1, Math.min(8, Math.ceil(width / 46)));
                  return (
                    <div
                      key={span.clip.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectClip(span.clip.id);
                      }}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className={`absolute top-1 bottom-1 rounded-md overflow-hidden border transition cursor-pointer ${
                        isSel
                          ? 'border-[#7c95ff] ring-1 ring-[#7c95ff]/60 z-10'
                          : 'border-[#2c344f] hover:border-[#4b5985]'
                      }`}
                    >
                      {/* Thumbnail filmstrip background */}
                      <div className="absolute inset-0 flex overflow-hidden opacity-75">
                        {thumbs.length > 0 &&
                          Array.from({ length: thumbCount }).map((_, ti) => {
                            const frac =
                              (span.clip.sourceStart +
                                ((span.clip.sourceEnd - span.clip.sourceStart) * ti) / thumbCount) /
                              Math.max(0.1, video.duration);
                            const idx = Math.min(thumbs.length - 1, Math.max(0, Math.floor(frac * thumbs.length)));
                            return (
                              <img
                                key={ti}
                                src={thumbs[idx]}
                                alt=""
                                draggable={false}
                                className="h-full flex-1 object-cover pointer-events-none"
                              />
                            );
                          })}
                      </div>

                      {/* Dark gradient overlay for waveform legibility */}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/75 pointer-events-none" />

                      {/* Clip label */}
                      <div className="absolute top-0.5 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-medium text-white/90 pointer-events-none drop-shadow">
                        <span className="truncate">
                          {span.clip.muted ? '🔇 ' : ''}
                          {video.originalName}
                        </span>
                        {span.clip.zoom > 1.01 && (
                          <span className="text-[8.5px] bg-[#5e7bff]/80 px-1 rounded ml-1 shrink-0">
                            {Math.round(span.clip.zoom * 100)}%
                          </span>
                        )}
                      </div>

                      {/* Real Waveform */}
                      <div className="absolute left-0 right-0 bottom-0 h-6 pointer-events-none">
                        <WaveformBar
                          waveform={video.waveform}
                          videoDuration={video.duration}
                          sourceStart={span.clip.sourceStart}
                          sourceEnd={span.clip.sourceEnd}
                          widthPx={width}
                        />
                      </div>

                      {/* Trim handles */}
                      <div
                        onPointerDown={(e) =>
                          startDrag(e, (d) => onTrimClip(span.clip.id, 'left', d))
                        }
                        title="Trim awal klip"
                        className="absolute left-0 top-0 bottom-0 w-2 cursor-col-resize bg-[#7c95ff]/0 hover:bg-[#7c95ff]/70 transition"
                      />
                      <div
                        onPointerDown={(e) =>
                          startDrag(e, (d) => onTrimClip(span.clip.id, 'right', d))
                        }
                        title="Trim akhir klip"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-[#7c95ff]/0 hover:bg-[#7c95ff]/70 transition"
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* SFX TEKS TRACK */}
            <div className="h-[26px] shrink-0 border-b border-[#171c2c] relative">
              {sfxEvents.map((s) => {
                const left = s.start * pxPerSec;
                const width = Math.max(10, Math.min(72, s.duration * pxPerSec * 1.4));
                const active = selectedSfxId === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSfx(s.id);
                      audioEngine.audition(s.sfxUrl, s.volume);
                    }}
                    onPointerDown={(e) =>
                      startAbsoluteDrag(e, s.start, (t) => onMoveSfx(s.id, t))
                    }
                    style={{ left: `${left}px`, width: `${width}px` }}
                    title={`${s.label} (${s.start.toFixed(2)}s)`}
                    className={`absolute top-1.5 bottom-1.5 rounded-sm cursor-grab active:cursor-grabbing flex items-center justify-center overflow-hidden border transition ${
                      sfxMuted ? 'opacity-35' : ''
                    } ${
                      active
                        ? 'bg-emerald-300 border-white'
                        : s.isHighlightAccent
                          ? 'bg-teal-400/85 border-teal-200/40'
                          : 'bg-emerald-500/75 border-emerald-300/35 hover:bg-emerald-400/90'
                    }`}
                  >
                    <div className="w-full h-[2px] bg-[#062116]/45 rounded-full" />
                  </div>
                );
              })}
            </div>

            {/* SUARA 1 (BGM / Extra SFX) TRACK */}
            <div className="h-[26px] shrink-0 relative">
              {audioClips.map((a) => {
                const left = a.start * pxPerSec;
                const width = Math.max(28, a.duration * pxPerSec);
                return (
                  <div
                    key={a.id}
                    onPointerDown={(e) =>
                      startAbsoluteDrag(e, a.start, (t) => onMoveAudioClip(a.id, t))
                    }
                    style={{ left: `${left}px`, width: `${width}px` }}
                    className={`absolute top-1.5 bottom-1.5 rounded-md bg-emerald-400/25 border border-emerald-400/50 px-2 flex items-center cursor-grab active:cursor-grabbing overflow-hidden ${
                      bgmMuted ? 'opacity-35' : ''
                    }`}
                  >
                    <span className="text-[10px] font-medium text-emerald-100 truncate">
                      {a.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Playhead line */}
            <div
              style={{ left: `${currentTime * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-[1.5px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)] pointer-events-none z-20"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-white rotate-45 -mt-1 rounded-[1px]" />
            </div>
          </div>
        </div>

        {/* Right Stereo Audio VU Meter (desktop/tablet) */}
        <div className="hidden sm:flex w-10 shrink-0 bg-[#0b0e17] border-l border-[#1f2438] flex-col items-center py-1.5 gap-1">
          <span className="text-[7.5px] font-mono font-bold text-rose-400 tracking-tighter">OVER</span>
          <div className="flex-1 flex items-center gap-[3px] py-0.5">
            {[0, 1].map((ch) => (
              <div key={ch} className="w-1.5 h-full flex flex-col-reverse gap-[2px]">
                {Array.from({ length: meterSegments }).map((_, i) => {
                  const lit = i < activeSegments - (ch === 1 && vuLevel > 0.1 ? 1 : 0);
                  const color =
                    i >= 15 ? 'bg-rose-500' : i >= 12 ? 'bg-amber-400' : 'bg-emerald-400';
                  return (
                    <div
                      key={i}
                      className={`flex-1 rounded-[1px] transition-opacity duration-75 ${
                        lit ? color : 'bg-[#1a2033]'
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <span className="text-[7.5px] font-mono text-[#7c87a6]">
            {vuLevel > 0.02 ? `${Math.round(20 * Math.log10(vuLevel))}` : '-∞'}
          </span>
        </div>
      </div>
    </section>
  );
}
