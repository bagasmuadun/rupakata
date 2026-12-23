import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import { type ExportJobState, runExportJob } from './exporter.ts';
import { analyzeUploadedVideo, detectSilences } from './media.ts';
import { ensureStarterSfx, listSfxAssets } from './sfxGenerator.ts';
import type { ExportRequestPayload, VideoMeta } from './types.ts';
import { detectWhisperStatus, transcribeVideoWithWhisper } from './whisper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(ROOT, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const EXPORTS_DIR = path.join(DATA_DIR, 'exports');
const TEMP_DIR = path.join(DATA_DIR, 'temp');
const ASSETS_DIR = path.join(ROOT, 'assets');
const SFX_DIR = path.join(ASSETS_DIR, 'sfx');
const BGM_DIR = path.join(ASSETS_DIR, 'bgm');
const FONTS_DIR = path.join(ASSETS_DIR, 'fonts');
const OVERLAYS_DIR = path.join(ASSETS_DIR, 'overlays');
const PRESETS_FILE = path.join(DATA_DIR, 'caption_presets.json');
const BRAND_KITS_FILE = path.join(DATA_DIR, 'brand_kits.json');
const VIDEOS_INDEX_FILE = path.join(DATA_DIR, 'videos.json');

for (const dir of [UPLOADS_DIR, PROJECTS_DIR, EXPORTS_DIR, TEMP_DIR, SFX_DIR, BGM_DIR, FONTS_DIR, OVERLAYS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}
ensureStarterSfx(SFX_DIR);

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Static mounts
app.use('/media', express.static(UPLOADS_DIR));
app.use('/assets-sfx', express.static(SFX_DIR));
app.use('/assets-bgm', express.static(BGM_DIR));
app.use('/assets-fonts', express.static(FONTS_DIR));
app.use('/assets-overlays', express.static(OVERLAYS_DIR));
app.use('/exports', express.static(EXPORTS_DIR));

// Video registry helpers
function readVideosIndex(): Record<string, VideoMeta> {
  try {
    if (!fs.existsSync(VIDEOS_INDEX_FILE)) return {};
    return JSON.parse(fs.readFileSync(VIDEOS_INDEX_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function writeVideosIndex(map: Record<string, VideoMeta>) {
  fs.writeFileSync(VIDEOS_INDEX_FILE, JSON.stringify(map, null, 2), 'utf-8');
}

// Multer storage configs
const videoStorage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp4';
    const id = uuidv4().slice(0, 10);
    cb(null, `vid_${id}${ext.toLowerCase()}`);
  },
});
const uploadVideo = multer({ storage: videoStorage, limits: { fileSize: 1024 * 1024 * 1024 } });

const audioStorage = (destDir: string) =>
  multer.diskStorage({
    destination: destDir,
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, safe);
    },
  });
const uploadSfx = multer({ storage: audioStorage(SFX_DIR), limits: { fileSize: 50 * 1024 * 1024 } });
const uploadBgm = multer({ storage: audioStorage(BGM_DIR), limits: { fileSize: 150 * 1024 * 1024 } });
const uploadFont = multer({ storage: audioStorage(FONTS_DIR), limits: { fileSize: 25 * 1024 * 1024 } });
const uploadOverlay = multer({ storage: audioStorage(OVERLAYS_DIR), limits: { fileSize: 30 * 1024 * 1024 } });

// Export job tracker
const exportJobs = new Map<string, ExportJobState>();

// --- Health & capabilities ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'RupaKata',
    studio: 'bagasstudio.lab',
    whisper: detectWhisperStatus(),
    sfxCount: listSfxAssets(SFX_DIR).length,
  });
});

// --- Videos ---
app.get('/api/videos', (_req, res) => {
  const index = readVideosIndex();
  const list = Object.values(index)
    .filter((v) => fs.existsSync(v.path))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ videos: list });
});

app.post('/api/videos/upload', uploadVideo.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'File video tidak ditemukan.' });
      return;
    }
    const videoId = path.basename(req.file.filename, path.extname(req.file.filename));
    const meta = await analyzeUploadedVideo(req.file.path, UPLOADS_DIR, videoId, req.file.originalname);
    const index = readVideosIndex();
    index[videoId] = meta;
    writeVideosIndex(index);
    res.json({ video: meta });
  } catch (err) {
    console.error('Upload video error:', err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// --- Clipper: Auto Silence Detection ---
app.post('/api/videos/:id/detect-silence', async (req, res) => {
  try {
    const index = readVideosIndex();
    const video = index[req.params.id];
    if (!video || !fs.existsSync(video.path)) {
      res.status(404).json({ error: 'Video tidak ditemukan.' });
      return;
    }
    const { thresholdDb = -32, minSilenceSec = 0.45, paddingSec = 0.08 } = req.body || {};
    const result = await detectSilences(video.path, video.duration, {
      thresholdDb: Number(thresholdDb),
      minSilenceSec: Number(minSilenceSec),
      paddingSec: Number(paddingSec),
    });
    res.json(result);
  } catch (err) {
    console.error('Silence detect error:', err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// --- Auto Caption: Local Whisper (ID-EN) ---
app.post('/api/videos/:id/transcribe', async (req, res) => {
  try {
    const index = readVideosIndex();
    const video = index[req.params.id];
    if (!video || !fs.existsSync(video.path)) {
      res.status(404).json({ error: 'Video tidak ditemukan.' });
      return;
    }
    if (!video.hasAudio) {
      res.status(400).json({ error: 'Video ini tidak memiliki track audio.' });
      return;
    }
    const { language = 'auto', initialPrompt = '', wordsPerCue = 3 } = req.body || {};
    const result = await transcribeVideoWithWhisper({
      videoPath: video.path,
      tempDir: TEMP_DIR,
      language,
      initialPrompt,
      wordsPerCue: Number(wordsPerCue) || 3,
    });
    res.json(result);
  } catch (err) {
    console.error('Transcribe error:', err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// --- SFX, BGM, Custom Fonts ---
app.get('/api/assets/sfx', (_req, res) => {
  res.json({ sfx: listSfxAssets(SFX_DIR) });
});

app.post('/api/assets/sfx', uploadSfx.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File SFX tidak ditemukan.' });
    return;
  }
  res.json({ sfx: listSfxAssets(SFX_DIR), uploaded: req.file.filename });
});

app.get('/api/assets/bgm', (_req, res) => {
  const files = fs
    .readdirSync(BGM_DIR)
    .filter((f) => /\.(wav|mp3|m4a|ogg)$/i.test(f))
    .sort()
    .map((filename) => ({
      id: `bgm-${filename.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
      filename,
      label: filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      url: `/assets-bgm/${encodeURIComponent(filename)}`,
    }));
  res.json({ bgm: files });
});

app.post('/api/assets/bgm', uploadBgm.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File audio tidak ditemukan.' });
    return;
  }
  res.json({
    uploaded: {
      id: `bgm-${req.file.filename.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
      filename: req.file.filename,
      label: req.file.filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      url: `/assets-bgm/${encodeURIComponent(req.file.filename)}`,
    },
  });
});

app.get('/api/assets/fonts', (_req, res) => {
  const files = fs
    .readdirSync(FONTS_DIR)
    .filter((f) => /\.(ttf|otf|woff2?)$/i.test(f))
    .sort()
    .map((filename) => ({
      name: filename.replace(/\.[^.]+$/, ''),
      filename,
      url: `/assets-fonts/${encodeURIComponent(filename)}`,
    }));
  res.json({ fonts: files });
});

app.post('/api/assets/fonts', uploadFont.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File font tidak ditemukan.' });
    return;
  }
  res.json({
    font: {
      name: req.file.filename.replace(/\.[^.]+$/, ''),
      filename: req.file.filename,
      url: `/assets-fonts/${encodeURIComponent(req.file.filename)}`,
    },
  });
});

// --- Overlay Images / B-Roll Stickers ---
app.get('/api/assets/overlays', (_req, res) => {
  const files = fs
    .readdirSync(OVERLAYS_DIR)
    .filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f))
    .sort()
    .map((filename) => ({
      id: `ov_${filename.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
      filename,
      label: filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      url: `/assets-overlays/${encodeURIComponent(filename)}`,
    }));
  res.json({ overlays: files });
});

app.post('/api/assets/overlays', uploadOverlay.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File gambar overlay tidak ditemukan.' });
    return;
  }
  res.json({
    overlay: {
      id: `ov_${req.file.filename.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
      filename: req.file.filename,
      label: req.file.filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      url: `/assets-overlays/${encodeURIComponent(req.file.filename)}`,
    },
  });
});

// --- Saved Caption Presets ("Punya saya") ---
app.get('/api/presets', (_req, res) => {
  try {
    if (!fs.existsSync(PRESETS_FILE)) {
      res.json({ presets: [] });
      return;
    }
    res.json({ presets: JSON.parse(fs.readFileSync(PRESETS_FILE, 'utf-8')) });
  } catch {
    res.json({ presets: [] });
  }
});

app.post('/api/presets', (req, res) => {
  const presets = Array.isArray(req.body?.presets) ? req.body.presets : [];
  fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets, null, 2), 'utf-8');
  res.json({ ok: true, count: presets.length });
});

// --- Brand Kits ("Resep Gaya" Multi-Klien UGC) ---
app.get('/api/brand-kits', (_req, res) => {
  try {
    if (!fs.existsSync(BRAND_KITS_FILE)) {
      res.json({ kits: [] });
      return;
    }
    res.json({ kits: JSON.parse(fs.readFileSync(BRAND_KITS_FILE, 'utf-8')) });
  } catch {
    res.json({ kits: [] });
  }
});

app.post('/api/brand-kits', (req, res) => {
  const kits = Array.isArray(req.body?.kits) ? req.body.kits : [];
  fs.writeFileSync(BRAND_KITS_FILE, JSON.stringify(kits, null, 2), 'utf-8');
  res.json({ ok: true, count: kits.length });
});

// --- Save / Load / Delete Project ---
app.get('/api/projects', (_req, res) => {
  const files = fs
    .readdirSync(PROJECTS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(PROJECTS_DIR, f), 'utf-8'));
        return {
          id: data.id || f.replace('.json', ''),
          title: data.title || 'Proyek Tanpa Judul',
          updatedAt: data.updatedAt || '',
          videoId: data.video?.id || null,
          clipsCount: Array.isArray(data.clips) ? data.clips.length : 0,
          captionsCount: Array.isArray(data.captions) ? data.captions.length : 0,
          overlaysCount: Array.isArray(data.overlays) ? data.overlays.length : 0,
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(b?.updatedAt || '').localeCompare(String(a?.updatedAt || '')));
  res.json({ projects: files });
});

app.get('/api/projects/:id', (req, res) => {
  const safeId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const file = path.join(PROJECTS_DIR, `${safeId}.json`);
  if (!fs.existsSync(file)) {
    res.status(404).json({ error: 'Proyek tidak ditemukan.' });
    return;
  }
  res.json({ project: JSON.parse(fs.readFileSync(file, 'utf-8')) });
});

app.delete('/api/projects/:id', (req, res) => {
  const safeId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const file = path.join(PROJECTS_DIR, `${safeId}.json`);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
  res.json({ ok: true });
});

app.post('/api/projects', (req, res) => {
  const project = req.body?.project;
  if (!project?.id) {
    res.status(400).json({ error: 'Data proyek tidak valid.' });
    return;
  }
  const safeId = String(project.id).replace(/[^a-zA-Z0-9_-]/g, '');
  project.updatedAt = new Date().toISOString();
  fs.writeFileSync(path.join(PROJECTS_DIR, `${safeId}.json`), JSON.stringify(project, null, 2), 'utf-8');
  res.json({ ok: true, id: safeId, updatedAt: project.updatedAt });
});

// --- Export Pipeline (Canvas PNG Caption Frames -> FFmpeg 9:16 MP4) ---
app.post('/api/export/init', (req, res) => {
  const jobId = uuidv4().slice(0, 10);
  const frameDir = path.join(TEMP_DIR, `export_${jobId}`);
  fs.mkdirSync(frameDir, { recursive: true });
  exportJobs.set(jobId, {
    jobId,
    status: 'uploading',
    progress: 5,
    message: 'Menyiapkan frame caption...',
  });
  res.json({ jobId });
});

app.post('/api/export/:jobId/frames', (req, res) => {
  const { jobId } = req.params;
  const frameDir = path.join(TEMP_DIR, `export_${jobId}`);
  if (!fs.existsSync(frameDir)) {
    res.status(404).json({ error: 'Job export tidak ditemukan.' });
    return;
  }
  const frames: Array<{ filename: string; dataUrl: string }> = req.body?.frames || [];
  let saved = 0;
  for (const frame of frames) {
    if (!frame.filename || !frame.dataUrl) continue;
    const base64 = frame.dataUrl.replace(/^data:image\/png;base64,/, '');
    const safeName = path.basename(frame.filename);
    fs.writeFileSync(path.join(frameDir, safeName), Buffer.from(base64, 'base64'));
    saved++;
  }
  res.json({ ok: true, saved });
});

app.post('/api/export/:jobId/start', (req, res) => {
  const { jobId } = req.params;
  const payload = req.body as ExportRequestPayload;
  const frameDir = path.join(TEMP_DIR, `export_${jobId}`);
  if (!fs.existsSync(frameDir)) {
    res.status(404).json({ error: 'Job export tidak ditemukan.' });
    return;
  }

  const index = readVideosIndex();
  const video = index[payload.videoId];
  if (!video || !fs.existsSync(video.path)) {
    res.status(404).json({ error: 'Video sumber tidak ditemukan.' });
    return;
  }

  const updateJob = (partial: Partial<ExportJobState>) => {
    const prev = exportJobs.get(jobId) || {
      jobId,
      status: 'preparing' as const,
      progress: 0,
      message: '',
    };
    exportJobs.set(jobId, { ...prev, ...partial });
  };

  // Run async in background so frontend polls cleanly
  res.json({ ok: true, jobId });

  runExportJob({
    payload: { ...payload, jobId },
    videoPath: video.path,
    hasVideoAudio: video.hasAudio,
    frameDir,
    exportsDir: EXPORTS_DIR,
    sfxDir: SFX_DIR,
    bgmDir: BGM_DIR,
    uploadsDir: UPLOADS_DIR,
    onUpdate: updateJob,
  })
    .catch((err) => {
      console.error('Export job error:', err);
      updateJob({
        status: 'error',
        progress: 0,
        message: 'Export gagal',
        error: (err as Error).message,
      });
    })
    .finally(() => {
      // Cleanup temporary PNG frames
      try {
        fs.rmSync(frameDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    });
});

app.get('/api/export/:jobId/status', (req, res) => {
  const state = exportJobs.get(req.params.jobId);
  if (!state) {
    res.status(404).json({ error: 'Job export tidak ditemukan.' });
    return;
  }
  res.json(state);
});

app.get('/api/exports', (_req, res) => {
  const files = fs
    .readdirSync(EXPORTS_DIR)
    .filter((f) => f.endsWith('.mp4'))
    .map((filename) => {
      const stat = fs.statSync(path.join(EXPORTS_DIR, filename));
      return {
        filename,
        url: `/exports/${encodeURIComponent(filename)}`,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ exports: files });
});

// Serve production build if present
const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3456);
app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  ✦ RupaKata (bagasstudio.lab) API ready → http://127.0.0.1:${PORT}`);
  const w = detectWhisperStatus();
  console.log(`  ✦ Whisper: ${w.available ? `${w.modelName} (${w.bin})` : 'model belum ditemukan'}`);
  console.log(`  ✦ Starter SFX: ${listSfxAssets(SFX_DIR).length} file siap di ${SFX_DIR}\n`);
});
