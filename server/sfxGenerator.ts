import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 44100;

function writeWav(filePath: string, samples: Float32Array) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.writeFileSync(filePath, buffer);
}

// Deterministic pseudo-random for crisp noise textures
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StarterSfxDef {
  id: string;
  filename: string;
  label: string;
  category: 'micro' | 'accent' | 'transition';
  duration: number;
  generate: () => Float32Array;
}

export const STARTER_SFX_DEFS: StarterSfxDef[] = [
  {
    id: 'pop-soft',
    filename: 'pop-soft.wav',
    label: 'Pop Soft',
    category: 'micro',
    duration: 0.14,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.14);
      const out = new Float32Array(n);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 34);
        const freq = 180 + 480 * Math.exp(-t * 28);
        phase += (2 * Math.PI * freq) / SAMPLE_RATE;
        out[i] = Math.sin(phase) * env * 0.85;
      }
      return out;
    },
  },
  {
    id: 'click-crisp',
    filename: 'click-crisp.wav',
    label: 'Click Crisp',
    category: 'micro',
    duration: 0.07,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.07);
      const out = new Float32Array(n);
      const rand = mulberry32(42);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.exp(-t * 95);
        const freq = 1400 * Math.exp(-t * 35) + 420;
        phase += (2 * Math.PI * freq) / SAMPLE_RATE;
        const click = (rand() * 2 - 1) * Math.exp(-t * 220) * 0.35;
        out[i] = (Math.sin(phase) * 0.6 + click) * env * 0.85;
      }
      return out;
    },
  },
  {
    id: 'tick-minimal',
    filename: 'tick-minimal.wav',
    label: 'Tick Minimal',
    category: 'micro',
    duration: 0.055,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.055);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.0015) * Math.exp(-t * 110);
        out[i] = (Math.sin(2 * Math.PI * 1950 * t) * 0.55 + Math.sin(2 * Math.PI * 3100 * t) * 0.25) * env * 0.7;
      }
      return out;
    },
  },
  {
    id: 'type-key',
    filename: 'type-key.wav',
    label: 'Type Key',
    category: 'micro',
    duration: 0.06,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.06);
      const out = new Float32Array(n);
      const rand = mulberry32(77);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const noise = rand() * 2 - 1;
        lp += 0.28 * (noise - lp);
        const body = Math.sin(2 * Math.PI * 280 * t) * Math.exp(-t * 140) * 0.55;
        const snap = (noise - lp) * Math.exp(-t * 260) * 0.8;
        out[i] = (body + snap) * 0.72;
      }
      return out;
    },
  },
  {
    id: 'chime-highlight',
    filename: 'chime-highlight.wav',
    label: 'Chime Highlight',
    category: 'accent',
    duration: 0.42,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.42);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 9.5);
        const f1 = Math.sin(2 * Math.PI * 880 * t) * 0.48;
        const f2 = Math.sin(2 * Math.PI * 1318.5 * t) * 0.34;
        const f3 = Math.sin(2 * Math.PI * 2637 * t) * 0.14 * Math.exp(-t * 16);
        out[i] = (f1 + f2 + f3) * env * 0.65;
      }
      return out;
    },
  },
  {
    id: 'whoosh-soft',
    filename: 'whoosh-soft.wav',
    label: 'Whoosh Soft',
    category: 'transition',
    duration: 0.32,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.32);
      const out = new Float32Array(n);
      const rand = mulberry32(99);
      let lp = 0;
      let hp = 0;
      for (let i = 0; i < n; i++) {
        const p = i / n;
        const env = Math.sin(Math.PI * Math.pow(p, 0.78));
        const cutoff = 0.03 + 0.24 * Math.sin(Math.PI * p);
        const noise = rand() * 2 - 1;
        lp += cutoff * (noise - lp);
        hp += 0.01 * (lp - hp);
        out[i] = (lp - hp) * env * 2.1;
      }
      return out;
    },
  },
  {
    id: 'hit-sub',
    filename: 'hit-sub.wav',
    label: 'Sub Hit',
    category: 'accent',
    duration: 0.48,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.48);
      const out = new Float32Array(n);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 7.5);
        const freq = 48 + 115 * Math.exp(-t * 18);
        phase += (2 * Math.PI * freq) / SAMPLE_RATE;
        const raw = Math.sin(phase) * 1.15;
        out[i] = Math.tanh(raw) * env * 0.75;
      }
      return out;
    },
  },
  {
    id: 'riser-short',
    filename: 'riser-short.wav',
    label: 'Riser Short',
    category: 'transition',
    duration: 0.65,
    generate: () => {
      const n = Math.floor(SAMPLE_RATE * 0.65);
      const out = new Float32Array(n);
      const rand = mulberry32(123);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const p = i / n;
        const env = Math.pow(p, 2.2) * (p > 0.94 ? (1 - p) / 0.06 : 1);
        const freq = 180 + p * p * 1100;
        phase += (2 * Math.PI * freq) / SAMPLE_RATE;
        const noise = rand() * 2 - 1;
        lp += (0.04 + 0.35 * p) * (noise - lp);
        out[i] = (Math.sin(phase) * 0.35 + lp * 0.55) * env * 0.68;
      }
      return out;
    },
  },
];

export function ensureStarterSfx(sfxDir: string) {
  fs.mkdirSync(sfxDir, { recursive: true });
  for (const def of STARTER_SFX_DEFS) {
    const target = path.join(sfxDir, def.filename);
    if (!fs.existsSync(target)) {
      const samples = def.generate();
      writeWav(target, samples);
    }
  }
}

export function listSfxAssets(sfxDir: string) {
  ensureStarterSfx(sfxDir);
  const starterMap = new Map(STARTER_SFX_DEFS.map((d) => [d.filename, d]));
  const files = fs
    .readdirSync(sfxDir)
    .filter((f) => /\.(wav|mp3|m4a|ogg)$/i.test(f))
    .sort();

  return files.map((filename) => {
    const def = starterMap.get(filename);
    const stat = fs.statSync(path.join(sfxDir, filename));
    return {
      id: def ? def.id : `custom-${filename.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
      filename,
      label: def ? def.label : filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      category: def ? def.category : ('custom' as const),
      duration: def ? def.duration : 0.5,
      url: `/assets-sfx/${encodeURIComponent(filename)}`,
      size: stat.size,
      isStarter: Boolean(def),
    };
  });
}
