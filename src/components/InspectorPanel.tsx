import { Camera, Layers, Palette, RotateCcw, Scissors, Sliders, Sparkles, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { CAMERA_EASINGS } from '../lib/cameraEngine.ts';
import {
  type CameraEasing,
  type CameraKeyframe,
  type CaptionMotion,
  type CaptionTemplateStyle,
  type ColorGrade,
  DEFAULT_COLOR_GRADE,
  type HslColorKey,
  type OverlayItem,
  type SfxEvent,
  type TimelineClip,
} from '../types.ts';

const HSL_SWATCHES: Array<{ key: HslColorKey; label: string; hex: string }> = [
  { key: 'red', label: 'merah', hex: '#EF4444' },
  { key: 'orange', label: 'oranye', hex: '#F97316' },
  { key: 'yellow', label: 'kuning', hex: '#FACC15' },
  { key: 'green', label: 'hijau', hex: '#22C55E' },
  { key: 'cyan', label: 'cyan', hex: '#06B6D4' },
  { key: 'blue', label: 'biru', hex: '#3B82F6' },
  { key: 'purple', label: 'ungu', hex: '#A855F7' },
  { key: 'magenta', label: 'magenta', hex: '#EC4899' },
];

function HslPerColorEditor({
  colorGrade,
  onChange,
}: {
  colorGrade: ColorGrade;
  onChange: (patch: Partial<ColorGrade>) => void;
}) {
  const [selectedKey, setSelectedKey] = useState<HslColorKey>('red');
  const current = colorGrade.hsl?.[selectedKey] || { hue: 0, sat: 0, lum: 0 };
  const activeSwatch = HSL_SWATCHES.find((s) => s.key === selectedKey)!;

  const updateChannel = (patch: Partial<{ hue: number; sat: number; lum: number }>) => {
    onChange({
      hsl: {
        ...(colorGrade.hsl || {}),
        [selectedKey]: { ...current, ...patch },
      },
    });
  };

  return (
    <div className="pt-2 border-t border-[#1e2438] space-y-2.5">
      <div className="text-[11.5px] font-semibold text-[#e6ecf8]">HSL per warna</div>
      <div className="flex items-center justify-between gap-1.5">
        {HSL_SWATCHES.map((sw) => {
          const adj = colorGrade.hsl?.[sw.key];
          const isModified = adj && (adj.hue !== 0 || adj.sat !== 0 || adj.lum !== 0);
          return (
            <button
              key={sw.key}
              onClick={() => setSelectedKey(sw.key)}
              title={`Warna ${sw.label}`}
              className={`w-6 h-6 rounded-full transition cursor-pointer relative ${
                selectedKey === sw.key ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: sw.hex }}
            >
              {isModified && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-[#7f89a8]">
        Hanya mengubah warna <strong className="text-white/90">{activeSwatch.label}</strong> (sinkron ke export MP4).
      </p>
      <div className="space-y-2">
        <SliderRow
          label="Hue"
          value={current.hue}
          min={-30}
          max={30}
          step={1}
          display={`${current.hue > 0 ? '+' : ''}${current.hue}°`}
          onChange={(v) => updateChannel({ hue: v })}
        />
        <SliderRow
          label="Saturasi"
          value={current.sat}
          min={-100}
          max={100}
          step={2}
          display={`${current.sat > 0 ? '+' : ''}${current.sat}`}
          onChange={(v) => updateChannel({ sat: v })}
        />
        <SliderRow
          label="Luminance"
          value={current.lum}
          min={-50}
          max={50}
          step={1}
          display={`${current.lum > 0 ? '+' : ''}${current.lum}`}
          onChange={(v) => updateChannel({ lum: v })}
        />
      </div>
    </div>
  );
}

interface InspectorPanelProps {
  activeSubMode: 'style' | 'color';
  onSubModeChange: (m: 'style' | 'color') => void;
  captionStyle: CaptionTemplateStyle;
  onChangeCaptionStyle: (patch: Partial<CaptionTemplateStyle>) => void;
  colorGrade: ColorGrade;
  onChangeColorGrade: (patch: Partial<ColorGrade>) => void;
  selectedClip: TimelineClip | null;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onDeleteClip: (clipId: string) => void;
  selectedSfx: SfxEvent | null;
  onUpdateSfx: (id: string, patch: Partial<SfxEvent>) => void;
  onDeleteSfx: (id: string) => void;
  selectedOverlay: OverlayItem | null;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  onDeleteOverlay: (id: string) => void;
  selectedKeyframe: CameraKeyframe | null;
  onUpdateKeyframe: (id: string, patch: Partial<CameraKeyframe>) => void;
  onDeleteKeyframe: (id: string) => void;
}

const MOTION_OPTIONS: Array<{ id: CaptionMotion; label: string }> = [
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'pop', label: 'Pop' },
  { id: 'blur-in', label: 'Blur In' },
  { id: 'fade-scale', label: 'Fade Scale' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'word-drop', label: 'Word Drop' },
  { id: 'karaoke', label: 'Karaoke' },
  { id: 'none', label: 'Statis' },
];

type CurveChannel = 'all' | 'r' | 'g' | 'b';

function CurveEditor({
  colorGrade,
  onChange,
}: {
  colorGrade: ColorGrade;
  onChange: (patch: Partial<ColorGrade>) => void;
}) {
  const [channel, setChannel] = useState<CurveChannel>('all');

  const strokeColor =
    channel === 'r' ? '#f87171' : channel === 'g' ? '#4ade80' : channel === 'b' ? '#60a5fa' : '#f1f5f9';

  // Map curve values to SVG path points (0..260 x, 0..120 y inverted)
  const W = 280;
  const H = 128;
  const midOffset =
    channel === 'all'
      ? colorGrade.curveMidtones
      : channel === 'r'
        ? colorGrade.curveR
        : channel === 'g'
          ? colorGrade.curveG
          : colorGrade.curveB;
  const sh = channel === 'all' ? colorGrade.curveShadows : 0;
  const hi = channel === 'all' ? colorGrade.curveHighlights : 0;

  const p0 = [0, H];
  const p1 = [W * 0.25, H - (0.25 + sh) * H];
  const p2 = [W * 0.5, H - (0.5 + midOffset) * H];
  const p3 = [W * 0.75, H - (0.75 + hi) * H];
  const p4 = [W, 0];

  const pathD = `M ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} L ${p4[0]} ${p4[1]}`;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: 'r', label: 'Merah' },
            { id: 'g', label: 'Hijau' },
            { id: 'b', label: 'Biru' },
          ] as const
        ).map((ch) => (
          <button
            key={ch.id}
            onClick={() => setChannel(ch.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
              channel === ch.id
                ? 'bg-[#1c233a] border-[#5e7bff] text-white'
                : 'bg-transparent border-[#262d45] text-[#8d98b6] hover:text-white'
            }`}
          >
            {ch.label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-[#242a40] bg-[#0b0e16] overflow-hidden p-1.5">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-32 block">
          {/* Grid lines */}
          {[0.25, 0.5, 0.75].map((f) => (
            <g key={f}>
              <line x1={W * f} y1={0} x2={W * f} y2={H} stroke="#1d2336" strokeWidth="1" />
              <line x1={0} y1={H * f} x2={W} y2={H * f} stroke="#1d2336" strokeWidth="1" />
            </g>
          ))}
          <line x1={0} y1={H} x2={W} y2={0} stroke="#283049" strokeDasharray="3 3" strokeWidth="1" />
          <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="2.2" />
          <circle cx={p2[0]} cy={p2[1]} r="4" fill={strokeColor} />
          {channel === 'all' && (
            <>
              <circle cx={p1[0]} cy={p1[1]} r="3" fill="#94a3b8" />
              <circle cx={p3[0]} cy={p3[1]} r="3" fill="#94a3b8" />
            </>
          )}
        </svg>
      </div>

      {channel === 'all' ? (
        <div className="space-y-2">
          <SliderRow
            label="Shadows"
            value={colorGrade.curveShadows}
            min={-0.3}
            max={0.3}
            step={0.01}
            display={`${colorGrade.curveShadows >= 0 ? '+' : ''}${Math.round(colorGrade.curveShadows * 100)}`}
            onChange={(v) => onChange({ curveShadows: v })}
          />
          <SliderRow
            label="Midtones"
            value={colorGrade.curveMidtones}
            min={-0.3}
            max={0.3}
            step={0.01}
            display={`${colorGrade.curveMidtones >= 0 ? '+' : ''}${Math.round(colorGrade.curveMidtones * 100)}`}
            onChange={(v) => onChange({ curveMidtones: v })}
          />
          <SliderRow
            label="Highlights"
            value={colorGrade.curveHighlights}
            min={-0.3}
            max={0.3}
            step={0.01}
            display={`${colorGrade.curveHighlights >= 0 ? '+' : ''}${Math.round(colorGrade.curveHighlights * 100)}`}
            onChange={(v) => onChange({ curveHighlights: v })}
          />
        </div>
      ) : (
        <SliderRow
          label={`Mid ${channel === 'r' ? 'Merah' : channel === 'g' ? 'Hijau' : 'Biru'}`}
          value={channel === 'r' ? colorGrade.curveR : channel === 'g' ? colorGrade.curveG : colorGrade.curveB}
          min={-0.3}
          max={0.3}
          step={0.01}
          display={`${Math.round((channel === 'r' ? colorGrade.curveR : channel === 'g' ? colorGrade.curveG : colorGrade.curveB) * 100)}`}
          onChange={(v) =>
            onChange(channel === 'r' ? { curveR: v } : channel === 'g' ? { curveG: v } : { curveB: v })
          }
        />
      )}

      <button
        onClick={() => onChange(DEFAULT_COLOR_GRADE)}
        className="w-full h-7 rounded-md bg-[#161b2b] hover:bg-[#1e2438] border border-[#262d45] text-[11px] font-medium text-[#b2bdd8] flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        Reset kurva & warna
      </button>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#9aa5c4]">{label}</span>
        <span className="font-mono text-[10.5px] text-[#cfd8ee] tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rk-slider w-full"
      />
    </div>
  );
}

export function InspectorPanel({
  activeSubMode,
  onSubModeChange,
  captionStyle,
  onChangeCaptionStyle,
  colorGrade,
  onChangeColorGrade,
  selectedClip,
  onUpdateClip,
  onDeleteClip,
  selectedSfx,
  onUpdateSfx,
  onDeleteSfx,
  selectedOverlay,
  onUpdateOverlay,
  onDeleteOverlay,
  selectedKeyframe,
  onUpdateKeyframe,
  onDeleteKeyframe,
}: InspectorPanelProps) {
  return (
    <section className="rk-panel flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
      <div className="rk-panel-header shrink-0">
        <span>Pengaturan</span>
        <div className="flex items-center bg-[#0b0e16] rounded-md p-0.5 border border-[#21273b]">
          <button
            onClick={() => onSubModeChange('style')}
            className={`px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 transition cursor-pointer ${
              activeSubMode === 'style' ? 'bg-[#1c233a] text-white' : 'text-[#7f89a8] hover:text-white'
            }`}
          >
            <Sparkles className="w-2.5 h-2.5" />
            Gaya
          </button>
          <button
            onClick={() => onSubModeChange('color')}
            className={`px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 transition cursor-pointer ${
              activeSubMode === 'color' ? 'bg-[#1c233a] text-white' : 'text-[#7f89a8] hover:text-white'
            }`}
          >
            <Palette className="w-2.5 h-2.5" />
            Kurva
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
        {/* Contextual Selected Clip Card */}
        {selectedClip && (
          <div className="rounded-lg bg-[#141827] border border-[#28314c] p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d9e2f6]">
                <Scissors className="w-3.5 h-3.5 text-[#7f96ff]" />
                <span>Klip Terpilih</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => onUpdateClip(selectedClip.id, { muted: !selectedClip.muted })}
                  className="p-1 rounded hover:bg-[#202740] text-[#9aa5c4] hover:text-white cursor-pointer"
                  title="Mute Klip"
                >
                  {selectedClip.muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => onDeleteClip(selectedClip.id)}
                  className="p-1 rounded hover:bg-rose-500/20 text-[#9aa5c4] hover:text-rose-400 cursor-pointer"
                  title="Hapus Klip"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <SliderRow
              label="Volume Audio"
              value={selectedClip.volume}
              min={0}
              max={1.5}
              step={0.05}
              display={`${Math.round(selectedClip.volume * 100)}%`}
              onChange={(v) => onUpdateClip(selectedClip.id, { volume: v })}
            />
            <SliderRow
              label="Zoom Klip (Punch-in)"
              value={selectedClip.zoom}
              min={1}
              max={1.35}
              step={0.01}
              display={`${Math.round(selectedClip.zoom * 100)}%`}
              onChange={(v) => onUpdateClip(selectedClip.id, { zoom: v })}
            />
            <SliderRow
              label="Kecepatan"
              value={selectedClip.speed}
              min={0.5}
              max={1.75}
              step={0.05}
              display={`${selectedClip.speed.toFixed(2)}×`}
              onChange={(v) => onUpdateClip(selectedClip.id, { speed: v })}
            />
          </div>
        )}

        {/* Contextual Selected Camera Keyframe Card (Pro Manual Cinema Camera!) */}
        {selectedKeyframe && (
          <div className="rounded-lg bg-[#0f172b] border border-sky-500/45 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                <Camera className="w-3.5 h-3.5" />
                <span>Keyframe ({selectedKeyframe.time.toFixed(2)}s)</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() =>
                    onUpdateKeyframe(selectedKeyframe.id, { zoom: 1, panX: 0, panY: 0, rotation: 0 })
                  }
                  className="p-1 rounded hover:bg-[#1e2d4d] text-sky-200/70 hover:text-white cursor-pointer"
                  title="Reset ke Wide 100%"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  onClick={() => onDeleteKeyframe(selectedKeyframe.id)}
                  className="p-1 rounded hover:bg-rose-500/20 text-sky-200/70 hover:text-rose-400 cursor-pointer"
                  title="Hapus Keyframe"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Shot Scale buttons */}
            <div className="grid grid-cols-4 gap-1">
              {[1, 1.25, 1.5, 1.75].map((z) => (
                <button
                  key={z}
                  onClick={() => onUpdateKeyframe(selectedKeyframe.id, { zoom: z })}
                  className={`py-1 rounded text-[9.5px] font-mono border cursor-pointer transition ${
                    Math.abs(selectedKeyframe.zoom - z) < 0.03
                      ? 'bg-sky-500 border-sky-400 text-[#07111a] font-bold'
                      : 'bg-[#0a101e] border-sky-500/25 text-sky-200 hover:border-sky-400/60'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>

            <SliderRow
              label="Zoom Kamera"
              value={selectedKeyframe.zoom}
              min={1}
              max={2.2}
              step={0.01}
              display={`${Math.round(selectedKeyframe.zoom * 100)}%`}
              onChange={(v) => onUpdateKeyframe(selectedKeyframe.id, { zoom: v })}
            />
            <SliderRow
              label="Geser Horizontal (Pan X)"
              value={selectedKeyframe.panX}
              min={-0.3}
              max={0.3}
              step={0.005}
              display={`${Math.round(selectedKeyframe.panX * 100)}%`}
              onChange={(v) => onUpdateKeyframe(selectedKeyframe.id, { panX: v })}
            />
            <SliderRow
              label="Geser Vertikal (Pan Y)"
              value={selectedKeyframe.panY}
              min={-0.3}
              max={0.3}
              step={0.005}
              display={`${Math.round(selectedKeyframe.panY * 100)}%`}
              onChange={(v) => onUpdateKeyframe(selectedKeyframe.id, { panY: v })}
            />
            <SliderRow
              label="Tilt / Rotasi"
              value={selectedKeyframe.rotation || 0}
              min={-8}
              max={8}
              step={0.2}
              display={`${(selectedKeyframe.rotation || 0) > 0 ? '+' : ''}${(selectedKeyframe.rotation || 0).toFixed(1)}°`}
              onChange={(v) => onUpdateKeyframe(selectedKeyframe.id, { rotation: v })}
            />
            <div className="space-y-1">
              <span className="text-[10px] text-[#9aa5c4] block">Easing Transisi</span>
              <div className="grid grid-cols-3 gap-1">
                {CAMERA_EASINGS.map((es) => (
                  <button
                    key={es.id}
                    onClick={() => onUpdateKeyframe(selectedKeyframe.id, { easing: es.id as CameraEasing })}
                    className={`py-1 rounded text-[9.5px] font-medium border cursor-pointer transition ${
                      selectedKeyframe.easing === es.id
                        ? 'bg-sky-500/25 border-sky-400 text-white'
                        : 'bg-[#0a101e] border-sky-500/20 text-[#96a6c7] hover:text-white'
                    }`}
                  >
                    {es.short}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[9.5px] text-sky-200/70 leading-snug">
              Tips: drag langsung di layar Preview untuk geser framing, scroll untuk zoom.
            </p>
          </div>
        )}

        {/* Contextual Selected Overlay / Motion Graphic Card */}
        {selectedOverlay && (
          <div className="rounded-lg bg-[#1c1429] border border-fuchsia-500/35 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-fuchsia-300">
                <Layers className="w-3.5 h-3.5" />
                <span>Overlay {selectedOverlay.track}</span>
              </div>
              <button
                onClick={() => onDeleteOverlay(selectedOverlay.id)}
                className="p-1 rounded hover:bg-rose-500/20 text-fuchsia-200/70 hover:text-rose-400 cursor-pointer"
                title="Hapus Overlay"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedOverlay.kind === 'motion-graphic' && (
              <div className="space-y-1.5">
                <label className="block space-y-0.5">
                  <span className="text-[9.5px] text-[#a79fc2]">Judul / Angka</span>
                  <input
                    value={selectedOverlay.title}
                    onChange={(e) => onUpdateOverlay(selectedOverlay.id, { title: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#0f0c18] border border-fuchsia-500/25 text-[11px] text-white outline-none focus:border-fuchsia-400"
                  />
                </label>
                {selectedOverlay.templateId !== 'callout-badge' && selectedOverlay.templateId !== 'cta-pill' && (
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-[#a79fc2]">
                      {selectedOverlay.templateId === 'progress-bar' ? 'Persen (5–100)' : 'Subjudul'}
                    </span>
                    <input
                      value={selectedOverlay.subtitle || ''}
                      onChange={(e) => onUpdateOverlay(selectedOverlay.id, { subtitle: e.target.value })}
                      className="w-full h-7 px-2 rounded bg-[#0f0c18] border border-fuchsia-500/25 text-[11px] text-white outline-none focus:border-fuchsia-400"
                    />
                  </label>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-[#a79fc2]">Badge / Label</span>
                    <input
                      value={selectedOverlay.badge || ''}
                      onChange={(e) => onUpdateOverlay(selectedOverlay.id, { badge: e.target.value })}
                      className="w-full h-7 px-2 rounded bg-[#0f0c18] border border-fuchsia-500/25 text-[10.5px] text-white outline-none"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-[#a79fc2]">Warna Aksen</span>
                    <div className="flex items-center gap-1.5 h-7 px-2 rounded bg-[#0f0c18] border border-fuchsia-500/25">
                      <input
                        type="color"
                        value={selectedOverlay.accentColor}
                        onChange={(e) => onUpdateOverlay(selectedOverlay.id, { accentColor: e.target.value })}
                        className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                      />
                      <span className="font-mono text-[9.5px] text-white/80">{selectedOverlay.accentColor}</span>
                    </div>
                  </label>
                </div>
                {(selectedOverlay.templateId === 'list-poin' ||
                  selectedOverlay.templateId === 'split-compare' ||
                  selectedOverlay.templateId === 'white-checklist' ||
                  selectedOverlay.templateId === 'polaroid-pin') && (
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-[#a79fc2]">Daftar Poin (pisah koma)</span>
                    <input
                      value={(selectedOverlay.items || []).join(', ')}
                      onChange={(e) =>
                        onUpdateOverlay(selectedOverlay.id, {
                          items: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        })
                      }
                      className="w-full h-7 px-2 rounded bg-[#0f0c18] border border-fuchsia-500/25 text-[10.5px] text-white outline-none"
                    />
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <button
                onClick={() => onUpdateOverlay(selectedOverlay.id, { track: 1 })}
                className={`py-1 rounded border cursor-pointer ${
                  selectedOverlay.track === 1
                    ? 'bg-violet-500/30 border-violet-400 text-white'
                    : 'border-[#332a48] text-[#9b93b8]'
                }`}
              >
                Overlay 1
              </button>
              <button
                onClick={() => onUpdateOverlay(selectedOverlay.id, { track: 2 })}
                className={`py-1 rounded border cursor-pointer ${
                  selectedOverlay.track === 2
                    ? 'bg-fuchsia-500/30 border-fuchsia-400 text-white'
                    : 'border-[#332a48] text-[#9b93b8]'
                }`}
              >
                Overlay 2
              </button>
            </div>

            <SliderRow
              label="Durasi"
              value={selectedOverlay.duration}
              min={0.6}
              max={10}
              step={0.1}
              display={`${selectedOverlay.duration.toFixed(1)}s`}
              onChange={(v) => onUpdateOverlay(selectedOverlay.id, { duration: v })}
            />
            <SliderRow
              label="Posisi Y"
              value={selectedOverlay.yPercent}
              min={10}
              max={90}
              step={1}
              display={`${selectedOverlay.yPercent}%`}
              onChange={(v) => onUpdateOverlay(selectedOverlay.id, { yPercent: v })}
            />
            <SliderRow
              label="Skala"
              value={selectedOverlay.scale}
              min={0.5}
              max={1.5}
              step={0.05}
              display={`${Math.round(selectedOverlay.scale * 100)}%`}
              onChange={(v) => onUpdateOverlay(selectedOverlay.id, { scale: v })}
            />
            <SliderRow
              label="Opasitas"
              value={selectedOverlay.opacity}
              min={0.2}
              max={1}
              step={0.05}
              display={`${Math.round(selectedOverlay.opacity * 100)}%`}
              onChange={(v) => onUpdateOverlay(selectedOverlay.id, { opacity: v })}
            />

            {/* AI Rotoscoping sederhana: Di Belakang Kepala/Badan */}
            <div className="pt-1.5 border-t border-fuchsia-500/20 space-y-1.5">
              <label className="flex items-center justify-between text-[10.5px] text-emerald-200 cursor-pointer">
                <span className="flex items-center gap-1.5 font-medium">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  Di Belakang Subjek (AI Depth)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedOverlay.behindSubject)}
                  onChange={(e) => onUpdateOverlay(selectedOverlay.id, { behindSubject: e.target.checked })}
                  className="accent-emerald-400"
                />
              </label>
              {selectedOverlay.behindSubject && (
                <p className="text-[9.5px] text-emerald-200/75 leading-snug">
                  Geser <strong>Posisi Y</strong> ke <strong>28–55%</strong> supaya overlay menyelip rapi di belakang kepala &amp; bahu!
                </p>
              )}
            </div>
          </div>
        )}

        {/* Contextual Selected SFX Card */}
        {selectedSfx && (
          <div className="rounded-lg bg-[#101c1a] border border-emerald-500/30 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-300">
                SFX: {selectedSfx.label}
              </span>
              <button
                onClick={() => onDeleteSfx(selectedSfx.id)}
                className="p-1 rounded hover:bg-rose-500/20 text-emerald-200/70 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <SliderRow
              label="Volume SFX"
              value={selectedSfx.volume}
              min={0}
              max={1}
              step={0.02}
              display={`${Math.round(selectedSfx.volume * 100)}%`}
              onChange={(v) => onUpdateSfx(selectedSfx.id, { volume: v })}
            />
          </div>
        )}

        {activeSubMode === 'color' ? (
          <div className="space-y-4">
            <div>
              <div className="text-[11.5px] font-semibold text-[#e6ecf8] mb-2">Kurva</div>
              <CurveEditor colorGrade={colorGrade} onChange={onChangeColorGrade} />
            </div>

            <div className="pt-2 border-t border-[#1e2438] space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#e6ecf8]">
                <Sliders className="w-3.5 h-3.5 text-[#7f96ff]" />
                <span>Dasar Warna</span>
              </div>
              <SliderRow
                label="Kecerahan"
                value={colorGrade.brightness}
                min={-0.3}
                max={0.3}
                step={0.01}
                display={`${colorGrade.brightness >= 0 ? '+' : ''}${Math.round(colorGrade.brightness * 100)}`}
                onChange={(v) => onChangeColorGrade({ brightness: v })}
              />
              <SliderRow
                label="Kontras"
                value={colorGrade.contrast}
                min={0.6}
                max={1.6}
                step={0.02}
                display={`${Math.round(colorGrade.contrast * 100)}%`}
                onChange={(v) => onChangeColorGrade({ contrast: v })}
              />
              <SliderRow
                label="Saturasi"
                value={colorGrade.saturation}
                min={0}
                max={1.8}
                step={0.02}
                display={`${Math.round(colorGrade.saturation * 100)}%`}
                onChange={(v) => onChangeColorGrade({ saturation: v })}
              />
              <SliderRow
                label="Suhu Warna"
                value={colorGrade.warmth}
                min={-0.8}
                max={0.8}
                step={0.02}
                display={`${colorGrade.warmth >= 0 ? '+' : ''}${Math.round(colorGrade.warmth * 100)}`}
                onChange={(v) => onChangeColorGrade({ warmth: v })}
              />
            </div>

            <HslPerColorEditor colorGrade={colorGrade} onChange={onChangeColorGrade} />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Motion Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[#e6ecf8]">Animasi Motion Caption</span>
                <span className="text-[10px] font-mono text-[#7f96ff]">{captionStyle.motion}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MOTION_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onChangeCaptionStyle({ motion: m.id })}
                    className={`py-1.5 px-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                      captionStyle.motion === m.id
                        ? 'bg-[#5e7bff]/20 border-[#5e7bff] text-white'
                        : 'bg-[#141826] border-[#232940] text-[#95a0be] hover:text-white hover:border-[#343d5e]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <SliderRow
                label="Durasi Motion"
                value={captionStyle.motionDuration}
                min={0.08}
                max={0.45}
                step={0.01}
                display={`${Math.round(captionStyle.motionDuration * 1000)} ms`}
                onChange={(v) => onChangeCaptionStyle({ motionDuration: v })}
              />
            </div>

            {/* Layout Mode */}
            <div className="pt-2 border-t border-[#1e2438] space-y-2">
              <span className="text-[11.5px] font-semibold text-[#e6ecf8] block">Susunan Baris</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'stacked-editorial', label: 'Editorial Tumpuk' },
                    { id: 'inline', label: 'Inline Mengalir' },
                    { id: 'two-line-hero', label: '2 Baris Hero' },
                    { id: 'single-word', label: 'Per Kata Besar' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    onClick={() => onChangeCaptionStyle({ layout: l.id })}
                    className={`py-1.5 px-2 rounded-md text-[10.5px] font-medium border transition cursor-pointer ${
                      captionStyle.layout === l.id
                        ? 'bg-[#5e7bff]/20 border-[#5e7bff] text-white'
                        : 'bg-[#141826] border-[#232940] text-[#95a0be] hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Colors */}
            <div className="pt-2 border-t border-[#1e2438] space-y-2.5">
              <span className="text-[11.5px] font-semibold text-[#e6ecf8] block">Warna Tipografi</span>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#141826] border border-[#232940] text-[10.5px] text-[#aeb9d8]">
                  <span>Teks Utama</span>
                  <input
                    type="color"
                    value={captionStyle.baseColor.startsWith('#') ? captionStyle.baseColor : '#ffffff'}
                    onChange={(e) => onChangeCaptionStyle({ baseColor: e.target.value })}
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#141826] border border-[#232940] text-[10.5px] text-[#aeb9d8]">
                  <span>Highlight</span>
                  <input
                    type="color"
                    value={captionStyle.highlightColor.startsWith('#') ? captionStyle.highlightColor : '#f5c451'}
                    onChange={(e) =>
                      onChangeCaptionStyle({ highlightColor: e.target.value, highlightGradientEnd: undefined })
                    }
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[11px] text-[#aeb9d8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={captionStyle.uppercase}
                    onChange={(e) => onChangeCaptionStyle({ uppercase: e.target.checked })}
                    className="accent-[#5e7bff] rounded"
                  />
                  HURUF KAPITAL
                </label>
                <label className="flex items-center gap-2 text-[11px] text-[#aeb9d8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={captionStyle.highlightItalic}
                    onChange={(e) => onChangeCaptionStyle({ highlightItalic: e.target.checked })}
                    className="accent-[#5e7bff] rounded"
                  />
                  Highlight Italic
                </label>
              </div>
              <div className="space-y-1.5 pt-1">
                <span className="text-[10.5px] text-[#9aa5c4] block">Garis Bawah Highlight</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'none', label: 'Mati' },
                      { id: 'solid', label: 'Garis' },
                      { id: 'brush', label: 'Brush ✎' },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      onClick={() => onChangeCaptionStyle({ highlightUnderline: u.id })}
                      className={`py-1 rounded text-[10px] font-medium border cursor-pointer transition ${
                        (captionStyle.highlightUnderline || 'none') === u.id
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-[#141826] border-[#232940] text-[#95a0be] hover:text-white'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
                <input
                  value={captionStyle.footerNote || ''}
                  onChange={(e) => onChangeCaptionStyle({ footerNote: e.target.value })}
                  placeholder="Catatan sumber bawah (ops. mis. Sumber · Komdigi 2026)"
                  className="w-full h-7 px-2 rounded bg-[#141826] border border-[#232940] text-[10.5px] text-white placeholder:text-[#5b6582] outline-none focus:border-[#5e7bff]"
                />
              </div>
            </div>

            {/* Stroke & Shadow */}
            <div className="pt-2 border-t border-[#1e2438] space-y-2.5">
              <SliderRow
                label="Skala Kata Highlight"
                value={captionStyle.highlightScale}
                min={1}
                max={2.4}
                step={0.05}
                display={`${captionStyle.highlightScale.toFixed(2)}×`}
                onChange={(v) => onChangeCaptionStyle({ highlightScale: v })}
              />
              <SliderRow
                label="Tebal Outline"
                value={captionStyle.strokeWidth || 0}
                min={0}
                max={14}
                step={1}
                display={`${captionStyle.strokeWidth || 0}px`}
                onChange={(v) =>
                  onChangeCaptionStyle({
                    strokeWidth: v,
                    strokeColor: v > 0 ? captionStyle.strokeColor || '#000000' : undefined,
                  })
                }
              />
              <SliderRow
                label="Shadow Blur"
                value={captionStyle.shadowBlur || 0}
                min={0}
                max={40}
                step={1}
                display={`${captionStyle.shadowBlur || 0}px`}
                onChange={(v) =>
                  onChangeCaptionStyle({
                    shadowBlur: v,
                    shadowColor: captionStyle.shadowColor || 'rgba(0,0,0,0.8)',
                  })
                }
              />
            </div>

            {/* AI Rotoscoping Sederhana for Caption */}
            <div className="pt-2 border-t border-[#1e2438] space-y-2">
              <label className="flex items-center justify-between text-[11px] text-emerald-200 cursor-pointer">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  Caption di Belakang Kepala (AI)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(captionStyle.behindSubject)}
                  onChange={(e) => onChangeCaptionStyle({ behindSubject: e.target.checked })}
                  className="accent-emerald-400"
                />
              </label>
              {captionStyle.behindSubject && (
                <SliderRow
                  label="Haluskan Tepi Mask (Feather)"
                  value={captionStyle.depthFeather ?? 3}
                  min={0}
                  max={10}
                  step={0.5}
                  display={`${(captionStyle.depthFeather ?? 3).toFixed(1)}px`}
                  onChange={(v) => onChangeCaptionStyle({ depthFeather: v })}
                />
              )}
              <p className="text-[9.5px] text-[#7f89a8] leading-snug">
                AI Segmenter lokal (gratis, Rp 0). Otomatis memotong siluet kepala &amp; badan agar teks menyelip di belakang subjek.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
