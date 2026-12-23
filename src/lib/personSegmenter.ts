import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

export type SegmenterStatus = 'idle' | 'loading' | 'ready' | 'error';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

class PersonSegmenterEngine {
  private segmenter: ImageSegmenter | null = null;
  private initPromise: Promise<ImageSegmenter | null> | null = null;
  private status: SegmenterStatus = 'idle';
  private errorMsg = '';
  private listeners = new Set<(s: SegmenterStatus, err?: string) => void>();

  // Reusable offscreen canvases to avoid GC spikes during 30fps playback
  private maskCanvas: HTMLCanvasElement | null = null;
  private workCanvas: HTMLCanvasElement | null = null;
  private lastTimestampMs = 0;

  getStatus(): SegmenterStatus {
    return this.status;
  }

  getError(): string {
    return this.errorMsg;
  }

  subscribe(fn: (s: SegmenterStatus, err?: string) => void): () => void {
    this.listeners.add(fn);
    fn(this.status, this.errorMsg);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private setStatus(s: SegmenterStatus, err = '') {
    this.status = s;
    this.errorMsg = err;
    this.listeners.forEach((fn) => fn(s, err));
  }

  async ensureLoaded(): Promise<ImageSegmenter | null> {
    if (this.segmenter) return this.segmenter;
    if (this.initPromise) return this.initPromise;

    this.setStatus('loading');
    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        try {
          this.segmenter = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        } catch {
          // Graceful CPU fallback when WebGL delegate unavailable
          this.segmenter = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        }
        this.setStatus('ready');
        return this.segmenter;
      } catch (err) {
        const msg = (err as Error)?.message || 'Gagal memuat model AI segmentasi.';
        this.setStatus('error', msg);
        this.initPromise = null;
        return null;
      }
    })();

    return this.initPromise;
  }

  /**
   * Draw object-cover cropped video frame into canvas so mask aligns pixel-for-pixel with <video object-cover>!
   */
  private drawVideoCover(
    ctx: CanvasRenderingContext2D,
    videoEl: HTMLVideoElement,
    outW: number,
    outH: number
  ) {
    const vw = videoEl.videoWidth || outW;
    const vh = videoEl.videoHeight || outH;
    const srcRatio = vw / vh;
    const dstRatio = outW / outH;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    if (srcRatio > dstRatio) {
      sw = vh * dstRatio;
      sx = (vw - sw) / 2;
    } else if (srcRatio < dstRatio) {
      sh = vw / dstRatio;
      sy = (vh - sh) / 2;
    }
    ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, outW, outH);
  }

  /**
   * Run AI Person Segmentation on the current frame of `videoEl` and draw ONLY the person
   * (head, hair, shoulders, body) with soft alpha feathering onto `targetCtx`.
   * Returns true if a cutout was drawn, false if still loading/unavailable.
   */
  renderCutout(
    targetCtx: CanvasRenderingContext2D,
    videoEl: HTMLVideoElement,
    outW: number,
    outH: number,
    options: {
      featherPx?: number;
      threshold?: number;
      videoFilter?: string;
      bgCtx?: CanvasRenderingContext2D | null;
    } = {}
  ): boolean {
    if (!this.segmenter || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
      return false;
    }

    const featherPx = Math.max(0, Math.min(10, options.featherPx ?? 3));
    const threshold = options.threshold ?? 0.48;
    const softBand = 0.14;

    if (!this.workCanvas) this.workCanvas = document.createElement('canvas');
    if (this.workCanvas.width !== outW || this.workCanvas.height !== outH) {
      this.workCanvas.width = outW;
      this.workCanvas.height = outH;
    }
    const wCtx = this.workCanvas.getContext('2d')!;
    wCtx.clearRect(0, 0, outW, outH);
    this.drawVideoCover(wCtx, videoEl, outW, outH);

    // Monotonic timestamp strictly required by MediaPipe VIDEO mode
    const nowMs = Math.max(this.lastTimestampMs + 1, Math.round(performance.now()));
    this.lastTimestampMs = nowMs;

    let result: ReturnType<ImageSegmenter['segmentForVideo']> | null = null;
    try {
      result = this.segmenter.segmentForVideo(this.workCanvas, nowMs);
      const mask = result.confidenceMasks?.[0];
      if (!mask) return false;

      const mw = mask.width;
      const mh = mask.height;
      if (mw === 0 || mh === 0) return false;
      const confidenceMask = mask.getAsFloat32Array();

      if (!this.maskCanvas) this.maskCanvas = document.createElement('canvas');
      if (this.maskCanvas.width !== mw || this.maskCanvas.height !== mh) {
        this.maskCanvas.width = mw;
        this.maskCanvas.height = mh;
      }
      const mCtx = this.maskCanvas.getContext('2d')!;
      const imgData = mCtx.createImageData(mw, mh);
      const data = imgData.data;

      // Soft smoothstep alpha ramp for natural hair/shoulder edges (instead of jagged binary cutoff!)
      const lo = threshold - softBand;
      const hi = threshold + softBand;
      const span = Math.max(0.01, hi - lo);

      for (let i = 0; i < confidenceMask.length; i++) {
        const p = confidenceMask[i];
        let a = 0;
        if (p >= hi) a = 1;
        else if (p > lo) {
          const t = (p - lo) / span;
          a = t * t * (3 - 2 * t);
        }
        const o = i * 4;
        data[o] = 255;
        data[o + 1] = 255;
        data[o + 2] = 255;
        data[o + 3] = Math.round(a * 255);
      }
      mCtx.putImageData(imgData, 0, 0);
    } catch {
      return false;
    } finally {
      try {
        result?.close();
      } catch {
        // ignore close errors
      }
    }

    // Optional synchronized background plate: guarantees 100% color & frame parity with the cutout!
    if (options.bgCtx) {
      const bCtx = options.bgCtx;
      bCtx.clearRect(0, 0, outW, outH);
      bCtx.save();
      if (options.videoFilter && typeof bCtx.filter === 'string') {
        bCtx.filter = options.videoFilter;
      }
      bCtx.drawImage(this.workCanvas, 0, 0, outW, outH);
      bCtx.restore();
    }

    // Draw person video frame (with matching color grade filter!) then clip to soft AI alpha mask!
    targetCtx.clearRect(0, 0, outW, outH);
    targetCtx.save();
    if (options.videoFilter && typeof targetCtx.filter === 'string') {
      targetCtx.filter = options.videoFilter;
    }
    targetCtx.drawImage(this.workCanvas, 0, 0, outW, outH);
    targetCtx.restore();

    targetCtx.save();
    targetCtx.globalCompositeOperation = 'destination-in';
    if (featherPx > 0.7 && typeof targetCtx.filter === 'string') {
      targetCtx.filter = `blur(${featherPx.toFixed(1)}px)`;
    }
    targetCtx.drawImage(this.maskCanvas, 0, 0, outW, outH);
    targetCtx.restore();

    return true;
  }
}

export const personSegmenter = new PersonSegmenterEngine();
