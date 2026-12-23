import type {
  BgmAsset,
  BrandKit,
  CaptionCue,
  CaptionTemplateStyle,
  CustomFontAsset,
  OverlayImageAsset,
  ProjectSummary,
  RupaKataProject,
  SfxAsset,
  SilenceRange,
  VideoMeta,
} from '../types.ts';

export async function checkHealth() {
  const res = await fetch('/api/health');
  return res.json() as Promise<{
    ok: boolean;
    app: string;
    studio: string;
    whisper: { available: boolean; modelName: string | null; bin: string };
    sfxCount: number;
  }>;
}

export async function listVideos(): Promise<VideoMeta[]> {
  const res = await fetch('/api/videos');
  const data = await res.json();
  return data.videos || [];
}

export async function uploadVideoFile(file: File): Promise<VideoMeta> {
  const form = new FormData();
  form.append('video', file);
  const res = await fetch('/api/videos/upload', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal upload video');
  return data.video;
}

export async function detectSilenceApi(
  videoId: string,
  params: { thresholdDb: number; minSilenceSec: number; paddingSec: number }
): Promise<{
  silences: SilenceRange[];
  proposedClips: Array<{ sourceStart: number; sourceEnd: number }>;
  savedSeconds: number;
}> {
  const res = await fetch(`/api/videos/${videoId}/detect-silence`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mendeteksi jeda hening');
  return data;
}

export async function transcribeVideoApi(
  videoId: string,
  params: { language: 'auto' | 'id' | 'en'; initialPrompt?: string; wordsPerCue?: number }
): Promise<{
  cues: CaptionCue[];
  detectedLanguage: string;
  rawText: string;
  durationMs: number;
}> {
  const res = await fetch(`/api/videos/${videoId}/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal membuat auto caption');
  return data;
}

export async function listSfxApi(): Promise<SfxAsset[]> {
  const res = await fetch('/api/assets/sfx');
  const data = await res.json();
  return data.sfx || [];
}

export async function uploadSfxApi(file: File): Promise<SfxAsset[]> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/assets/sfx', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal upload SFX');
  return data.sfx || [];
}

export async function listBgmApi(): Promise<BgmAsset[]> {
  const res = await fetch('/api/assets/bgm');
  const data = await res.json();
  return data.bgm || [];
}

export async function uploadBgmApi(file: File): Promise<BgmAsset> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/assets/bgm', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal upload audio');
  return data.uploaded;
}

export async function listCustomFontsApi(): Promise<CustomFontAsset[]> {
  const res = await fetch('/api/assets/fonts');
  const data = await res.json();
  return data.fonts || [];
}

export async function uploadCustomFontApi(file: File): Promise<CustomFontAsset> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/assets/fonts', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal upload font');
  return data.font;
}

export async function listOverlayImagesApi(): Promise<OverlayImageAsset[]> {
  const res = await fetch('/api/assets/overlays');
  const data = await res.json();
  return data.overlays || [];
}

export async function uploadOverlayImageApi(file: File): Promise<OverlayImageAsset> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/assets/overlays', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal upload gambar overlay');
  return data.overlay;
}

export async function loadPresetsApi(): Promise<CaptionTemplateStyle[]> {
  const res = await fetch('/api/presets');
  const data = await res.json();
  return data.presets || [];
}

export async function savePresetsApi(presets: CaptionTemplateStyle[]): Promise<void> {
  await fetch('/api/presets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ presets }),
  });
}

export async function loadBrandKitsApi(): Promise<BrandKit[]> {
  const res = await fetch('/api/brand-kits');
  const data = await res.json();
  return data.kits || [];
}

export async function saveBrandKitsApi(kits: BrandKit[]): Promise<void> {
  await fetch('/api/brand-kits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kits }),
  });
}

export async function listProjectsApi(): Promise<ProjectSummary[]> {
  const res = await fetch('/api/projects');
  const data = await res.json();
  return data.projects || [];
}

export async function loadProjectByIdApi(id: string): Promise<RupaKataProject> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memuat proyek');
  return data.project;
}

export async function deleteProjectApi(id: string): Promise<void> {
  await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function saveProjectApi(project: RupaKataProject): Promise<void> {
  await fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project }),
  });
}

export async function listExportsApi(): Promise<
  Array<{ filename: string; url: string; size: number; createdAt: string }>
> {
  const res = await fetch('/api/exports');
  const data = await res.json();
  return data.exports || [];
}

export async function registerLoadedFont(font: CustomFontAsset): Promise<void> {
  try {
    const face = new FontFace(font.name, `url(${font.url})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
  } catch {
    // ignore load error
  }
}
