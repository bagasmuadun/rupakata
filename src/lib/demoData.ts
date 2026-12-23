import { BUILTIN_TEMPLATES } from '../data/captionTemplates.ts';
import {
  DEFAULT_AUTO_SFX,
  DEFAULT_CLIPPER,
  DEFAULT_COLOR_GRADE,
  type RupaKataProject,
  type SfxAsset,
  type VideoMeta,
} from '../types.ts';

export const IS_STATIC_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';

export const GITHUB_URL =
  import.meta.env.VITE_GITHUB_URL || 'https://github.com/bagasmuadun/rupakata';

export const DEMO_SFX_ASSETS: SfxAsset[] = [
  { id: 'pop-soft', filename: 'pop-soft.wav', label: 'Pop Soft', category: 'micro', duration: 0.14, url: '/sfx/pop-soft.wav', isStarter: true },
  { id: 'click-crisp', filename: 'click-crisp.wav', label: 'Click Crisp', category: 'micro', duration: 0.07, url: '/sfx/click-crisp.wav', isStarter: true },
  { id: 'tick-minimal', filename: 'tick-minimal.wav', label: 'Tick Minimal', category: 'micro', duration: 0.055, url: '/sfx/tick-minimal.wav', isStarter: true },
  { id: 'type-key', filename: 'type-key.wav', label: 'Type Key', category: 'micro', duration: 0.06, url: '/sfx/type-key.wav', isStarter: true },
  { id: 'chime-highlight', filename: 'chime-highlight.wav', label: 'Chime Highlight', category: 'accent', duration: 0.42, url: '/sfx/chime-highlight.wav', isStarter: true },
  { id: 'whoosh-soft', filename: 'whoosh-soft.wav', label: 'Whoosh Soft', category: 'transition', duration: 0.32, url: '/sfx/whoosh-soft.wav', isStarter: true },
  { id: 'hit-sub', filename: 'hit-sub.wav', label: 'Sub Hit', category: 'accent', duration: 0.48, url: '/sfx/hit-sub.wav', isStarter: true },
  { id: 'riser-short', filename: 'riser-short.wav', label: 'Riser Short', category: 'transition', duration: 0.65, url: '/sfx/riser-short.wav', isStarter: true },
];

// Deterministic realistic waveform peaks matching the 10s demo video (with quiet dip at 2.4–3.2s)
function buildDemoWaveform(): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < 240; i++) {
    const t = (i / 240) * 10;
    if (t >= 2.4 && t <= 3.2) {
      peaks.push(0.08 + Math.abs(Math.sin(i * 1.7)) * 0.06);
    } else {
      const env = 0.38 + 0.45 * Math.abs(Math.sin(t * 2.7)) * Math.abs(Math.cos(t * 1.3));
      peaks.push(Math.min(1, Math.round(env * 100) / 100));
    }
  }
  return peaks;
}

export const DEMO_VIDEO_META: VideoMeta = {
  id: 'demo_talking_head',
  filename: 'rupakata-demo.mp4',
  originalName: 'demo-talking-head.mp4',
  url: '/demo/rupakata-demo.mp4',
  duration: 10,
  width: 540,
  height: 960,
  fps: 24,
  hasAudio: true,
  codec: 'h264',
  size: 156000,
  waveform: buildDemoWaveform(),
  thumbnails: [],
  createdAt: '2026-12-24T00:00:00.000Z',
};

export function createDemoProject(): RupaKataProject {
  const panggung = BUILTIN_TEMPLATES[0];
  return {
    id: 'demo_project',
    title: 'Demo — RupaKata Talking Head',
    updatedAt: new Date().toISOString(),
    video: DEMO_VIDEO_META,
    clips: [
      {
        id: 'demo_c1',
        sourceStart: 0,
        sourceEnd: 10,
        volume: 0.35,
        muted: false,
        speed: 1,
        zoom: 1,
      },
    ],
    captions: [
      {
        id: 'dc1',
        start: 0.15,
        end: 2.2,
        text: 'Stop bayar mahal',
        words: [
          { id: 'dw1', text: 'Stop', start: 0.15, end: 0.7, isHighlight: false },
          { id: 'dw2', text: 'bayar', start: 0.7, end: 1.3, isHighlight: false },
          { id: 'dw3', text: 'mahal', start: 1.3, end: 2.2, isHighlight: true },
        ],
      },
      {
        id: 'dc2',
        start: 2.4,
        end: 3.15,
        text: 'eee emm',
        words: [
          { id: 'dw4', text: 'eee', start: 2.4, end: 2.75, isHighlight: false },
          { id: 'dw5', text: 'emm', start: 2.75, end: 3.15, isHighlight: false },
        ],
      },
      {
        id: 'dc3',
        start: 3.25,
        end: 5.4,
        text: 'naik 340% lebih cepat',
        words: [
          { id: 'dw6', text: 'naik', start: 3.25, end: 3.7, isHighlight: false },
          { id: 'dw7', text: '340%', start: 3.7, end: 4.35, isHighlight: true },
          { id: 'dw8', text: 'lebih', start: 4.35, end: 4.85, isHighlight: false },
          { id: 'dw9', text: 'cepat', start: 4.85, end: 5.4, isHighlight: false },
        ],
      },
      {
        id: 'dc4',
        start: 5.5,
        end: 7.4,
        text: 'pertama potong jeda',
        words: [
          { id: 'dw10', text: 'pertama', start: 5.5, end: 6.1, isHighlight: true },
          { id: 'dw11', text: 'potong', start: 6.1, end: 6.75, isHighlight: false },
          { id: 'dw12', text: 'jeda', start: 6.75, end: 7.4, isHighlight: false },
        ],
      },
      {
        id: 'dc5',
        start: 7.45,
        end: 9.7,
        text: 'kedua save & follow!',
        words: [
          { id: 'dw13', text: 'kedua', start: 7.45, end: 8.0, isHighlight: false },
          { id: 'dw14', text: 'save &', start: 8.0, end: 8.8, isHighlight: false },
          { id: 'dw15', text: 'follow!', start: 8.8, end: 9.7, isHighlight: true },
        ],
      },
    ],
    overlays: [
      {
        id: 'dov1',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'hook-card',
        badge: 'OPEN SOURCE · RP 0',
        title: 'Edit Talking Head Lebih Cepat',
        subtitle: 'Klik Play atau coba 12 template caption',
        accentColor: '#F5C451',
        start: 0.2,
        duration: 2.6,
        xPercent: 50,
        yPercent: 24,
        scale: 0.94,
        opacity: 1,
      },
      {
        id: 'dov2',
        track: 2,
        kind: 'motion-graphic',
        templateId: 'stat-counter',
        badge: 'RETENSI NAIK',
        title: '+340%',
        subtitle: 'Auto-SFX & motion graphic UGC',
        accentColor: '#34D399',
        start: 3.3,
        duration: 2.7,
        xPercent: 50,
        yPercent: 23,
        scale: 0.94,
        opacity: 1,
      },
    ],
    activeTemplateId: panggung.id,
    captionStyle: { ...panggung },
    sfxEvents: [
      { id: 'ds1', cueId: 'dc1', sfxId: 'pop-soft', sfxUrl: '/sfx/pop-soft.wav', label: 'Pop Soft', start: 0.15, duration: 0.14, volume: 0.45 },
      { id: 'ds2', cueId: 'dc1', sfxId: 'chime-highlight', sfxUrl: '/sfx/chime-highlight.wav', label: 'Chime Highlight', start: 1.3, duration: 0.42, volume: 0.42, isHighlightAccent: true },
      { id: 'ds3', cueId: 'dc3', sfxId: 'whoosh-soft', sfxUrl: '/sfx/whoosh-soft.wav', label: 'Whoosh Soft', start: 3.25, duration: 0.32, volume: 0.46 },
      { id: 'ds4', cueId: 'dc3', sfxId: 'hit-sub', sfxUrl: '/sfx/hit-sub.wav', label: 'Sub Hit', start: 3.7, duration: 0.48, volume: 0.4, isHighlightAccent: true },
      { id: 'ds5', cueId: 'dc4', sfxId: 'click-crisp', sfxUrl: '/sfx/click-crisp.wav', label: 'Click Crisp', start: 5.5, duration: 0.07, volume: 0.45 },
      { id: 'ds6', cueId: 'dc5', sfxId: 'chime-highlight', sfxUrl: '/sfx/chime-highlight.wav', label: 'Chime Highlight', start: 8.8, duration: 0.42, volume: 0.45, isHighlightAccent: true },
    ],
    audioClips: [],
    autoSfx: { ...DEFAULT_AUTO_SFX },
    colorGrade: { ...DEFAULT_COLOR_GRADE },
    camera: {
      enabled: true,
      moveCaptions: true,
      defaultEasing: 'snappy',
      zoomAmount: 1.4,
      keyframes: [
        { id: 'dkf1', time: 0, zoom: 1, panX: 0, panY: 0, rotation: 0, easing: 'smooth', label: 'Wide' },
        { id: 'dkf2', time: 3.6, zoom: 1.18, panX: 0, panY: 0.04, rotation: -1.5, easing: 'snappy', label: 'Punch 118%' },
        { id: 'dkf3', time: 6.2, zoom: 1, panX: 0, panY: 0, rotation: 0, easing: 'cinema', label: 'Kembali Wide' },
      ],
    },
    clipper: { ...DEFAULT_CLIPPER },
  };
}
