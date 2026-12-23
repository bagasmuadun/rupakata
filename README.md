# RupaKata — `bagasstudio.lab`

Editor video **Talking Head & UGC (9:16)** *open-source*, *local-first*, dan **Rp 0/bulan** — dibuat sebagai alternatif cepat dari editor berlangganan mahal untuk konten Reels, TikTok, dan YouTube Shorts.

---

## ✨ Fitur Utama

### Core Editing & Auto Caption
- **Layout Studio 4-Panel** (`Menu | Preview 9:16 | Pengaturan` + `Timeline 7-Track` & *Stereo VU Meter* live)
- **Dua Mode Potong (`Footage`):** Edit Manual (Split/Trim/Hapus) & **Auto Clipper** (hapus jeda hening berbasis FFmpeg `silencedetect`)
- **Seamless A/B Double-Buffered Playback:** Transisi antar puluhan potongan Clipper mulus tanpa berhenti/nyendat
- **Auto Caption Campur ID–EN (Lokal):** Memakai `whisper.cpp` (`ggml-large-v3-turbo.bin`) offline dengan *word-level timestamps*
- **12 Template Caption + `Simpan gaya sekarang`:** *Panggung, Perak, Aurora, Tenang, Dokumenter, SaaS Pill, Apple Glass, Editorial, Klasik, Viral Punch, Per Kata, Ceria* + upload font sendiri (`.ttf`/`.otf`/`.woff2`)
- **Edit Video Lewat Teks (*Text-Based Editing*, ala Descript):** Potong segmen ucapan langsung dari teks (`✂️`) & **Buang Filler** 1-klik (`eee`, `emm`, `anu`)

### Pembeda untuk Konten UGC & Multi-Klien
- **1-Klik Auto-Director UGC:** Analisis transkrip lokal untuk menyarankan *Hook Card*, *Stat Counter*, *List Poin 1-2-3*, *Split Compare*, *Notif Social / Star Rating*, dan *CTA Pill*
- **12 Template Motion Graphic UGC (`Overlay 1 & 2`)** + upload gambar/PNG B-roll transparan (*100% WYSIWYG Preview = Export*)
- **Kamera Manual Sinematik (`◆` Keyframe Track):** Zoom `100–220%`, Pan X/Y (drag langsung di Preview!), Tilt/Rotasi `±8°`, 6 kurva easing (`Smooth`, `Snappy`, `Cinema`, `Elastic`, `Linear`, `Hold`), bebas border hitam
- **SFX Teks (`Auto SFX` vs `Manual per bagian teks`):** 8 starter WAV SFX siap pakai + upload koleksi sendiri
- **Color Grading (`Kurva` RGB + `HSL per warna`):** 8 channel warna tersinkron ke export FFmpeg
- **Brand Kit & 1-Klik *"Resep Gaya"*** + **Manajer Proyek Multi-File**
- **AI Rotoscoping Sederhana (`Di Belakang Subjek`):** Opsional (*OFF by default*, lazy-load MediaPipe Selfie Segmenter di browser, Rp 0/bulan) untuk menyelipkan **caption atau motion graphic overlay di belakang kepala & bahu pembicara** lengkap dengan kontrol *feather* tepi mask — sinkron di Preview & Export MP4!

---

## 🚀 Jalankan di Komputer Sendiri (Full Mode — Gratis Offline)

### Prasyarat
- **Node.js** `v20+`
- **FFmpeg & FFprobe** (`brew install ffmpeg`)
- **whisper.cpp** (`brew install whisper-cpp`) + file model multilingual (rekomendasi: `ggml-large-v3-turbo.bin` di `~/whisper.cpp/models/`)

### Instalasi
```bash
git clone https://github.com/bagasmuadun/rupakata.git
cd rupakata
npm install
npm run build
npm run start
```
Buka browser di **`http://127.0.0.1:3456`**.

> *Tips:* Jalankan langsung dari Terminal macOS agar Whisper (`Metal`) dan Export MP4 (`h264_videotoolbox`) memanfaatkan akselerasi GPU Apple Silicon secara penuh.

---

## 🌐 Deploy Demo Web Gratis (Frontend-Only — Rp 0)

Untuk menampilkan **Demo Interaktif** di portofolio/website (Vercel / Cloudflare Pages):
```bash
npm run build:demo
```
Atau hubungkan repository ini langsung ke **Vercel** — file `vercel.json` sudah terkonfigurasi otomatis.

Opsional environment variable (`.env`):
```bash
VITE_DEMO_MODE=true
VITE_GITHUB_URL=https://github.com/bagasmuadun/rupakata
```

---

## 📁 Struktur Proyek
```
rupakata/
├── server/      # Express API, FFmpeg media/clipper/exporter, Whisper CLI, WAV SFX generator
├── src/         # React 19 + TypeScript + Tailwind v4 studio UI, Canvas 2D renderers, A/B playback
├── public/      # Demo mode lightweight video & starter WAV SFX
└── assets/      # Starter SFX + folder BGM, fonts, & overlays lokal kamu
```

---

## 📄 Lisensi
MIT © 2026 **bagasstudio.lab**
