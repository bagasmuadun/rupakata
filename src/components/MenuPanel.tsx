import {
  Camera,
  Check,
  Download,
  Film,
  Layers,
  Loader2,
  Maximize2,
  Music,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BUILTIN_FONTS, CAPTION_CATEGORIES } from '../data/captionTemplates.ts';
import {
  MOTION_GRAPHIC_TEMPLATES,
  type MotionGraphicTemplateDef,
  OVERLAY_CATEGORIES,
} from '../data/motionTemplates.ts';
import { audioEngine } from '../lib/audioEngine.ts';
import { CAMERA_EASINGS } from '../lib/cameraEngine.ts';
import { renderOverlaysToCanvas } from '../lib/overlayRenderer.ts';
import { findFillerCueIds } from '../lib/scriptEditor.ts';
import { formatTimecode } from '../lib/timeMapping.ts';
import type {
  AutoSfxSettings,
  BgmAsset,
  CameraEasing,
  CameraSettings,
  CaptionCategory,
  CaptionCue,
  CaptionTemplateStyle,
  ClipperSettings,
  CustomFontAsset,
  OverlayCategory,
  OverlayImageAsset,
  SfxAsset,
  SfxEvent,
  SilenceRange,
  VideoMeta,
} from '../types.ts';

export type MainMenuTab = 'footage' | 'teks' | 'visual' | 'suara' | 'render';
export type TextSubTab = 'caption' | 'template' | 'fix-typo' | 'ukuran' | 'kamera';

interface MenuPanelProps {
  mainTab: MainMenuTab;
  onMainTabChange: (t: MainMenuTab) => void;
  textSubTab: TextSubTab;
  onTextSubTabChange: (t: TextSubTab) => void;
  video: VideoMeta | null;
  videosLibrary: VideoMeta[];
  onSelectVideo: (v: VideoMeta) => void;
  onUploadVideo: (file: File) => void;
  uploadingVideo: boolean;

  // Clipper
  clipper: ClipperSettings;
  onChangeClipper: (patch: Partial<ClipperSettings>) => void;
  detectedSilences: SilenceRange[];
  proposedClipsCount: number;
  savedSeconds: number;
  detectingSilence: boolean;
  onDetectSilence: () => void;
  onApplyAutoClipper: () => void;
  onResetFullVideo: () => void;

  // Auto caption (Whisper)
  whisperAvailable: boolean;
  whisperModelName: string | null;
  transcribing: boolean;
  onGenerateCaptions: (opts: { language: 'auto' | 'id' | 'en'; initialPrompt: string; wordsPerCue: number }) => void;
  captions: CaptionCue[];
  selectedCueId: string | null;
  onSelectCue: (id: string, seekTime?: number) => void;
  onAddManualCue: () => void;
  onDeleteCue: (id: string) => void;
  onCutCueFromVideo: (cueId: string) => void;
  onCutAllFillers: () => void;
  onUpdateCueWord: (cueId: string, wordId: string, text: string) => void;
  onToggleWordHighlight: (cueId: string, wordId: string) => void;
  onReplaceAllText: (find: string, replace: string) => number;
  onClearAllCaptions: () => void;

  // Templates & Style
  templates: CaptionTemplateStyle[];
  customPresets: CaptionTemplateStyle[];
  activeTemplateId: string;
  captionStyle: CaptionTemplateStyle;
  onApplyTemplate: (tpl: CaptionTemplateStyle) => void;
  onChangeCaptionStyle: (patch: Partial<CaptionTemplateStyle>) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  customFonts: CustomFontAsset[];
  onUploadFont: (file: File) => void;

  // Camera (Full Manual Cinema Camera)
  camera: CameraSettings;
  onChangeCamera: (patch: Partial<CameraSettings>) => void;
  onAddCameraKeyframeAtPlayhead: () => void;
  onAddCameraShotPreset: (preset: { label: string; zoom: number; rotation?: number; panX?: number; panY?: number }) => void;
  onClearCameraKeyframes: () => void;
  onSelectCameraKeyframe: (id: string, time: number) => void;

  // Visual / Overlays (Fase 2 & Auto-Director Fase 3)
  overlayImages: OverlayImageAsset[];
  onAddMotionGraphic: (tpl: MotionGraphicTemplateDef, track: 1 | 2) => void;
  onAddOverlayImage: (img: OverlayImageAsset, track: 1 | 2) => void;
  onUploadOverlayImage: (file: File) => void;
  onOpenAutoDirector: () => void;

  // Audio / SFX (Auto SFX vs Manual per-caption)
  sfxAssets: SfxAsset[];
  sfxEvents: SfxEvent[];
  bgmAssets: BgmAsset[];
  autoSfx: AutoSfxSettings;
  onChangeAutoSfx: (patch: Partial<AutoSfxSettings>) => void;
  onRegenerateAutoSfx: () => void;
  onSetCueSfx: (cueId: string, sfxId: string | null) => void;
  onClearAllSfxEvents: () => void;
  onAddSfxAtPlayhead: (asset: SfxAsset) => void;
  onUploadSfx: (file: File) => void;
  onAddBgmToTimeline: (asset: BgmAsset) => void;
  onUploadBgm: (file: File) => void;

  // Render
  exportsList: Array<{ filename: string; url: string; size: number; createdAt: string }>;
  onOpenExport: () => void;
  onRefreshExports: () => void;
}

function TemplatePreviewCard({
  tpl,
  active,
  onClick,
  onDelete,
}: {
  tpl: CaptionTemplateStyle;
  active: boolean;
  onClick: () => void;
  onDelete?: () => void;
}) {
  const lines = tpl.sampleLines || ['Bahwa gue', 'lihat', 'proyeksi gue'];
  const isStacked = tpl.layout === 'stacked-editorial' || tpl.layout === 'two-line-hero';
  const mainLine = lines.length >= 2 ? lines[1] : lines[0];

  return (
    <div
      onClick={onClick}
      className={`group relative rounded-xl p-2.5 h-[106px] flex flex-col justify-between cursor-pointer transition border overflow-hidden ${
        active
          ? 'bg-[#171e33] border-[#5e7bff] shadow-[0_0_0_1px_rgba(94,123,255,0.4)]'
          : 'bg-[#151824] border-[#242a3f] hover:border-[#374061] hover:bg-[#191d2c]'
      }`}
    >
      {onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Hapus preset"
          className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/50 hover:bg-rose-500 text-white/75 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer z-10"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}

      {/* Subtle ambient glow for neon/gradient templates */}
      {tpl.highlightGradientEnd && (
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 48%, ${tpl.highlightColor}, transparent 62%)`,
          }}
        />
      )}

      <div className="flex-1 flex flex-col items-center justify-center leading-tight text-center pointer-events-none relative z-[1]">
        {isStacked ? (
          <>
            {lines.length >= 2 && (
              <span
                className="text-[9.5px] opacity-90"
                style={{
                  fontFamily: `"${tpl.baseFont}", sans-serif`,
                  fontWeight: tpl.baseWeight,
                  color: tpl.baseColor,
                }}
              >
                {lines[0]}
              </span>
            )}
            <span
              className="leading-[0.98]"
              style={{
                fontFamily: `"${tpl.highlightFont}", Georgia, serif`,
                fontWeight: tpl.highlightWeight,
                fontStyle: tpl.highlightItalic ? 'italic' : 'normal',
                fontSize: tpl.highlightScale >= 1.7 ? '21px' : '17px',
                color: tpl.highlightGradientEnd ? 'transparent' : tpl.highlightColor,
                backgroundImage: tpl.highlightGradientEnd
                  ? `linear-gradient(90deg, ${tpl.highlightColor}, ${tpl.highlightGradientEnd})`
                  : undefined,
                WebkitBackgroundClip: tpl.highlightGradientEnd ? 'text' : undefined,
                textShadow: tpl.glowColor ? `0 0 12px ${tpl.glowColor}` : '0 2px 6px rgba(0,0,0,0.65)',
              }}
            >
              {mainLine}
            </span>
            {lines[2] && (
              <span
                className="text-[9px] opacity-80"
                style={{
                  fontFamily: `"${tpl.baseFont}", sans-serif`,
                  fontWeight: tpl.baseWeight,
                  color: tpl.baseColor,
                }}
              >
                {lines[2]}
              </span>
            )}
          </>
        ) : (
          <div
            className={`flex flex-wrap items-center justify-center gap-1 ${
              tpl.backgroundPill && !tpl.backgroundPill.highlightPillColor
                ? 'px-2 py-1 rounded-md'
                : ''
            }`}
            style={{
              backgroundColor:
                tpl.backgroundPill && !tpl.backgroundPill.highlightPillColor
                  ? tpl.backgroundPill.color
                  : undefined,
            }}
          >
            {lines.slice(0, 3).map((word, idx) => {
              const isHi = idx === Math.min(1, lines.length - 1);
              return (
                <span
                  key={idx}
                  className={
                    isHi && tpl.backgroundPill?.highlightPillColor ? 'px-1.5 py-0.5 rounded' : ''
                  }
                  style={{
                    fontFamily: `"${isHi ? tpl.highlightFont : tpl.baseFont}", sans-serif`,
                    fontWeight: isHi ? tpl.highlightWeight : tpl.baseWeight,
                    fontStyle: isHi && tpl.highlightItalic ? 'italic' : 'normal',
                    fontSize: tpl.layout === 'single-word' ? '18px' : '11.5px',
                    textTransform: tpl.uppercase ? 'uppercase' : 'none',
                    color: isHi ? tpl.highlightColor : tpl.baseColor,
                    backgroundColor:
                      isHi && tpl.backgroundPill?.highlightPillColor
                        ? tpl.backgroundPill.highlightPillColor
                        : undefined,
                    textShadow: tpl.strokeColor
                      ? '0 1px 0 #000, 0 -1px 0 #000, 1px 0 0 #000, -1px 0 0 #000'
                      : '0 2px 4px rgba(0,0,0,0.6)',
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-1 relative z-[1]">
        <span className="text-[10px] font-medium text-[#b8c3df] truncate">{tpl.name}</span>
        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#6d87ff] shrink-0" />}
      </div>
    </div>
  );
}

export function MenuPanel(props: MenuPanelProps) {
  const {
    mainTab,
    onMainTabChange,
    textSubTab,
    onTextSubTabChange,
    video,
    videosLibrary,
    onSelectVideo,
    onUploadVideo,
    uploadingVideo,
    clipper,
    onChangeClipper,
    detectedSilences,
    proposedClipsCount,
    savedSeconds,
    detectingSilence,
    onDetectSilence,
    onApplyAutoClipper,
    onResetFullVideo,
    whisperAvailable,
    whisperModelName,
    transcribing,
    onGenerateCaptions,
    captions,
    selectedCueId,
    onSelectCue,
    onAddManualCue,
    onDeleteCue,
    onCutCueFromVideo,
    onCutAllFillers,
    onUpdateCueWord,
    onToggleWordHighlight,
    onReplaceAllText,
    onClearAllCaptions,
    templates,
    customPresets,
    activeTemplateId,
    captionStyle,
    onApplyTemplate,
    onChangeCaptionStyle,
    onSaveCustomPreset,
    onDeleteCustomPreset,
    customFonts,
    onUploadFont,
    camera,
    onChangeCamera,
    onAddCameraKeyframeAtPlayhead,
    onAddCameraShotPreset,
    onClearCameraKeyframes,
    onSelectCameraKeyframe,
    overlayImages,
    onAddMotionGraphic,
    onAddOverlayImage,
    onUploadOverlayImage,
    onOpenAutoDirector,
    sfxAssets,
    sfxEvents,
    bgmAssets,
    autoSfx,
    onChangeAutoSfx,
    onRegenerateAutoSfx,
    onSetCueSfx,
    onClearAllSfxEvents,
    onAddSfxAtPlayhead,
    onUploadSfx,
    onAddBgmToTimeline,
    onUploadBgm,
    exportsList,
    onOpenExport,
    onRefreshExports,
  } = props;

  const videoInputRef = useRef<HTMLInputElement>(null);
  const sfxInputRef = useRef<HTMLInputElement>(null);
  const bgmInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const overlayImgInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<CaptionCategory>('Semua');
  const [overlayCategory, setOverlayCategory] = useState<OverlayCategory>('Semua');
  const [targetOverlayTrack, setTargetOverlayTrack] = useState<1 | 2>(1);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  // Auto Caption options
  const [capLang, setCapLang] = useState<'auto' | 'id' | 'en'>('auto');
  const [wordsPerCue, setWordsPerCue] = useState(3);
  const [initialPrompt, setInitialPrompt] = useState('');

  // Fix Typo find & replace
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [replaceMsg, setReplaceMsg] = useState('');

  useEffect(() => {
    if (mainTab === 'render') onRefreshExports();
  }, [mainTab]);

  const filteredTemplates =
    category === 'Semua' ? templates : templates.filter((t) => t.category === category);

  const allFonts = [...BUILTIN_FONTS, ...customFonts.map((f) => f.name)];

  const handleConfirmSavePreset = () => {
    const clean = presetName.trim() || `Gaya ${customPresets.length + 1}`;
    onSaveCustomPreset(clean);
    setPresetName('');
    setSavingPreset(false);
  };

  const handleReplaceAll = () => {
    if (!findText.trim()) return;
    const count = onReplaceAllText(findText, replaceText);
    setReplaceMsg(count > 0 ? `${count} kata diperbarui` : 'Tidak ditemukan');
    setTimeout(() => setReplaceMsg(''), 2500);
  };

  return (
    <section className="rk-panel flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
      <div className="rk-panel-header shrink-0">
        <span>Menu</span>
        {whisperModelName && mainTab === 'teks' && (
          <span className="text-[9.5px] font-mono text-emerald-400/80">Whisper Ready</span>
        )}
      </div>

      {/* Top Horizontal Icon Tabs (matching screenshot: Footage / Teks / Visual / Suara / Render) */}
      <div className="grid grid-cols-5 border-b border-[#1f2438] bg-[#0c0f18] shrink-0">
        {(
          [
            { id: 'footage', label: 'Footage', icon: Film },
            { id: 'teks', label: 'Teks', icon: Type },
            { id: 'visual', label: 'Visual', icon: Layers },
            { id: 'suara', label: 'Suara', icon: Volume2 },
            { id: 'render', label: 'Render', icon: Download },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const isActive = mainTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onMainTabChange(t.id)}
              className={`relative py-2.5 flex flex-col items-center gap-1 text-[10.5px] font-medium transition cursor-pointer ${
                isActive ? 'text-white' : 'text-[#7c87a6] hover:text-[#cbd5ec]'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[#7f96ff]' : ''}`} />
              <span>{t.label}</span>
              {isActive && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#6d87ff]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* TEKS TAB: Left sub-rail + content */}
        {mainTab === 'teks' && (
          <>
            <nav className="w-[54px] sm:w-[66px] shrink-0 border-r border-[#1e2438] bg-[#0d1019] py-2 flex flex-col items-center gap-1">
              {(
                [
                  { id: 'caption', label: 'Caption', icon: Subtitles },
                  { id: 'template', label: 'Template', icon: Sparkles },
                  { id: 'fix-typo', label: 'Fix Typo', icon: Wand2 },
                  { id: 'ukuran', label: 'Ukuran', icon: Maximize2 },
                  { id: 'kamera', label: 'Kamera', icon: Camera },
                ] as const
              ).map((sub) => {
                const Icon = sub.icon;
                const active = textSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    onClick={() => onTextSubTabChange(sub.id)}
                    className={`w-[46px] sm:w-[54px] py-2 rounded-lg flex flex-col items-center gap-1 text-[9px] sm:text-[9.5px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#1b223a] text-[#8ea4ff] border border-[#2f3b63]'
                        : 'text-[#7f89a8] hover:text-white hover:bg-[#141827] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="leading-none">{sub.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 space-y-3">
              {/* SUB: CAPTION (Auto-Caption Whisper ID-EN) */}
              {textSubTab === 'caption' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#141827] border border-[#252c44] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-white">Auto Caption Lokal</span>
                      <span
                        className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-medium ${
                          whisperAvailable
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {whisperAvailable ? 'Gratis · Offline' : 'Model?'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#8b96b5]">Bahasa</span>
                        <select
                          value={capLang}
                          onChange={(e) => setCapLang(e.target.value as 'auto' | 'id' | 'en')}
                          className="w-full h-8 px-2 rounded-lg bg-[#0d1019] border border-[#262d45] text-[11px] text-white outline-none"
                        >
                          <option value="auto">Campur ID–EN</option>
                          <option value="id">Indonesia</option>
                          <option value="en">English</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#8b96b5]">Kata / Baris</span>
                        <select
                          value={wordsPerCue}
                          onChange={(e) => setWordsPerCue(Number(e.target.value))}
                          className="w-full h-8 px-2 rounded-lg bg-[#0d1019] border border-[#262d45] text-[11px] text-white outline-none"
                        >
                          <option value={2}>2 kata (cepat)</option>
                          <option value={3}>3 kata (ideal)</option>
                          <option value={4}>4 kata</option>
                          <option value={5}>5 kata</option>
                        </select>
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-[10px] text-[#8b96b5]">
                        Hint Kosakata / Nama Brand (opsional)
                      </span>
                      <input
                        value={initialPrompt}
                        onChange={(e) => setInitialPrompt(e.target.value)}
                        placeholder="mis. RupaKata, UGC, SaaS, hook, lo, gue..."
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0d1019] border border-[#262d45] text-[11px] text-white placeholder:text-[#555f7d] outline-none focus:border-[#5e7bff]"
                      />
                    </label>

                    <button
                      disabled={!video || !whisperAvailable || transcribing}
                      onClick={() => onGenerateCaptions({ language: capLang, initialPrompt, wordsPerCue })}
                      className="w-full h-9 rounded-lg bg-[#6b86ff] hover:bg-[#7d95ff] disabled:opacity-40 text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      {transcribing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Mentranskripsi Audio...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          Generate Auto Caption
                        </>
                      )}
                    </button>

                    {!video && (
                      <p className="text-[10.5px] text-amber-300/80 text-center">
                        Import video dulu di tab Footage atau klik Preview.
                      </p>
                    )}
                    {whisperModelName && (
                      <p className="text-[9.5px] text-[#6d7899] font-mono text-center truncate">
                        Model: {whisperModelName}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={onAddManualCue}
                      disabled={!video}
                      className="flex-1 h-8 rounded-lg bg-[#161b2b] hover:bg-[#1e2438] disabled:opacity-40 border border-[#262d45] text-[11px] font-medium text-[#d4ddf3] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Manual
                    </button>
                    {captions.length > 0 && (
                      <button
                        onClick={onClearAllCaptions}
                        className="h-8 px-3 rounded-lg bg-[#161b2b] hover:bg-rose-500/20 border border-[#262d45] hover:border-rose-500/40 text-[11px] text-[#95a0be] hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Hapus Semua
                      </button>
                    )}
                  </div>

                  {captions.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[10.5px] text-[#8a94b2] flex items-center justify-between">
                        <span>{captions.length} segmen caption</span>
                        <button
                          onClick={() => onTextSubTabChange('fix-typo')}
                          className="text-[#8ea4ff] hover:underline cursor-pointer"
                        >
                          Buka Fix Typo →
                        </button>
                      </div>
                      <div className="space-y-1 max-h-[190px] overflow-y-auto pr-0.5">
                        {captions.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => onSelectCue(c.id, c.start)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition cursor-pointer ${
                              selectedCueId === c.id
                                ? 'bg-[#1a223b] border-[#5e7bff] text-white'
                                : 'bg-[#121623] border-[#20263b] text-[#c2cce6] hover:border-[#303957]'
                            }`}
                          >
                            <span className="truncate">{c.text}</span>
                            <span className="font-mono text-[9.5px] text-[#6d7899] shrink-0">
                              {formatTimecode(c.start, false)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SUB: TEMPLATE (matching Klipin screenshot!) */}
              {textSubTab === 'template' && (
                <div className="space-y-3">
                  {/* Save current style button */}
                  {savingPreset ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleConfirmSavePreset();
                          if (e.key === 'Escape') setSavingPreset(false);
                        }}
                        placeholder="Nama gaya saya..."
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[#0d1019] border border-[#5e7bff] text-[11.5px] text-white outline-none"
                      />
                      <button
                        onClick={handleConfirmSavePreset}
                        className="h-8 px-2.5 rounded-lg bg-[#5e7bff] text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setSavingPreset(false)}
                        className="h-8 px-2 rounded-lg bg-[#191e30] text-[#95a0be] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setSavingPreset(true)}
                      className="w-full h-8 rounded-lg bg-[#161a29] hover:bg-[#1e2438] border border-[#283049] text-[11.5px] font-medium text-[#dde5f9] flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#8ea4ff]" />
                      Simpan gaya sekarang
                    </button>
                  )}

                  {/* Punya saya */}
                  {customPresets.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-[#95a0be]">Punya saya</span>
                      <div className="grid grid-cols-2 gap-2">
                        {customPresets.map((tpl) => (
                          <TemplatePreviewCard
                            key={tpl.id}
                            tpl={tpl}
                            active={activeTemplateId === tpl.id}
                            onClick={() => onApplyTemplate(tpl)}
                            onDelete={() => onDeleteCustomPreset(tpl.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Category pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {CAPTION_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setCategory(cat)}
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium border transition cursor-pointer ${
                          category === cat
                            ? 'bg-[#6b86ff] border-[#6b86ff] text-white'
                            : 'bg-transparent border-[#252c44] text-[#96a1bf] hover:text-white hover:border-[#394366]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {/* Template grid */}
                  <div className="grid grid-cols-2 gap-2 pb-2">
                    {filteredTemplates.map((tpl) => (
                      <TemplatePreviewCard
                        key={tpl.id}
                        tpl={tpl}
                        active={activeTemplateId === tpl.id}
                        onClick={() => onApplyTemplate(tpl)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* SUB: FIX TYPO */}
              {textSubTab === 'fix-typo' && (
                <div className="space-y-3">
                  {/* Find & Replace */}
                  <div className="rounded-xl bg-[#141827] border border-[#242a40] p-2.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#dbe4f8]">
                      <Search className="w-3 h-3 text-[#7f96ff]" />
                      <span>Cari & Ganti Cepat</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={findText}
                        onChange={(e) => setFindText(e.target.value)}
                        placeholder="Kata salah..."
                        className="h-7 px-2 rounded bg-[#0c0f18] border border-[#262d45] text-[11px] text-white outline-none focus:border-[#5e7bff]"
                      />
                      <input
                        value={replaceText}
                        onChange={(e) => setReplaceText(e.target.value)}
                        placeholder="Ganti jadi..."
                        className="h-7 px-2 rounded bg-[#0c0f18] border border-[#262d45] text-[11px] text-white outline-none focus:border-[#5e7bff]"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-emerald-400">{replaceMsg}</span>
                      <button
                        onClick={handleReplaceAll}
                        className="h-7 px-3 rounded-md bg-[#5e7bff] hover:bg-[#718aff] text-white text-[10.5px] font-semibold cursor-pointer"
                      >
                        Ganti Semua
                      </button>
                    </div>
                  </div>

                  {/* Text-Based Editing (Descript-style): Cut filler words & video segments right from text */}
                  <div className="rounded-xl bg-[#1a1322] border border-rose-500/25 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold text-rose-200 flex items-center gap-1">
                        <Scissors className="w-3 h-3" /> Edit Video Lewat Teks
                      </div>
                      <div className="text-[9.5px] text-[#a397b0]">
                        Klik ✂️ pada baris untuk potong bagian videonya.
                      </div>
                    </div>
                    <button
                      onClick={onCutAllFillers}
                      disabled={captions.length === 0}
                      className="h-7 px-2.5 rounded-md bg-rose-500/20 hover:bg-rose-500 disabled:opacity-35 border border-rose-400/40 text-rose-200 hover:text-white text-[10px] font-semibold shrink-0 transition cursor-pointer"
                    >
                      Buang Filler
                    </button>
                  </div>

                  <p className="text-[10px] text-[#7f89a8]">
                    Klik bintang ⭐ pada kata untuk menjadikannya <strong>Highlight</strong> (serif italic + aksen warna).
                  </p>

                  {captions.length === 0 ? (
                    <div className="py-8 text-center text-[11.5px] text-[#75809f]">
                      Belum ada caption. Generate dulu di tab <strong>Caption</strong>.
                    </div>
                  ) : (
                    <div className="space-y-2 pb-2">
                      {(() => {
                        const { fullFillerCueIds } = findFillerCueIds(captions);
                        return captions.map((cue, ci) => {
                          const isFiller = fullFillerCueIds.has(cue.id);
                          return (
                        <div
                          key={cue.id}
                          onClick={() => onSelectCue(cue.id, cue.start)}
                          className={`rounded-lg border p-2 space-y-1.5 transition cursor-pointer ${
                            selectedCueId === cue.id
                              ? 'bg-[#171e35] border-[#5e7bff]'
                              : isFiller
                                ? 'bg-rose-950/35 border-rose-500/40'
                                : 'bg-[#121623] border-[#22283d] hover:border-[#323b59]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[9.5px] font-mono text-[#7c87a6] gap-1.5">
                            <span className="flex items-center gap-1">
                              #{ci + 1} · {formatTimecode(cue.start)} → {formatTimecode(cue.end)}
                              {isFiller && (
                                <span className="px-1 rounded bg-rose-500/30 text-rose-200 text-[8.5px]">
                                  filler
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-1">
                              <select
                                value={sfxEvents.find((e) => e.cueId === cue.id && !e.isHighlightAccent)?.sfxId || ''}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onSetCueSfx(cue.id, val || null);
                                  if (val) {
                                    const asset = sfxAssets.find((s) => s.id === val);
                                    if (asset) audioEngine.audition(asset.url, autoSfx.volume);
                                  }
                                }}
                                title="Pilih SFX untuk segmen teks ini"
                                className="h-5 max-w-[92px] px-1 rounded bg-[#0b0e16] border border-emerald-500/25 text-[9px] text-emerald-200 outline-none cursor-pointer"
                              >
                                <option value="">Tanpa SFX</option>
                                {sfxAssets.map((s) => (
                                  <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                              </select>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCutCueFromVideo(cue.id);
                                }}
                                title="Potong segmen ucapan ini dari video & timeline (ala Descript)"
                                className="p-0.5 rounded hover:bg-rose-500/25 text-[#9ca7c4] hover:text-rose-300 cursor-pointer"
                              >
                                <Scissors className="w-3 h-3" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteCue(cue.id);
                                }}
                                title="Hapus teks caption saja (video tetap)"
                                className="hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {cue.words.map((w) => (
                              <div
                                key={w.id}
                                className={`flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 ${
                                  w.isHighlight
                                    ? 'bg-amber-500/15 border-amber-400/50'
                                    : 'bg-[#0b0e16] border-[#262d45]'
                                }`}
                              >
                                <input
                                  value={w.text}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => onUpdateCueWord(cue.id, w.id, e.target.value)}
                                  size={Math.max(2, w.text.length)}
                                  className={`bg-transparent outline-none text-[11px] font-medium ${
                                    w.isHighlight ? 'text-amber-300' : 'text-[#e5ecfb]'
                                  }`}
                                />
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleWordHighlight(cue.id, w.id);
                                  }}
                                  title="Toggle Highlight Word"
                                  className="ml-0.5 cursor-pointer"
                                >
                                  <Star
                                    className={`w-2.5 h-2.5 ${
                                      w.isHighlight ? 'fill-amber-400 text-amber-400' : 'text-[#5b6585] hover:text-amber-300'
                                    }`}
                                  />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* SUB: UKURAN & FONT */}
              {textSubTab === 'ukuran' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label className="space-y-1 block">
                      <span className="text-[10.5px] text-[#9aa5c4]">Font Utama (Sans)</span>
                      <select
                        value={captionStyle.baseFont}
                        onChange={(e) => onChangeCaptionStyle({ baseFont: e.target.value })}
                        className="w-full h-8 px-2 rounded-lg bg-[#141827] border border-[#262d45] text-[11.5px] text-white outline-none"
                      >
                        {allFonts.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[10.5px] text-[#9aa5c4]">Font Highlight (Serif / Aksen)</span>
                      <select
                        value={captionStyle.highlightFont}
                        onChange={(e) => onChangeCaptionStyle({ highlightFont: e.target.value })}
                        className="w-full h-8 px-2 rounded-lg bg-[#141827] border border-[#262d45] text-[11.5px] text-white outline-none"
                      >
                        {allFonts.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </label>

                    <input
                      ref={fontInputRef}
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadFont(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      onClick={() => fontInputRef.current?.click()}
                      className="w-full h-8 rounded-lg bg-[#161b2b] hover:bg-[#1f263c] border border-dashed border-[#343d5e] text-[11px] text-[#b8c4e0] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      Upload Font Sendiri (.ttf / .otf)
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[#1e2438] space-y-2.5">
                    <CompactSlider
                      label="Ukuran Font"
                      value={captionStyle.fontSize}
                      min={28}
                      max={110}
                      step={1}
                      display={`${captionStyle.fontSize}px`}
                      onChange={(v) => onChangeCaptionStyle({ fontSize: v })}
                    />
                    <CompactSlider
                      label="Posisi Vertikal (Y)"
                      value={captionStyle.yPercent}
                      min={15}
                      max={88}
                      step={1}
                      display={`${captionStyle.yPercent}%`}
                      onChange={(v) => onChangeCaptionStyle({ yPercent: v })}
                    />
                    <CompactSlider
                      label="Posisi Horizontal (X)"
                      value={captionStyle.xOffset}
                      min={-220}
                      max={220}
                      step={5}
                      display={`${captionStyle.xOffset}px`}
                      onChange={(v) => onChangeCaptionStyle({ xOffset: v })}
                    />
                    <CompactSlider
                      label="Tinggi Baris"
                      value={captionStyle.lineHeight}
                      min={0.8}
                      max={1.6}
                      step={0.02}
                      display={captionStyle.lineHeight.toFixed(2)}
                      onChange={(v) => onChangeCaptionStyle({ lineHeight: v })}
                    />
                    <CompactSlider
                      label="Lebar Maksimal"
                      value={captionStyle.maxWidthPercent}
                      min={45}
                      max={94}
                      step={1}
                      display={`${captionStyle.maxWidthPercent}%`}
                      onChange={(v) => onChangeCaptionStyle({ maxWidthPercent: v })}
                    />
                  </div>
                </div>
              )}

              {/* SUB: KAMERA — Full Manual Pro Cinema Camera */}
              {textSubTab === 'kamera' && (
                <div className="space-y-3">
                  {/* Master Toggles */}
                  <div className="rounded-xl bg-[#0e1424] border border-sky-500/25 p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-semibold text-sky-300 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" />
                        Kamera Manual ◆
                      </span>
                      <label className="flex items-center gap-1.5 text-[10.5px] text-sky-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={camera.enabled}
                          onChange={(e) => onChangeCamera({ enabled: e.target.checked })}
                          className="accent-sky-400"
                        />
                        Aktif
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-[10px] text-[#aebad6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={camera.moveCaptions}
                        onChange={(e) => onChangeCamera({ moveCaptions: e.target.checked })}
                        className="accent-sky-400"
                      />
                      Ikutkan teks caption saat kamera bergerak
                    </label>
                  </div>

                  {/* One-click manual Shot Presets at playhead */}
                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-semibold text-[#d4ddf3] block">
                      Tambah Shot di Playhead
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { label: 'Wide 100%', zoom: 1.0, rotation: 0 },
                          { label: 'Medium 125%', zoom: 1.25, rotation: 0 },
                          { label: 'Close-Up 150%', zoom: 1.5, rotation: 0 },
                          { label: 'Punch 175%', zoom: 1.75, rotation: 0 },
                          { label: 'Tilt Kiri -3°', zoom: 1.18, rotation: -3 },
                          { label: 'Tilt Kanan +3°', zoom: 1.18, rotation: 3 },
                        ] as const
                      ).map((shot) => (
                        <button
                          key={shot.label}
                          disabled={!video}
                          onClick={() => onAddCameraShotPreset(shot)}
                          className="h-8 px-2 rounded-lg bg-[#141c30] hover:bg-[#1e2c4a] disabled:opacity-40 border border-sky-500/25 hover:border-sky-400/70 text-[10.5px] font-medium text-sky-100 flex items-center justify-between transition cursor-pointer disabled:cursor-not-allowed"
                        >
                          <span>{shot.label}</span>
                          <span className="text-[9px] text-sky-300/80">◆</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Default Easing Picker */}
                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-semibold text-[#d4ddf3] block">
                      Easing Default
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {CAMERA_EASINGS.map((es) => (
                        <button
                          key={es.id}
                          onClick={() => onChangeCamera({ defaultEasing: es.id as CameraEasing })}
                          className={`py-1.5 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                            camera.defaultEasing === es.id
                              ? 'bg-sky-500/25 border-sky-400 text-white'
                              : 'bg-[#121623] border-[#242c44] text-[#96a3c2] hover:text-white'
                          }`}
                        >
                          {es.short}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Keyframe Controls + List */}
                  <div className="rounded-xl bg-[#0e1424] border border-sky-500/20 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-sky-200">
                      <span>Keyframe Terpasang ({camera.keyframes.length})</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={onAddCameraKeyframeAtPlayhead}
                        disabled={!video}
                        className="h-7 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-[#07111a] text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Keyframe
                      </button>
                      <button
                        onClick={onClearCameraKeyframes}
                        disabled={camera.keyframes.length === 0}
                        className="h-7 rounded-md bg-[#161a28] hover:bg-rose-500/20 disabled:opacity-40 border border-[#2a314a] text-[10.5px] text-[#aeb9d8] hover:text-rose-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus Semua
                      </button>
                    </div>
                    {camera.keyframes.length === 0 ? (
                      <p className="text-[10px] text-[#7c8eb2] leading-relaxed py-1">
                        Klik salah satu <strong>Shot Preset</strong> di atas atau <strong>double-click</strong> track <strong>Kamera ◆</strong> di timeline. Saat keyframe dipilih, kamu bisa <strong>drag langsung di Preview</strong> untuk atur posisi &amp; scroll untuk zoom.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-40 overflow-y-auto pt-1">
                        {[...camera.keyframes]
                          .sort((a, b) => a.time - b.time)
                          .map((kf) => (
                            <button
                              key={kf.id}
                              onClick={() => onSelectCameraKeyframe(kf.id, kf.time)}
                              className="w-full px-2 py-1 rounded bg-[#10182b] hover:bg-[#192542] border border-sky-500/20 flex items-center justify-between text-[10px] cursor-pointer"
                            >
                              <span className="text-sky-200 truncate">
                                ◆ {kf.label || `${Math.round(kf.zoom * 100)}%`}
                              </span>
                              <span className="font-mono text-[#7f92ba] shrink-0 ml-1">
                                {kf.time.toFixed(1)}s · {Math.round(kf.zoom * 100)}%
                                {Math.abs(kf.rotation || 0) > 0.1 ? ` ${kf.rotation > 0 ? '+' : ''}${kf.rotation.toFixed(0)}°` : ''}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* FOOTAGE TAB (Import + Two-Mode Clipper: Manual / Otomatis) */}
        {mainTab === 'footage' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadVideo(f);
                e.target.value = '';
              }}
            />

            <button
              onClick={() => videoInputRef.current?.click()}
              disabled={uploadingVideo}
              className="w-full h-11 rounded-xl bg-[#161c2e] hover:bg-[#1e263d] border border-dashed border-[#445487] text-[12px] font-semibold text-[#dfe7fb] flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {uploadingVideo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#7f96ff]" />
                  Memproses Video & Waveform...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-[#7f96ff]" />
                  Upload Video Talking Head
                </>
              )}
            </button>

            {/* TWO-MODE CLIPPER */}
            <div className="rounded-xl bg-[#131726] border border-[#252c44] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
                <Scissors className="w-3.5 h-3.5 text-[#7f96ff]" />
                <span>Potong & Clipper</span>
              </div>

              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#0b0e17] border border-[#20263b]">
                <button
                  onClick={() => onChangeClipper({ mode: 'manual' })}
                  className={`py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    clipper.mode === 'manual' ? 'bg-[#1f2742] text-white' : 'text-[#828dab] hover:text-white'
                  }`}
                >
                  Edit Manual
                </button>
                <button
                  onClick={() => onChangeClipper({ mode: 'auto' })}
                  className={`py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    clipper.mode === 'auto' ? 'bg-[#5e7bff] text-white' : 'text-[#828dab] hover:text-white'
                  }`}
                >
                  Clipper Otomatis
                </button>
              </div>

              {clipper.mode === 'manual' ? (
                <div className="space-y-2 text-[11px] text-[#95a0be] leading-relaxed">
                  <p>
                    Potong video bebas langsung di timeline bawah:
                  </p>
                  <ul className="space-y-1 text-[10.5px] list-disc list-inside text-[#aeb8d6]">
                    <li>Klik posisi playhead lalu tekan <kbd className="px-1 bg-[#1b2033] rounded text-white">S</kbd> untuk split.</li>
                    <li>Klik klip lalu tekan <kbd className="px-1 bg-[#1b2033] rounded text-white">Del</kbd> untuk buang bagian salah.</li>
                    <li>Drag tepi kiri/kanan klip untuk trim presisi.</li>
                  </ul>
                  {video && (
                    <button
                      onClick={onResetFullVideo}
                      className="w-full h-8 rounded-lg bg-[#1a2034] hover:bg-[#232b45] border border-[#2a3350] text-[11px] text-[#d0daf2] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Kembalikan Full Video
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <CompactSlider
                    label="Threshold Hening"
                    value={clipper.thresholdDb}
                    min={-50}
                    max={-18}
                    step={1}
                    display={`${clipper.thresholdDb} dB`}
                    onChange={(v) => onChangeClipper({ thresholdDb: v })}
                  />
                  <CompactSlider
                    label="Min Durasi Jeda"
                    value={clipper.minSilenceSec}
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    display={`${clipper.minSilenceSec.toFixed(2)}s`}
                    onChange={(v) => onChangeClipper({ minSilenceSec: v })}
                  />
                  <CompactSlider
                    label="Padding Nafas"
                    value={clipper.paddingSec}
                    min={0.02}
                    max={0.25}
                    step={0.01}
                    display={`${clipper.paddingSec.toFixed(2)}s`}
                    onChange={(v) => onChangeClipper({ paddingSec: v })}
                  />

                  <button
                    disabled={!video || detectingSilence}
                    onClick={onDetectSilence}
                    className="w-full h-8 rounded-lg bg-[#1e2640] hover:bg-[#273152] disabled:opacity-40 border border-[#364470] text-[11.5px] font-semibold text-[#e6edff] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {detectingSilence ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    Deteksi Jeda Hening
                  </button>

                  {detectedSilences.length > 0 && (
                    <div className="rounded-lg bg-[#0b0e17] border border-emerald-500/30 p-2.5 space-y-2">
                      <div className="text-[11px] text-emerald-300 font-medium">
                        {detectedSilences.length} jeda terdeteksi · hemat <strong>{savedSeconds.toFixed(1)}s</strong> → {proposedClipsCount} klip
                      </div>
                      <button
                        onClick={onApplyAutoClipper}
                        className="w-full h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110d] text-[11.5px] font-semibold cursor-pointer"
                      >
                        Terapkan ke Timeline
                      </button>
                      <p className="text-[9.5px] text-[#7f89a8]">
                        Hasil tetap bisa digeser/trim/edit manual di timeline.
                      </p>
                    </div>
                  )}

                  {video && (
                    <button
                      onClick={onResetFullVideo}
                      className="w-full h-7 rounded-md bg-transparent hover:bg-[#1a2034] border border-[#262d45] text-[10.5px] text-[#95a0be] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Kembalikan Full Video
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Library */}
            {videosLibrary.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10.5px] font-semibold text-[#8b96b5]">Video Tersimpan</span>
                <div className="space-y-1.5">
                  {videosLibrary.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => onSelectVideo(v)}
                      className={`w-full p-2 rounded-lg border text-left flex items-center gap-2.5 transition cursor-pointer ${
                        video?.id === v.id
                          ? 'bg-[#1a223b] border-[#5e7bff]'
                          : 'bg-[#121623] border-[#22283d] hover:border-[#323b59]'
                      }`}
                    >
                      <div className="w-9 h-12 rounded bg-[#0a0c13] overflow-hidden shrink-0 border border-[#242a40]">
                        {v.thumbnails?.[0] && (
                          <img src={v.thumbnails[0]} alt="" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-white truncate">{v.originalName}</div>
                        <div className="text-[9.5px] font-mono text-[#7c87a6]">
                          {v.duration.toFixed(1)}s · {v.width}×{v.height}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VISUAL TAB (Fase 2 + Fase 3 1-Klik Auto-Director UGC!) */}
        {mainTab === 'visual' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {/* 1-Klik Auto-Director UGC banner button */}
            <button
              onClick={onOpenAutoDirector}
              disabled={captions.length === 0}
              title={captions.length === 0 ? 'Buat Auto Caption dulu untuk mengaktifkan Auto-Director' : 'Analisis transkrip & sarankan motion graphic otomatis'}
              className="w-full h-9 rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-500 to-indigo-500 hover:brightness-110 disabled:opacity-40 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 shadow-[0_4px_18px_rgba(168,85,247,0.3)] transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Wand2 className="w-3.5 h-3.5" />
              1-Klik Auto-Director UGC
            </button>

            {/* Target Track toggle + upload overlay image */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-[#0b0e16] rounded-lg p-0.5 border border-[#22283d]">
                <button
                  onClick={() => setTargetOverlayTrack(1)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                    targetOverlayTrack === 1
                      ? 'bg-violet-500/30 text-violet-100 border border-violet-400/50'
                      : 'text-[#848fad] hover:text-white border border-transparent'
                  }`}
                >
                  Overlay 1
                </button>
                <button
                  onClick={() => setTargetOverlayTrack(2)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                    targetOverlayTrack === 2
                      ? 'bg-fuchsia-500/30 text-fuchsia-100 border border-fuchsia-400/50'
                      : 'text-[#848fad] hover:text-white border border-transparent'
                  }`}
                >
                  Overlay 2
                </button>
              </div>
              <input
                ref={overlayImgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadOverlayImage(f);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => overlayImgInputRef.current?.click()}
                className="h-7 px-2.5 rounded-lg bg-[#161c2e] hover:bg-[#1f2842] border border-[#2d3654] text-[10.5px] font-medium text-[#d4ddf3] flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3 text-fuchsia-300" />
                B-Roll / PNG
              </button>
            </div>

            {/* Category filter pills */}
            <div className="flex flex-wrap gap-1.5">
              {OVERLAY_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setOverlayCategory(cat)}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium border transition cursor-pointer ${
                    overlayCategory === cat
                      ? 'bg-fuchsia-500 border-fuchsia-400 text-white'
                      : 'bg-transparent border-[#252c44] text-[#96a1bf] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Motion Graphic Template Grid */}
            <div className="grid grid-cols-2 gap-2">
              {(overlayCategory === 'Semua'
                ? MOTION_GRAPHIC_TEMPLATES
                : MOTION_GRAPHIC_TEMPLATES.filter((t) => t.category === overlayCategory)
              ).map((tpl) => (
                <MotionGraphicThumbCard
                  key={tpl.id}
                  tpl={tpl}
                  onAdd={() => onAddMotionGraphic(tpl, targetOverlayTrack)}
                />
              ))}
            </div>

            {/* Uploaded B-Roll / Sticker Images */}
            {overlayImages.length > 0 && (
              <div className="pt-2 border-t border-[#1e2438] space-y-1.5">
                <span className="text-[10.5px] font-semibold text-[#9aa5c4]">
                  Gambar / Stiker Kamu ({overlayImages.length})
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {overlayImages.map((img) => (
                    <button
                      key={img.id}
                      onClick={() => onAddOverlayImage(img, targetOverlayTrack)}
                      className="rounded-lg border border-[#262d45] bg-[#121623] hover:border-fuchsia-400 p-1.5 text-left space-y-1 cursor-pointer transition"
                    >
                      <div className="h-14 rounded bg-[#0a0c13] overflow-hidden flex items-center justify-center">
                        <img src={img.url} alt="" className="max-h-full max-w-full object-contain" />
                      </div>
                      <div className="text-[10px] text-[#d4ddf3] truncate">{img.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUARA TAB (Auto SFX Teks + Library SFX + BGM Suara 1) */}
        {mainTab === 'suara' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {/* 2-Mode SFX Teks: Auto SFX vs Manual (Pilih per bagian teks!) */}
            <div className="rounded-xl bg-[#101c1a] border border-emerald-500/25 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  SFX Teks
                </span>
                <label className="flex items-center gap-1.5 text-[10.5px] text-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSfx.enabled}
                    onChange={(e) => onChangeAutoSfx({ enabled: e.target.checked })}
                    className="accent-emerald-400"
                  />
                  Aktif
                </label>
              </div>

              {/* Clean 2-Option Segmented Toggle */}
              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#081210] border border-emerald-500/20">
                <button
                  onClick={() => onChangeAutoSfx({ sfxMode: 'auto' })}
                  className={`py-1.5 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                    (autoSfx.sfxMode || 'auto') === 'auto'
                      ? 'bg-emerald-500 text-[#06120e]'
                      : 'text-emerald-200/70 hover:text-white'
                  }`}
                >
                  Auto SFX
                </button>
                <button
                  onClick={() => onChangeAutoSfx({ sfxMode: 'manual' })}
                  className={`py-1.5 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                    autoSfx.sfxMode === 'manual'
                      ? 'bg-emerald-500 text-[#06120e]'
                      : 'text-emerald-200/70 hover:text-white'
                  }`}
                >
                  Manual (Pilih Teks)
                </button>
              </div>

              {(autoSfx.sfxMode || 'auto') === 'auto' ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[9.5px] text-emerald-100/70">Mode</span>
                      <select
                        value={autoSfx.mode}
                        onChange={(e) => onChangeAutoSfx({ mode: e.target.value as AutoSfxSettings['mode'] })}
                        className="w-full h-7 px-2 rounded bg-[#0a1211] border border-emerald-500/25 text-[10.5px] text-white outline-none"
                      >
                        <option value="both">Caption + Highlight</option>
                        <option value="cue">Tiap Caption</option>
                        <option value="highlight">Kata Highlight Saja</option>
                        <option value="off">Mati</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[9.5px] text-emerald-100/70">SFX Caption</span>
                      <select
                        value={autoSfx.cueSfxId}
                        onChange={(e) => onChangeAutoSfx({ cueSfxId: e.target.value })}
                        className="w-full h-7 px-2 rounded bg-[#0a1211] border border-emerald-500/25 text-[10.5px] text-white outline-none"
                      >
                        {sfxAssets.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="space-y-1 block">
                    <span className="text-[9.5px] text-emerald-100/70">SFX Kata Highlight</span>
                    <select
                      value={autoSfx.highlightSfxId}
                      onChange={(e) => onChangeAutoSfx({ highlightSfxId: e.target.value })}
                      className="w-full h-7 px-2 rounded bg-[#0a1211] border border-emerald-500/25 text-[10.5px] text-white outline-none"
                    >
                      {sfxAssets.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </label>

                  <CompactSlider
                    label="Volume Auto SFX"
                    value={autoSfx.volume}
                    min={0.05}
                    max={1}
                    step={0.05}
                    display={`${Math.round(autoSfx.volume * 100)}%`}
                    onChange={(v) => onChangeAutoSfx({ volume: v })}
                  />

                  <button
                    onClick={onRegenerateAutoSfx}
                    disabled={captions.length === 0}
                    className="w-full h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#07110d] text-[11px] font-semibold cursor-pointer"
                  >
                    Regenerasi SFX Teks
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-emerald-100/80">
                    <span>Pilih SFX per bagian teks:</span>
                    {sfxEvents.length > 0 && (
                      <button
                        onClick={onClearAllSfxEvents}
                        className="text-rose-300 hover:underline cursor-pointer"
                      >
                        Kosongkan ({sfxEvents.length})
                      </button>
                    )}
                  </div>

                  <CompactSlider
                    label="Volume Default SFX"
                    value={autoSfx.volume}
                    min={0.05}
                    max={1}
                    step={0.05}
                    display={`${Math.round(autoSfx.volume * 100)}%`}
                    onChange={(v) => onChangeAutoSfx({ volume: v })}
                  />

                  {captions.length === 0 ? (
                    <p className="text-[10px] text-emerald-100/60 py-2 text-center">
                      Belum ada caption. Generate dulu di tab <strong>Teks → Caption</strong>.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                      {captions.map((cue, idx) => {
                        const existing = sfxEvents.find((e) => e.cueId === cue.id && !e.isHighlightAccent);
                        const selectedSfxId = existing?.sfxId || '';
                        return (
                          <div
                            key={cue.id}
                            className={`p-1.5 rounded-lg border flex flex-col gap-1 transition ${
                              selectedSfxId
                                ? 'bg-[#0b1b17] border-emerald-500/40'
                                : 'bg-[#0a1211] border-[#1f2e2b]'
                            }`}
                          >
                            <button
                              onClick={() => onSelectCue(cue.id, cue.start)}
                              className="flex items-center justify-between text-left gap-1.5 cursor-pointer"
                            >
                              <span className="text-[10.5px] font-medium text-white truncate">
                                #{idx + 1} · {cue.text}
                              </span>
                              <span className="font-mono text-[9px] text-emerald-300/75 shrink-0">
                                {formatTimecode(cue.start, false)}
                              </span>
                            </button>
                            <div className="flex items-center gap-1">
                              <select
                                value={selectedSfxId}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onSetCueSfx(cue.id, val || null);
                                  if (val) {
                                    const asset = sfxAssets.find((s) => s.id === val);
                                    if (asset) audioEngine.audition(asset.url, autoSfx.volume);
                                  }
                                }}
                                className="flex-1 h-6 px-1.5 rounded bg-[#070d0c] border border-emerald-500/25 text-[10px] text-emerald-100 outline-none cursor-pointer"
                              >
                                <option value="">— Tanpa SFX —</option>
                                {sfxAssets.map((s) => (
                                  <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                              </select>
                              <button
                                disabled={!selectedSfxId}
                                onClick={() => {
                                  const asset = sfxAssets.find((s) => s.id === selectedSfxId);
                                  if (asset) audioEngine.audition(asset.url, autoSfx.volume);
                                }}
                                title="Putar contoh SFX"
                                className="w-6 h-6 rounded bg-emerald-500/20 hover:bg-emerald-500 disabled:opacity-30 text-emerald-200 hover:text-black flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* SFX Library */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#dbe4f8]">Library SFX ({sfxAssets.length})</span>
                <input
                  ref={sfxInputRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadSfx(f);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => sfxInputRef.current?.click()}
                  className="text-[10px] text-[#8ea4ff] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-2.5 h-2.5" /> Upload SFX
                </button>
              </div>
              <div className="space-y-1">
                {sfxAssets.map((s) => (
                  <div
                    key={s.id}
                    className="px-2.5 py-1.5 rounded-lg bg-[#121623] border border-[#22283d] flex items-center justify-between gap-2"
                  >
                    <button
                      onClick={() => audioEngine.audition(s.url, 0.7)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0 group-hover:bg-emerald-500 group-hover:text-black transition">
                        <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                      </span>
                      <span className="text-[11px] text-[#dce5f8] truncate">{s.label}</span>
                    </button>
                    <button
                      onClick={() => onAddSfxAtPlayhead(s)}
                      title="Tambahkan di posisi playhead"
                      className="px-2 py-0.5 rounded bg-[#1d243a] hover:bg-[#5e7bff] text-[9.5px] font-medium text-[#b9c6e8] hover:text-white transition cursor-pointer"
                    >
                      + Tambah
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* BGM / Suara 1 */}
            <div className="space-y-1.5 pt-2 border-t border-[#1e2438]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#dbe4f8] flex items-center gap-1">
                  <Music className="w-3 h-3 text-amber-400" /> BGM / Suara 1
                </span>
                <input
                  ref={bgmInputRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadBgm(f);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => bgmInputRef.current?.click()}
                  className="text-[10px] text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-2.5 h-2.5" /> Upload BGM
                </button>
              </div>
              {bgmAssets.length === 0 ? (
                <p className="text-[10px] text-[#6d7899]">
                  Belum ada file BGM. Upload .mp3/.wav favoritmu untuk ditambahkan ke track Suara 1.
                </p>
              ) : (
                <div className="space-y-1">
                  {bgmAssets.map((b) => (
                    <div
                      key={b.id}
                      className="px-2.5 py-1.5 rounded-lg bg-[#161522] border border-[#2c2940] flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-[#e5e8f8] truncate">{b.label}</span>
                      <button
                        onClick={() => onAddBgmToTimeline(b)}
                        className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-black text-[9.5px] font-medium cursor-pointer"
                      >
                        + Timeline
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* RENDER TAB */}
        {mainTab === 'render' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            <button
              onClick={onOpenExport}
              disabled={!video}
              className="w-full h-10 rounded-xl bg-[#6b86ff] hover:bg-[#7d95ff] disabled:opacity-40 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Ekspor 9:16 MP4
            </button>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#9aa5c4]">Riwayat Export ({exportsList.length})</span>
              {exportsList.length === 0 ? (
                <p className="text-[11px] text-[#6d7899] py-4 text-center">
                  Belum ada file MP4 yang diekspor.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {exportsList.map((ex) => (
                    <div
                      key={ex.filename}
                      className="p-2.5 rounded-lg bg-[#121623] border border-[#22283d] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-white truncate">{ex.filename}</div>
                        <div className="text-[9.5px] font-mono text-[#7c87a6]">
                          {(ex.size / 1024 / 1024).toFixed(2)} MB
                        </div>
                      </div>
                      <a
                        href={ex.url}
                        download
                        className="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-black text-[10.5px] font-semibold transition"
                      >
                        Unduh
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function MotionGraphicThumbCard({
  tpl,
  onAdd,
}: {
  tpl: MotionGraphicTemplateDef;
  onAdd: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = 270;
    canvas.height = 170;
    ctx.clearRect(0, 0, 270, 170);
    // Draw live miniature preview using the exact same Canvas 2D renderer!
    ctx.save();
    if (tpl.id === 'outro-card') {
      renderOverlaysToCanvas(
        ctx,
        270,
        170,
        [
          {
            id: tpl.id,
            track: 1,
            kind: 'motion-graphic',
            templateId: tpl.id,
            title: tpl.defaultTitle,
            subtitle: tpl.defaultSubtitle,
            badge: tpl.defaultBadge,
            accentColor: tpl.defaultAccent,
            start: 0,
            duration: tpl.defaultDuration,
            xPercent: 50,
            yPercent: 50,
            scale: 1,
            opacity: 1,
          },
        ],
        1,
        { isPreviewThumb: true }
      );
    } else {
      ctx.translate(0, -108);
      renderOverlaysToCanvas(
        ctx,
        270,
        480,
        [
          {
            id: tpl.id,
            track: 1,
            kind: 'motion-graphic',
            templateId: tpl.id,
            title: tpl.defaultTitle,
            subtitle: tpl.defaultSubtitle,
            badge: tpl.defaultBadge,
            items: tpl.defaultItems,
            accentColor: tpl.defaultAccent,
            start: 0,
            duration: tpl.defaultDuration,
            xPercent: 50,
            yPercent: 40,
            scale:
              tpl.id === 'list-poin' || tpl.id === 'white-checklist'
                ? 0.82
                : tpl.id === 'big-stat' || tpl.id === 'big-headline'
                  ? 0.78
                  : tpl.id === 'polaroid-pin' || tpl.id === 'dual-notif'
                    ? 0.86
                    : tpl.id === 'icon-burst'
                      ? 0.92
                      : 1.02,
            opacity: 1,
          },
        ],
        1,
        { isPreviewThumb: true }
      );
    }
    ctx.restore();
  }, [tpl]);

  return (
    <button
      onClick={onAdd}
      className="group rounded-xl bg-[#131726] hover:bg-[#1a1f34] border border-[#252c44] hover:border-fuchsia-400/70 p-1.5 flex flex-col gap-1 text-left transition cursor-pointer overflow-hidden"
    >
      <div className="relative h-[68px] w-full rounded-lg bg-gradient-to-br from-[#0a0c14] to-[#151829] overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} className="w-full h-full object-contain pointer-events-none" />
        <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-fuchsia-500/85 text-[8.5px] font-bold text-white opacity-0 group-hover:opacity-100 transition">
          + Tambah
        </span>
      </div>
      <div className="px-0.5">
        <div className="text-[10.5px] font-semibold text-white truncate">{tpl.name}</div>
        <div className="text-[9px] text-[#7e88a6] truncate">{tpl.description}</div>
      </div>
    </button>
  );
}

function CompactSlider({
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
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="text-[#9aa5c4]">{label}</span>
        <span className="font-mono text-[#dbe4f8] tabular-nums">{display}</span>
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
