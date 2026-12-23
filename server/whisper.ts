import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { v4 as uuidv4 } from 'uuid';
import type { WhisperCue, WordToken } from './types.ts';

const execFileAsync = promisify(execFile);

const CANDIDATE_BINS = [
  '/opt/homebrew/bin/whisper-cli',
  '/Users/bagasmuadun/whisper.cpp/build/bin/whisper-cli',
  'whisper-cli',
];

const CANDIDATE_MODELS = [
  '/Users/bagasmuadun/whisper.cpp/models/ggml-large-v3-turbo.bin',
  '/Users/bagasmuadun/whisper.cpp/models/ggml-medium.bin',
  '/Users/bagasmuadun/whisper.cpp/models/ggml-small.bin',
  '/Users/bagasmuadun/whisper.cpp/models/ggml-base.bin',
];

export function detectWhisperStatus() {
  const bin = CANDIDATE_BINS.find((b) => (b.startsWith('/') ? fs.existsSync(b) : false)) || 'whisper-cli';
  const model = CANDIDATE_MODELS.find((m) => fs.existsSync(m)) || null;
  return {
    available: Boolean(model && (bin === 'whisper-cli' || fs.existsSync(bin))),
    bin,
    model,
    modelName: model ? path.basename(model) : null,
  };
}

// Indonesian & English talking-head stop words to avoid auto-highlighting filler words
const STOP_WORDS = new Set([
  'dan', 'yang', 'di', 'ke', 'dari', 'ini', 'itu', 'yg', 'nya', 'ga', 'gak', 'nggak',
  'bisa', 'ada', 'aja', 'juga', 'tapi', 'kalo', 'kalau', 'udah', 'sudah', 'akan', 'buat',
  'untuk', 'dengan', 'atau', 'jadi', 'gue', 'gua', 'gw', 'aku', 'saya', 'kamu', 'lo', 'lu',
  'kita', 'kami', 'mereka', 'nih', 'sih', 'dong', 'kok', 'deh', 'ya', 'kan', 'nah', 'lagi',
  'mau', 'tau', 'tahu', 'bikin', 'pake', 'pakai', 'seperti', 'kayak', 'bgt', 'banget', 'the',
  'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'is', 'are', 'was', 'were', 'be',
  'it', 'this', 'that', 'you', 'we', 'i', 'my', 'your', 'with', 'so', 'but', 'just', 'like',
  'do', 'did', 'not', 'have', 'has', 'if', 'at', 'by', 'as', 'from', 'all', 'can', 'will',
]);

function pickHighlightWordIndices(words: WordToken[]): Set<number> {
  const highlighted = new Set<number>();
  if (words.length === 0) return highlighted;

  // Prefer numbers, currency, punchy long words, uppercase acronyms (AI, UGC, SaaS)
  let bestIdx = -1;
  let bestScore = -1;

  words.forEach((w, i) => {
    const clean = w.text.replace(/[^a-zA-Z0-9%$Rp]/gi, '');
    const lower = clean.toLowerCase();
    let score = 0;
    if (/\d/.test(clean)) score += 6;
    if (/[A-Z]{2,}/.test(clean)) score += 4;
    if (!STOP_WORDS.has(lower) && clean.length >= 4) score += 2 + Math.min(4, clean.length / 2);
    if (i === words.length - 1 && !STOP_WORDS.has(lower)) score += 1.5;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  });

  if (bestIdx >= 0 && bestScore >= 2) {
    highlighted.add(bestIdx);
  }
  return highlighted;
}

export async function transcribeVideoWithWhisper(options: {
  videoPath: string;
  tempDir: string;
  language?: 'auto' | 'id' | 'en';
  initialPrompt?: string;
  wordsPerCue?: number;
}): Promise<{
  cues: WhisperCue[];
  detectedLanguage: string;
  rawText: string;
  durationMs: number;
}> {
  const startedAt = Date.now();
  const status = detectWhisperStatus();
  if (!status.model) {
    throw new Error(
      'Model Whisper lokal tidak ditemukan. Pastikan ggml-large-v3-turbo.bin ada di ~/whisper.cpp/models/'
    );
  }

  fs.mkdirSync(options.tempDir, { recursive: true });
  const jobKey = uuidv4().slice(0, 8);
  const wavPath = path.join(options.tempDir, `whisper_${jobKey}.wav`);
  const jsonPrefix = path.join(options.tempDir, `whisper_${jobKey}_out`);
  const jsonPath = `${jsonPrefix}.json`;

  try {
    // 1. Extract 16kHz mono PCM WAV for Whisper
    await execFileAsync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      options.videoPath,
      '-vn',
      '-acodec',
      'pcm_s16le',
      '-ar',
      '16000',
      '-ac',
      '1',
      wavPath,
    ]);

    // 2. Run whisper-cli with full JSON output for word-level timestamps
    const lang = options.language || 'auto';
    const defaultPrompt =
      options.initialPrompt?.trim() ||
      'Transkripsi talking head santai bahasa Indonesia campur English. Contoh: konten UGC, AI, SaaS, hook, retention, Reels, TikTok, gue, lo, banget, oke, jadi.';

    const baseArgs = [
      '-m',
      status.model,
      '-f',
      wavPath,
      '-l',
      lang,
      '-ojf',
      '-sow',
      '-ml',
      '1',
      '-of',
      jsonPrefix,
      '--prompt',
      defaultPrompt,
      '-t',
      '6',
    ];

    try {
      await execFileAsync(status.bin, baseArgs, { maxBuffer: 25 * 1024 * 1024 });
    } catch (gpuErr) {
      const msg = String((gpuErr as Error)?.message || gpuErr);
      const isMetalError = /metal|out of memory|failed to allocate|GGML_ASSERT|gpu/i.test(msg);
      if (isMetalError) {
        console.warn('Whisper Metal GPU gagal, otomatis beralih ke mode CPU/BLAS (-ng)...');
        await execFileAsync(status.bin, [...baseArgs, '-ng', '-nfa'], {
          maxBuffer: 25 * 1024 * 1024,
        });
      } else {
        throw new Error(summarizeWhisperError(msg));
      }
    }

    if (!fs.existsSync(jsonPath)) {
      throw new Error('whisper-cli selesai tetapi file JSON output tidak ditemukan.');
    }

    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    const detectedLanguage = String(raw?.result?.language || lang);
    const segments: Array<{
      offsets?: { from: number; to: number };
      text?: string;
      tokens?: Array<{
        text?: string;
        offsets?: { from: number; to: number };
        p?: number;
      }>;
    }> = raw?.transcription || [];

    // 3. Reconstruct clean word tokens (merging subword tokens and skipping special tokens [_BEG_], etc.)
    const words: WordToken[] = [];
    for (const seg of segments) {
      const tokens = seg.tokens || [];
      if (tokens.length > 0) {
        let currentWord: WordToken | null = null;
        for (const tok of tokens) {
          const tText = tok.text || '';
          if (!tText || /^\[_.*\]$/.test(tText.trim()) || /^<\|.*\|>$/.test(tText.trim())) {
            continue;
          }
          const from = (tok.offsets?.from ?? seg.offsets?.from ?? 0) / 1000;
          const to = Math.max(from + 0.04, (tok.offsets?.to ?? seg.offsets?.to ?? 0) / 1000);
          const startsWithSpace = /^\s/.test(tText);
          const trimmed = tText.trim();
          if (!trimmed) continue;

          if (!currentWord || startsWithSpace) {
            // Standalone punctuation attaches to previous word
            if (currentWord && /^[.,!?;:%)\]]+$/.test(trimmed)) {
              currentWord.text += trimmed;
              currentWord.end = Math.max(currentWord.end, to);
            } else {
              currentWord = {
                id: uuidv4().slice(0, 8),
                text: trimmed,
                start: round3(from),
                end: round3(to),
                confidence: tok.p,
              };
              words.push(currentWord);
            }
          } else {
            currentWord.text += trimmed;
            currentWord.end = Math.max(currentWord.end, to);
          }
        }
      } else if (seg.text?.trim()) {
        // Fallback if tokens array is empty
        const cleanParts = seg.text.trim().split(/\s+/).filter(Boolean);
        const sFrom = (seg.offsets?.from ?? 0) / 1000;
        const sTo = Math.max(sFrom + 0.2, (seg.offsets?.to ?? 0) / 1000);
        const step = (sTo - sFrom) / Math.max(1, cleanParts.length);
        cleanParts.forEach((p, idx) => {
          words.push({
            id: uuidv4().slice(0, 8),
            text: p,
            start: round3(sFrom + idx * step),
            end: round3(sFrom + (idx + 1) * step),
          });
        });
      }
    }

    // 4. Filter tiny artifacts and ensure monotonic timestamps
    const cleanWords = words.filter((w) => w.text.replace(/[.,!?;:"'()]/g, '').length > 0);
    for (let i = 1; i < cleanWords.length; i++) {
      if (cleanWords[i].start < cleanWords[i - 1].start) {
        cleanWords[i].start = cleanWords[i - 1].end;
      }
      if (cleanWords[i].end <= cleanWords[i].start) {
        cleanWords[i].end = round3(cleanWords[i].start + 0.15);
      }
    }

    // 5. Group words into punchy talking-head caption cues
    const maxWords = Math.max(1, Math.min(8, options.wordsPerCue ?? 3));
    const cues: WhisperCue[] = [];
    let bucket: WordToken[] = [];

    const flushBucket = () => {
      if (bucket.length === 0) return;
      const hiSet = pickHighlightWordIndices(bucket);
      const cueWords = bucket.map((w, idx) => ({
        ...w,
        isHighlight: hiSet.has(idx),
      }));
      cues.push({
        id: uuidv4().slice(0, 8),
        start: cueWords[0].start,
        end: cueWords[cueWords.length - 1].end,
        text: cueWords.map((w) => w.text).join(' '),
        words: cueWords,
      });
      bucket = [];
    };

    for (let i = 0; i < cleanWords.length; i++) {
      const w = cleanWords[i];
      const prev = bucket[bucket.length - 1];
      const hasGap = prev && w.start - prev.end > 0.42;
      const prevEndedSentence = prev && /[.?!]$/.test(prev.text);

      if (bucket.length > 0 && (bucket.length >= maxWords || hasGap || prevEndedSentence)) {
        flushBucket();
      }
      bucket.push(w);
    }
    flushBucket();

    const rawText = cues.map((c) => c.text).join(' ');
    return {
      cues,
      detectedLanguage,
      rawText,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    // Cleanup temporary files
    for (const f of [wavPath, jsonPath]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}

function summarizeWhisperError(raw: string): string {
  if (/metal|out of memory|failed to allocate/i.test(raw)) {
    return 'Memori GPU Metal tidak tersedia saat ini. Coba jalankan ulang server dari Terminal atau tunggu sebentar.';
  }
  const lastLine = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' ');
  return `Auto caption gagal: ${lastLine.slice(0, 180)}`;
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
