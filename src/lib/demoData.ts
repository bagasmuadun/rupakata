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

// Dense realistic speech waveform peaks spanning 32 seconds with crisp cut dips
function buildDemoWaveform(): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < 640; i++) {
    const t = (i / 640) * 32;
    const isPause =
      (t > 3.6 && t < 3.9) ||
      (t > 7.4 && t < 7.7) ||
      (t > 12.0 && t < 12.3) ||
      (t > 16.5 && t < 16.8) ||
      (t > 21.1 && t < 21.4) ||
      (t > 25.8 && t < 26.1);
    if (isPause) {
      peaks.push(0.06 + Math.abs(Math.sin(i * 2.1)) * 0.06);
    } else {
      const syll = Math.abs(Math.sin(t * 7.4 + Math.cos(t * 2.1))) * 0.62;
      const env = 0.28 + syll + Math.abs(Math.sin(t * 17.3)) * 0.14;
      peaks.push(Math.min(1, Math.round(env * 100) / 100));
    }
  }
  return peaks;
}

export const DEMO_VIDEO_META: VideoMeta = {
  id: 'demo_talking_head',
  filename: 'rupakata-demo.mp4',
  originalName: 'Konten Talking Head 2026',
  url: '/demo/rupakata-demo.mp4',
  duration: 32,
  width: 540,
  height: 960,
  fps: 24,
  hasAudio: true,
  codec: 'h264',
  size: 435000,
  waveform: buildDemoWaveform(),
  thumbnails: [
    '/demo/thumbs/thumb_01.jpg',
    '/demo/thumbs/thumb_02.jpg',
    '/demo/thumbs/thumb_03.jpg',
    '/demo/thumbs/thumb_04.jpg',
    '/demo/thumbs/thumb_01.jpg',
    '/demo/thumbs/thumb_02.jpg',
    '/demo/thumbs/thumb_03.jpg',
    '/demo/thumbs/thumb_04.jpg',
  ],
  createdAt: '2026-12-24T00:00:00.000Z',
};

export function createDemoProject(): RupaKataProject {
  const edBrush = BUILTIN_TEMPLATES.find((t) => t.id === 'editorial-brush') || BUILTIN_TEMPLATES[0];

  return {
    id: 'demo_project',
    title: 'Aturan Edit Konten Berubah Total',
    updatedAt: new Date().toISOString(),
    video: DEMO_VIDEO_META,
    // 8 crisp Clipper jump-cut clips with real filmstrip thumbs & varied subtle punch zooms!
    clips: [
      { id: 'dc_1', sourceStart: 0.0, sourceEnd: 3.6, volume: 0.28, muted: false, speed: 1, zoom: 1.0 },
      { id: 'dc_2', sourceStart: 3.9, sourceEnd: 7.4, volume: 0.28, muted: false, speed: 1, zoom: 1.06 },
      { id: 'dc_3', sourceStart: 7.7, sourceEnd: 12.0, volume: 0.28, muted: false, speed: 1, zoom: 1.0 },
      { id: 'dc_4', sourceStart: 12.3, sourceEnd: 16.5, volume: 0.28, muted: false, speed: 1, zoom: 1.08 },
      { id: 'dc_5', sourceStart: 16.8, sourceEnd: 21.1, volume: 0.28, muted: false, speed: 1, zoom: 1.0 },
      { id: 'dc_6', sourceStart: 21.4, sourceEnd: 25.8, volume: 0.28, muted: false, speed: 1, zoom: 1.05 },
      { id: 'dc_7', sourceStart: 26.1, sourceEnd: 29.4, volume: 0.28, muted: false, speed: 1, zoom: 1.1 },
      { id: 'dc_8', sourceStart: 29.4, sourceEnd: 32.0, volume: 0.28, muted: false, speed: 1, zoom: 1.0 },
    ],
    // 16 dense ID-EN talking-head caption cues spanning 0:00 -> 0:30.2 (including 1 filler "eee emm"!)
    captions: [
      {
        id: 'cap01',
        start: 0.0,
        end: 1.85,
        text: 'Stop bayar mahal',
        words: [
          { id: 'w01', text: 'Stop', start: 0.0, end: 0.55 },
          { id: 'w02', text: 'bayar', start: 0.55, end: 1.1 },
          { id: 'w03', text: 'mahal', start: 1.1, end: 1.85, isHighlight: true },
        ],
      },
      {
        id: 'cap02',
        start: 1.9,
        end: 3.5,
        text: 'tiap bulan cuma buat',
        words: [
          { id: 'w04', text: 'tiap', start: 1.9, end: 2.3 },
          { id: 'w05', text: 'bulan', start: 2.3, end: 2.8, isHighlight: true },
          { id: 'w06', text: 'cuma buat', start: 2.8, end: 3.5 },
        ],
      },
      {
        id: 'cap03',
        start: 3.65,
        end: 4.35,
        text: 'eee emm',
        words: [
          { id: 'w07', text: 'eee', start: 3.65, end: 4.0 },
          { id: 'w08', text: 'emm', start: 4.0, end: 4.35 },
        ],
      },
      {
        id: 'cap04',
        start: 4.4,
        end: 6.1,
        text: 'bikin auto caption',
        words: [
          { id: 'w09', text: 'bikin', start: 4.4, end: 4.9 },
          { id: 'w10', text: 'auto', start: 4.9, end: 5.4 },
          { id: 'w11', text: 'caption', start: 5.4, end: 6.1, isHighlight: true },
        ],
      },
      {
        id: 'cap05',
        start: 6.15,
        end: 7.3,
        text: 'dan SFX rapi',
        words: [
          { id: 'w12', text: 'dan', start: 6.15, end: 6.45 },
          { id: 'w13', text: 'SFX', start: 6.45, end: 6.9, isHighlight: true },
          { id: 'w14', text: 'rapi', start: 6.9, end: 7.3 },
        ],
      },
      {
        id: 'cap06',
        start: 7.4,
        end: 9.2,
        text: 'gue bikin RupaKata',
        words: [
          { id: 'w15', text: 'gue', start: 7.4, end: 7.8 },
          { id: 'w16', text: 'bikin', start: 7.8, end: 8.3 },
          { id: 'w17', text: 'RupaKata', start: 8.3, end: 9.2, isHighlight: true },
        ],
      },
      {
        id: 'cap07',
        start: 9.25,
        end: 11.4,
        text: 'langsung jalan lokal',
        words: [
          { id: 'w18', text: 'langsung', start: 9.25, end: 9.9 },
          { id: 'w19', text: 'jalan', start: 9.9, end: 10.6 },
          { id: 'w20', text: 'lokal', start: 10.6, end: 11.4, isHighlight: true },
        ],
      },
      {
        id: 'cap08',
        start: 11.5,
        end: 13.4,
        text: 'hemat 340% waktu',
        words: [
          { id: 'w21', text: 'hemat', start: 11.5, end: 12.0 },
          { id: 'w22', text: '340%', start: 12.0, end: 12.75, isHighlight: true },
          { id: 'w23', text: 'waktu', start: 12.75, end: 13.4 },
        ],
      },
      {
        id: 'cap09',
        start: 13.5,
        end: 15.6,
        text: 'pertama potong jeda',
        words: [
          { id: 'w24', text: 'pertama', start: 13.5, end: 14.2, isHighlight: true },
          { id: 'w25', text: 'potong', start: 14.2, end: 14.9 },
          { id: 'w26', text: 'jeda', start: 14.9, end: 15.6 },
        ],
      },
      {
        id: 'cap10',
        start: 15.7,
        end: 17.8,
        text: 'kedua auto caption',
        words: [
          { id: 'w27', text: 'kedua', start: 15.7, end: 16.3, isHighlight: true },
          { id: 'w28', text: 'auto', start: 16.3, end: 17.0 },
          { id: 'w29', text: 'caption', start: 17.0, end: 17.8 },
        ],
      },
      {
        id: 'cap11',
        start: 17.9,
        end: 19.9,
        text: 'ketiga pasang motion',
        words: [
          { id: 'w30', text: 'ketiga', start: 17.9, end: 18.5, isHighlight: true },
          { id: 'w31', text: 'pasang', start: 18.5, end: 19.1 },
          { id: 'w32', text: 'motion', start: 19.1, end: 19.9 },
        ],
      },
      {
        id: 'cap12',
        start: 20.0,
        end: 21.8,
        text: 'dibanding edit manual',
        words: [
          { id: 'w33', text: 'dibanding', start: 20.0, end: 20.6 },
          { id: 'w34', text: 'edit', start: 20.6, end: 21.1 },
          { id: 'w35', text: 'manual', start: 21.1, end: 21.8, isHighlight: true },
        ],
      },
      {
        id: 'cap13',
        start: 21.9,
        end: 23.9,
        text: 'hasilnya jauh clean',
        words: [
          { id: 'w36', text: 'hasilnya', start: 21.9, end: 22.5 },
          { id: 'w37', text: 'jauh', start: 22.5, end: 23.1 },
          { id: 'w38', text: 'clean', start: 23.1, end: 23.9, isHighlight: true },
        ],
      },
      {
        id: 'cap14',
        start: 24.0,
        end: 26.2,
        text: 'dan 100% gratis',
        words: [
          { id: 'w39', text: 'dan', start: 24.0, end: 24.5 },
          { id: 'w40', text: '100%', start: 24.5, end: 25.4, isHighlight: true },
          { id: 'w41', text: 'gratis', start: 25.4, end: 26.2 },
        ],
      },
      {
        id: 'cap15',
        start: 26.3,
        end: 28.2,
        text: 'open source buat lo',
        words: [
          { id: 'w42', text: 'open source', start: 26.3, end: 27.2, isHighlight: true },
          { id: 'w43', text: 'buat lo', start: 27.2, end: 28.2 },
        ],
      },
      {
        id: 'cap16',
        start: 28.3,
        end: 30.2,
        text: 'yuk save & follow!',
        words: [
          { id: 'w44', text: 'yuk', start: 28.3, end: 28.8 },
          { id: 'w45', text: 'save &', start: 28.8, end: 29.4 },
          { id: 'w46', text: 'follow!', start: 29.4, end: 30.2, isHighlight: true },
        ],
      },
    ],
    // 10 dense Editorial Story overlays spread cleanly across Overlay 1 & Overlay 2!
    overlays: [
      {
        id: 'dov_hl1',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'big-headline',
        badge: 'STOP EDIT',
        title: 'MANUAL!',
        accentColor: '#FDE047',
        start: 0.0,
        duration: 2.9,
        xPercent: 50,
        yPercent: 16,
        scale: 0.9,
        opacity: 1,
      },
      {
        id: 'dov_hook',
        track: 2,
        kind: 'motion-graphic',
        templateId: 'hook-card',
        badge: 'OPEN SOURCE · RP 0',
        title: 'RupaKata Studio Editor',
        subtitle: 'Auto caption, clipper & SFX lokal',
        accentColor: '#F5C451',
        start: 3.3,
        duration: 3.4,
        xPercent: 50,
        yPercent: 17,
        scale: 0.9,
        opacity: 1,
      },
      {
        id: 'dov_lt',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'editorial-lt',
        title: 'Bagas Muadun',
        subtitle: 'Creator · bagasstudio.lab',
        accentColor: '#FACC15',
        start: 7.3,
        duration: 3.3,
        xPercent: 50,
        yPercent: 86,
        scale: 0.94,
        opacity: 1,
      },
      {
        id: 'dov_stat',
        track: 2,
        kind: 'motion-graphic',
        templateId: 'big-stat',
        badge: 'HEMAT WAKTU',
        title: '340%',
        accentColor: '#FDE047',
        start: 11.2,
        duration: 2.5,
        xPercent: 50,
        yPercent: 17,
        scale: 0.88,
        opacity: 1,
      },
      {
        id: 'dov_list',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'white-checklist',
        badge: 'WORKFLOW CEPAT',
        title: 'Workflow Cepat',
        items: ['Potong jeda otomatis', 'Auto caption ID–EN', 'Pasang motion & SFX'],
        accentColor: '#F59E0B',
        start: 13.7,
        duration: 4.5,
        xPercent: 50,
        yPercent: 18,
        scale: 0.84,
        opacity: 1,
      },
      {
        id: 'dov_cmp',
        track: 2,
        kind: 'motion-graphic',
        templateId: 'split-compare',
        badge: 'PERBANDINGAN',
        title: 'Lama vs RupaKata',
        items: ['2 Jam Manual', '5 Menit Beres'],
        accentColor: '#34D399',
        start: 19.3,
        duration: 3.3,
        xPercent: 50,
        yPercent: 17,
        scale: 0.9,
        opacity: 1,
      },
      {
        id: 'dov_notif',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'dual-notif',
        badge: 'bagasstudio.lab',
        title: 'Repo sudah live!',
        subtitle: 'Gratis 100% di GitHub.',
        accentColor: '#FACC15',
        start: 23.4,
        duration: 3.0,
        xPercent: 50,
        yPercent: 18,
        scale: 0.84,
        opacity: 1,
      },
      {
        id: 'dov_icon',
        track: 2,
        kind: 'motion-graphic',
        templateId: 'icon-burst',
        badge: '🚀',
        title: 'FREE',
        accentColor: '#FDE047',
        start: 26.6,
        duration: 1.7,
        xPercent: 50,
        yPercent: 18,
        scale: 0.86,
        opacity: 1,
      },
      {
        id: 'dov_cta',
        track: 1,
        kind: 'motion-graphic',
        templateId: 'cta-pill',
        title: 'Save & Follow · RupaKata',
        subtitle: 'bagasstudio.lab',
        accentColor: '#FACC15',
        start: 28.4,
        duration: 1.8,
        xPercent: 50,
        yPercent: 86,
        scale: 0.88,
        opacity: 1,
      },
    ],
    activeTemplateId: edBrush.id,
    captionStyle: { ...edBrush, yPercent: 73, fontSize: 52, highlightScale: 1.44 },
    // 20 dense emerald micro-SFX blocks synced beneath captions & animations!
    sfxEvents: [
      { id: 'ds01', cueId: 'cap01', sfxId: 'hit-sub', sfxUrl: '/sfx/hit-sub.wav', label: 'Sub Hit', start: 0.0, duration: 0.48, volume: 0.42, isHighlightAccent: true },
      { id: 'ds02', cueId: 'cap01', sfxId: 'chime-highlight', sfxUrl: '/sfx/chime-highlight.wav', label: 'Chime', start: 1.1, duration: 0.42, volume: 0.36, isHighlightAccent: true },
      { id: 'ds03', cueId: 'cap02', sfxId: 'pop-soft', sfxUrl: '/sfx/pop-soft.wav', label: 'Pop Soft', start: 1.9, duration: 0.14, volume: 0.45 },
      { id: 'ds04', cueId: 'cap04', sfxId: 'whoosh-soft', sfxUrl: '/sfx/whoosh-soft.wav', label: 'Whoosh', start: 3.3, duration: 0.32, volume: 0.42 },
      { id: 'ds05', cueId: 'cap04', sfxId: 'tick-minimal', sfxUrl: '/sfx/tick-minimal.wav', label: 'Tick', start: 4.4, duration: 0.055, volume: 0.42 },
      { id: 'ds06', cueId: 'cap05', sfxId: 'click-crisp', sfxUrl: '/sfx/click-crisp.wav', label: 'Click', start: 6.15, duration: 0.07, volume: 0.44 },
      { id: 'ds07', cueId: 'cap06', sfxId: 'chime-highlight', sfxUrl: '/sfx/chime-highlight.wav', label: 'Chime', start: 7.35, duration: 0.42, volume: 0.38, isHighlightAccent: true },
      { id: 'ds08', cueId: 'cap07', sfxId: 'pop-soft', sfxUrl: '/sfx/pop-soft.wav', label: 'Pop Soft', start: 9.25, duration: 0.14, volume: 0.44 },
      { id: 'ds09', cueId: 'cap08', sfxId: 'hit-sub', sfxUrl: '/sfx/hit-sub.wav', label: 'Sub Hit', start: 11.2, duration: 0.48, volume: 0.42, isHighlightAccent: true },
      { id: 'ds10', cueId: 'cap08', sfxId: 'type-key', sfxUrl: '/sfx/type-key.wav', label: 'Type', start: 12.1, duration: 0.06, volume: 0.4 },
      { id: 'ds11', cueId: 'cap09', sfxId: 'tick-minimal', sfxUrl: '/sfx/tick-minimal.wav', label: 'Tick', start: 13.7, duration: 0.055, volume: 0.42 },
      { id: 'ds12', cueId: 'cap10', sfxId: 'tick-minimal', sfxUrl: '/sfx/tick-minimal.wav', label: 'Tick', start: 15.1, duration: 0.055, volume: 0.42 },
      { id: 'ds13', cueId: 'cap11', sfxId: 'tick-minimal', sfxUrl: '/sfx/tick-minimal.wav', label: 'Tick', start: 16.5, duration: 0.055, volume: 0.42 },
      { id: 'ds14', cueId: 'cap11', sfxId: 'pop-soft', sfxUrl: '/sfx/pop-soft.wav', label: 'Pop Soft', start: 17.9, duration: 0.14, volume: 0.44 },
      { id: 'ds15', cueId: 'cap12', sfxId: 'whoosh-soft', sfxUrl: '/sfx/whoosh-soft.wav', label: 'Whoosh', start: 19.3, duration: 0.32, volume: 0.4 },
      { id: 'ds16', cueId: 'cap13', sfxId: 'click-crisp', sfxUrl: '/sfx/click-crisp.wav', label: 'Click', start: 21.9, duration: 0.07, volume: 0.44 },
      { id: 'ds17', cueId: 'cap14', sfxId: 'chime-highlight', sfxUrl: '/sfx/chime-highlight.wav', label: 'Chime', start: 23.4, duration: 0.42, volume: 0.38, isHighlightAccent: true },
      { id: 'ds18', cueId: 'cap15', sfxId: 'pop-soft', sfxUrl: '/sfx/pop-soft.wav', label: 'Pop Soft', start: 26.6, duration: 0.14, volume: 0.46 },
      { id: 'ds19', cueId: 'cap16', sfxId: 'riser-short', sfxUrl: '/sfx/riser-short.wav', label: 'Riser', start: 27.6, duration: 0.65, volume: 0.32 },
      { id: 'ds20', cueId: 'cap16', sfxId: 'hit-sub', sfxUrl: '/sfx/hit-sub.wav', label: 'Sub Hit', start: 28.4, duration: 0.48, volume: 0.42, isHighlightAccent: true },
    ],
    // 3 BGM / Ambient blocks on Suara 1 so ALL 7 tracks look packed & alive!
    audioClips: [
      { id: 'da1', label: 'Glass Suspense (BGM)', url: '/sfx/riser-short.wav', start: 0.0, sourceStart: 0, duration: 6.8, volume: 0.18, muted: true },
      { id: 'da2', label: 'Studio Pulse Beat', url: '/sfx/whoosh-soft.wav', start: 7.4, sourceStart: 0, duration: 10.6, volume: 0.16, muted: true },
      { id: 'da3', label: 'Outro Warm Bed', url: '/sfx/chime-highlight.wav', start: 19.6, sourceStart: 0, duration: 10.6, volume: 0.15, muted: true },
    ],
    autoSfx: { ...DEFAULT_AUTO_SFX, sfxMode: 'auto' },
    colorGrade: {
      ...DEFAULT_COLOR_GRADE,
      brightness: 0.02,
      contrast: 1.09,
      saturation: 1.07,
      warmth: 0.12,
      curveShadows: -0.04,
      curveMidtones: 0.03,
      curveHighlights: 0.05,
      hsl: {
        orange: { hue: -2, sat: 12, lum: 4 },
        yellow: { hue: 0, sat: 10, lum: 2 },
      },
    },
    // 12 cinematic manual camera keyframes across the entire timeline!
    camera: {
      enabled: true,
      moveCaptions: false,
      defaultEasing: 'snappy',
      zoomAmount: 1.25,
      keyframes: [
        { id: 'dkf01', time: 0.0, zoom: 1.0, panX: 0, panY: 0, rotation: 0, easing: 'smooth', label: 'Wide Opening' },
        { id: 'dkf02', time: 1.1, zoom: 1.14, panX: 0, panY: -0.02, rotation: -1.1, easing: 'snappy', label: 'Hook Punch' },
        { id: 'dkf03', time: 3.3, zoom: 1.0, panX: 0, panY: 0, rotation: 0, easing: 'cinema', label: 'Reset' },
        { id: 'dkf04', time: 5.5, zoom: 1.12, panX: 0.01, panY: 0, rotation: 0, easing: 'snappy', label: 'SFX Focus' },
        { id: 'dkf05', time: 7.4, zoom: 1.18, panX: 0, panY: -0.02, rotation: 0.8, easing: 'snappy', label: 'Bagas Intro' },
        { id: 'dkf06', time: 10.6, zoom: 1.0, panX: 0, panY: 0, rotation: 0, easing: 'smooth', label: 'Wide' },
        { id: 'dkf07', time: 11.9, zoom: 1.22, panX: 0, panY: -0.02, rotation: -1.2, easing: 'elastic', label: '340% Punch' },
        { id: 'dkf08', time: 14.2, zoom: 1.02, panX: 0, panY: 0, rotation: 0, easing: 'cinema', label: 'Checklist Hold' },
        { id: 'dkf09', time: 19.3, zoom: 1.15, panX: -0.01, panY: -0.01, rotation: 0.9, easing: 'snappy', label: 'Compare' },
        { id: 'dkf10', time: 23.4, zoom: 1.0, panX: 0, panY: 0, rotation: 0, easing: 'smooth', label: 'Dual Notif' },
        { id: 'dkf11', time: 26.6, zoom: 1.18, panX: 0, panY: -0.02, rotation: -0.8, easing: 'elastic', label: 'Free!' },
        { id: 'dkf12', time: 29.2, zoom: 1.04, panX: 0, panY: 0, rotation: 0, easing: 'cinema', label: 'Outro' },
      ],
    },
    clipper: { ...DEFAULT_CLIPPER },
  };
}
