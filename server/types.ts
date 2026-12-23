export interface VideoMeta {
  id: string;
  filename: string;
  originalName: string;
  path: string;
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

export interface SilenceRange {
  start: number;
  end: number;
  duration: number;
}

export interface ProposedClip {
  sourceStart: number;
  sourceEnd: number;
}

export interface WordToken {
  id: string;
  text: string;
  start: number; // source seconds (mapped when applied)
  end: number;
  confidence?: number;
  isHighlight?: boolean;
}

export interface WhisperCue {
  id: string;
  start: number;
  end: number;
  text: string;
  words: WordToken[];
}

export interface ExportClipInput {
  id: string;
  sourceStart: number;
  sourceEnd: number;
  volume: number;
  muted: boolean;
  speed: number;
  zoom?: number;
}

export interface ExportSfxInput {
  id: string;
  sfxUrl: string;
  sfxFile?: string;
  start: number; // timeline seconds
  volume: number;
  muted?: boolean;
}

export interface ExportAudioInput {
  id: string;
  url: string;
  start: number; // timeline seconds
  sourceStart: number;
  duration: number;
  volume: number;
  muted?: boolean;
  fadeIn?: number;
  fadeOut?: number;
}

export interface ColorGrade {
  brightness: number; // -1..1 (default 0)
  contrast: number; // 0.5..1.8 (default 1)
  saturation: number; // 0..2 (default 1)
  warmth: number; // -1..1 (default 0)
  curveShadows: number; // -0.5..0.5 (default 0)
  curveMidtones: number; // -0.5..0.5 (default 0)
  curveHighlights: number; // -0.5..0.5 (default 0)
  curveR: number; // -0.5..0.5
  curveG: number; // -0.5..0.5
  curveB: number; // -0.5..0.5
  hsl?: Record<string, { hue?: number; sat?: number; lum?: number }>;
}

export interface ExportCameraKeyframe {
  time: number; // timeline seconds
  zoom: number; // 1.0..2.2
  panX: number; // -0.3..0.3
  panY: number; // -0.3..0.3
  rotation?: number; // -8..8 degrees
  easing?: 'smooth' | 'snappy' | 'cinema' | 'elastic' | 'linear' | 'hold';
}

export interface ExportRequestPayload {
  jobId: string;
  videoId: string;
  projectTitle: string;
  width: number;
  height: number;
  fps: number;
  quality: 'draft' | 'standard' | 'high';
  clips: ExportClipInput[];
  sfxEvents: ExportSfxInput[];
  audioClips: ExportAudioInput[];
  colorGrade: ColorGrade;
  cameraEnabled?: boolean;
  cameraKeyframes?: ExportCameraKeyframe[];
  captionFrames?: Array<{
    filename: string;
    duration: number;
  }>;
  captionMode?: 'frames' | 'none';
}
