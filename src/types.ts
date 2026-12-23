export interface VideoMeta {
  id: string;
  filename: string;
  originalName: string;
  url: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codec: string;
  size: number;
  waveform: number[];
  thumbnails: string[];
  createdAt: string;
}

export interface TimelineClip {
  id: string;
  sourceStart: number;
  sourceEnd: number;
  volume: number;
  muted: boolean;
  speed: number;
  zoom: number; // 1.0 = normal, 1.08 = subtle punch-in
  label?: string;
}

export interface CaptionWord {
  id: string;
  text: string;
  start: number; // timeline seconds
  end: number; // timeline seconds
  isHighlight?: boolean;
}

export interface CaptionCue {
  id: string;
  start: number; // timeline seconds
  end: number; // timeline seconds
  text: string;
  words: CaptionWord[];
}

export type CaptionCategory =
  | 'Semua'
  | 'Apple'
  | 'SaaS'
  | 'Dokumenter'
  | 'Editorial'
  | 'Klasik'
  | 'Neon'
  | 'Bersih'
  | 'Viral'
  | 'Per kata'
  | 'Lucu';

export type CaptionMotion =
  | 'pop'
  | 'slide-up'
  | 'blur-in'
  | 'fade-scale'
  | 'bounce'
  | 'word-drop'
  | 'karaoke'
  | 'none';

export type CaptionLayout = 'stacked-editorial' | 'inline' | 'two-line-hero' | 'single-word';

export interface CaptionTemplateStyle {
  id: string;
  name: string;
  category: Exclude<CaptionCategory, 'Semua'>;
  isCustom?: boolean;
  layout: CaptionLayout;
  motion: CaptionMotion;
  baseFont: string;
  highlightFont: string;
  baseWeight: number;
  highlightWeight: number;
  baseItalic: boolean;
  highlightItalic: boolean;
  baseColor: string;
  highlightColor: string;
  highlightGradientEnd?: string;
  inactiveWordColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  glowColor?: string;
  glowBlur?: number;
  backgroundPill?: {
    color: string;
    highlightPillColor?: string;
    paddingX: number;
    paddingY: number;
    borderRadius: number;
    borderColor?: string;
  };
  fontSize: number; // in 1080x1920 virtual px
  highlightScale: number; // multiplier for highlight word
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  highlightUnderline?: 'brush' | 'solid' | 'none';
  footerNote?: string;
  behindSubject?: boolean; // AI Rotoscoping: place caption behind speaker head/body
  depthFeather?: number; // 0..10 px soft edge feather
  yPercent: number; // 0..100 (default ~68)
  xOffset: number; // -200..200 virtual px
  maxWidthPercent: number; // 40..95
  motionDuration: number; // 0.08..0.45 sec
  sampleLines?: string[]; // for template card preview
}

export interface SfxAsset {
  id: string;
  filename: string;
  label: string;
  category: 'micro' | 'accent' | 'transition' | 'custom';
  duration: number;
  url: string;
  isStarter: boolean;
}

export interface BgmAsset {
  id: string;
  filename: string;
  label: string;
  url: string;
}

export interface CustomFontAsset {
  name: string;
  filename: string;
  url: string;
}

export interface SfxEvent {
  id: string;
  cueId?: string;
  sfxId: string;
  sfxUrl: string;
  label: string;
  start: number; // timeline seconds
  duration: number;
  volume: number;
  muted?: boolean;
  isHighlightAccent?: boolean;
}

export interface AudioClip {
  id: string;
  label: string;
  url: string;
  start: number; // timeline seconds
  sourceStart: number;
  duration: number;
  volume: number;
  muted?: boolean;
  fadeIn?: number;
  fadeOut?: number;
}

export interface HslColorAdjustment {
  hue: number; // -30..30
  sat: number; // -100..100
  lum: number; // -50..50
}

export type HslColorKey =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface ColorGrade {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  curveShadows: number;
  curveMidtones: number;
  curveHighlights: number;
  curveR: number;
  curveG: number;
  curveB: number;
  hsl?: Partial<Record<HslColorKey, HslColorAdjustment>>;
}

export interface AutoSfxSettings {
  enabled: boolean;
  sfxMode: 'auto' | 'manual';
  mode: 'cue' | 'highlight' | 'both' | 'off';
  cueSfxId: string;
  highlightSfxId: string;
  volume: number;
}

export type CameraEasing = 'smooth' | 'snappy' | 'cinema' | 'elastic' | 'linear' | 'hold';

export interface CameraKeyframe {
  id: string;
  time: number; // timeline seconds
  zoom: number; // 1.0..2.2
  panX: number; // -0.3..0.3 (fraction of frame width)
  panY: number; // -0.3..0.3 (fraction of frame height)
  rotation: number; // -8..8 degrees (subtle cinema tilt)
  easing: CameraEasing;
  label?: string;
}

export interface CameraSettings {
  enabled: boolean;
  moveCaptions: boolean; // true = camera zooms video + caption together; false = video only
  defaultEasing: CameraEasing;
  zoomAmount: number; // 1.0..2.2 (used by quick shot buttons)
  keyframes: CameraKeyframe[];
}

export type OverlayCategory =
  | 'Semua'
  | 'Editorial'
  | 'Hook'
  | 'Statistik'
  | 'List'
  | 'Sosial'
  | 'Callout'
  | 'CTA';

export type MotionGraphicTemplateId =
  | 'hook-card'
  | 'stat-counter'
  | 'list-poin'
  | 'notif-social'
  | 'chat-bubble'
  | 'split-compare'
  | 'callout-badge'
  | 'progress-bar'
  | 'lower-third'
  | 'quote-box'
  | 'star-rating'
  | 'cta-pill'
  | 'big-headline'
  | 'big-stat'
  | 'white-checklist'
  | 'dual-notif'
  | 'editorial-lt'
  | 'polaroid-pin'
  | 'icon-burst'
  | 'outro-card';

export interface OverlayItem {
  id: string;
  track: 1 | 2; // Overlay 1 or Overlay 2
  kind: 'motion-graphic' | 'image';
  templateId?: MotionGraphicTemplateId;
  imageUrl?: string;
  imageUrls?: string[]; // for multi-frame polaroid-pin
  title: string;
  subtitle?: string;
  badge?: string;
  items?: string[]; // for list-poin / split-compare / white-checklist / dual-notif
  accentColor: string;
  start: number; // timeline seconds
  duration: number; // seconds
  xPercent: number; // 0..100 (50 = center)
  yPercent: number; // 0..100 (default ~28 upper-third talking head!)
  scale: number; // 0.5..1.6
  opacity: number; // 0.2..1
  behindSubject?: boolean; // AI Rotoscoping: place overlay behind speaker head/body
}

export interface OverlayImageAsset {
  id: string;
  filename: string;
  label: string;
  url: string;
}

export interface SilenceRange {
  start: number;
  end: number;
  duration: number;
}

export interface ClipperSettings {
  mode: 'manual' | 'auto';
  thresholdDb: number;
  minSilenceSec: number;
  paddingSec: number;
}

export interface BrandKit {
  id: string;
  name: string;
  clientTag: string;
  accentColor: string;
  isBuiltin?: boolean;
  captionStyle: CaptionTemplateStyle;
  colorGrade: ColorGrade;
  autoSfx: AutoSfxSettings;
  cameraDefaultEasing: CameraEasing;
  cameraMoveCaptions: boolean;
  lowerThirdName?: string;
  lowerThirdRole?: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  updatedAt: string;
  videoId: string | null;
  clipsCount?: number;
  captionsCount?: number;
  overlaysCount?: number;
}

export interface RupaKataProject {
  id: string;
  title: string;
  updatedAt: string;
  video: VideoMeta | null;
  clips: TimelineClip[];
  captions: CaptionCue[];
  overlays: OverlayItem[];
  activeTemplateId: string;
  captionStyle: CaptionTemplateStyle;
  sfxEvents: SfxEvent[];
  audioClips: AudioClip[];
  autoSfx: AutoSfxSettings;
  colorGrade: ColorGrade;
  camera: CameraSettings;
  clipper: ClipperSettings;
}

export const DEFAULT_COLOR_GRADE: ColorGrade = {
  brightness: 0,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  curveShadows: 0,
  curveMidtones: 0,
  curveHighlights: 0,
  curveR: 0,
  curveG: 0,
  curveB: 0,
};

export const DEFAULT_AUTO_SFX: AutoSfxSettings = {
  enabled: true,
  sfxMode: 'auto',
  mode: 'both',
  cueSfxId: 'pop-soft',
  highlightSfxId: 'chime-highlight',
  volume: 0.48,
};

export const DEFAULT_CAMERA: CameraSettings = {
  enabled: true,
  moveCaptions: true,
  defaultEasing: 'snappy',
  zoomAmount: 1.45,
  keyframes: [],
};

export const DEFAULT_CLIPPER: ClipperSettings = {
  mode: 'manual',
  thresholdDb: -32,
  minSilenceSec: 0.45,
  paddingSec: 0.08,
};
