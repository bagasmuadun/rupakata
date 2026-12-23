import type { AudioClip, SfxEvent } from '../types.ts';

class RupaKataAudioEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private activeNodes: AudioBufferSourceNode[] = [];
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private videoSources = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();

  ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  attachVideoElement(videoEl: HTMLVideoElement) {
    if (this.videoSources.has(videoEl)) return;
    try {
      const ctx = this.ensureContext();
      const src = ctx.createMediaElementSource(videoEl);
      src.connect(this.masterGain!);
      this.videoSources.set(videoEl, src);
    } catch {
      // Already attached or unsupported in this session
    }
  }

  async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(url)) return this.bufferCache.get(url)!;
    if (this.loading.has(url)) return this.loading.get(url)!;

    const promise = (async () => {
      try {
        const ctx = this.ensureContext();
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.bufferCache.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(url);
      }
    })();

    this.loading.set(url, promise);
    return promise;
  }

  async audition(url: string, volume = 0.75) {
    const ctx = this.ensureContext();
    const buffer = await this.loadBuffer(url);
    if (!buffer) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain!);
    src.start();
  }

  playOneShot(url: string, volume = 0.5) {
    const buffer = this.bufferCache.get(url);
    if (!buffer) {
      this.loadBuffer(url).catch(() => {});
      return;
    }
    const ctx = this.ensureContext();
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain!);
    src.start();
    this.activeNodes.push(src);
    src.onended = () => {
      this.activeNodes = this.activeNodes.filter((n) => n !== src);
    };
  }

  stopAllScheduled() {
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
  }

  async preload(sfxEvents: SfxEvent[], audioClips: AudioClip[]) {
    const urls = new Set<string>();
    for (const s of sfxEvents) urls.add(s.sfxUrl);
    for (const a of audioClips) urls.add(a.url);
    await Promise.all([...urls].map((u) => this.loadBuffer(u)));
  }

  startBgmFrom(audioClips: AudioClip[], timelineTime: number, totalDuration: number) {
    this.stopAllScheduled();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    for (const clip of audioClips) {
      if (clip.muted || clip.volume <= 0.005) continue;
      const clipEnd = Math.min(totalDuration, clip.start + clip.duration);
      if (timelineTime >= clipEnd) continue;
      const buf = this.bufferCache.get(clip.url);
      if (!buf) {
        this.loadBuffer(clip.url).catch(() => {});
        continue;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = clip.volume;
      src.connect(gain);
      gain.connect(this.masterGain!);

      if (timelineTime >= clip.start) {
        const offset = clip.sourceStart + (timelineTime - clip.start);
        const rem = Math.max(0.05, clipEnd - timelineTime);
        src.start(now, Math.min(offset, buf.duration - 0.05), rem);
      } else {
        const delay = clip.start - timelineTime;
        const rem = Math.max(0.05, clipEnd - clip.start);
        src.start(now + delay, clip.sourceStart, rem);
      }
      this.activeNodes.push(src);
    }
  }

  /**
   * Returns current RMS level in 0..1 for the stereo VU meter.
   */
  getMeterLevel(): number {
    if (!this.analyser) return 0;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    return Math.min(1, rms * 2.6);
  }
}

export const audioEngine = new RupaKataAudioEngine();
