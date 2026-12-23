import type { OverlayItem } from '../types.ts';

function clamp01(t: number) {
  return Math.max(0, Math.min(1, t));
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function parseStatNumber(str: string): { prefix: string; num: number; suffix: string; decimals: number } | null {
  const m = str.match(/^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  const num = parseFloat(m[2]);
  if (Number.isNaN(num)) return null;
  const dec = m[2].includes('.') ? m[2].split('.')[1].length : 0;
  return { prefix: m[1], num, suffix: m[3], decimals: dec };
}

// Cache loaded HTMLImageElements for image overlays
const imageCache = new Map<string, HTMLImageElement>();

export function getOverlayImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  const existing = imageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) return existing;
  if (!existing) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageCache.set(url, img);
  }
  return null;
}

export async function preloadOverlayImages(overlays: OverlayItem[]): Promise<void> {
  const urls = overlays.filter((o) => o.kind === 'image' && o.imageUrl).map((o) => o.imageUrl!);
  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const existing = imageCache.get(url);
          if (existing && existing.complete) return resolve();
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
          imageCache.set(url, img);
        })
    )
  );
}

/**
 * Shared WYSIWYG Canvas 2D renderer for Overlay 1 & Overlay 2 (UGC motion graphics + image B-roll).
 * Virtual coordinate system: 1080×1920 scaled uniformly to canvasWidth.
 */
export function renderOverlaysToCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  overlays: OverlayItem[],
  time: number,
  options: { isPreviewThumb?: boolean } = {}
) {
  const active = overlays
    .filter((o) => options.isPreviewThumb || (time >= o.start && time <= o.start + o.duration))
    .sort((a, b) => a.track - b.track); // Overlay 1 underneath Overlay 2

  for (const ov of active) {
    drawSingleOverlay(ctx, canvasWidth, canvasHeight, ov, time, options.isPreviewThumb);
  }
}

function drawSingleOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  ov: OverlayItem,
  time: number,
  isThumb = false
) {
  const s = canvasWidth / 1080;
  const elapsed = isThumb ? 1.2 : Math.max(0, time - ov.start);
  const remaining = isThumb ? 1.2 : Math.max(0, ov.start + ov.duration - time);
  const enterP = isThumb ? 1 : clamp01((elapsed + 0.09) / 0.32);
  const exitP = isThumb ? 1 : clamp01(remaining / 0.22);
  const easedIn = easeOutBack(enterP);
  const alpha = (isThumb ? 1 : Math.min(1, 0.28 + enterP * 1.6)) * exitP * (ov.opacity ?? 1);

  const cx = (canvasWidth * ov.xPercent) / 100;
  const cy = (canvasHeight * ov.yPercent) / 100;
  const accent = ov.accentColor || '#6B86FF';

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy + (1 - easeOutCubic(enterP)) * 36 * s);
  const finalScale = (ov.scale || 1) * (0.86 + 0.14 * easedIn);
  ctx.scale(finalScale, finalScale);

  // Image overlay (B-roll / sticker / screenshot)
  if (ov.kind === 'image' && ov.imageUrl) {
    const img = getOverlayImage(ov.imageUrl);
    if (img) {
      const targetW = 720 * s;
      const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
      const targetH = Math.min(820 * s, targetW * ratio);
      const drawW = targetH / ratio;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 32 * s;
      ctx.shadowOffsetY = 12 * s;
      roundRect(ctx, -drawW / 2, -targetH / 2, drawW, targetH, 28 * s);
      ctx.fillStyle = '#0e1118';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(img, -drawW / 2, -targetH / 2, drawW, targetH);
      ctx.restore();

      // Subtle glass border
      roundRect(ctx, -drawW / 2, -targetH / 2, drawW, targetH, 28 * s);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3 * s;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Helper glassmorphic card background
  const drawGlassCard = (w: number, h: number, radius = 28) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.58)';
    ctx.shadowBlur = 40 * s;
    ctx.shadowOffsetY = 16 * s;
    roundRect(ctx, -w / 2, -h / 2, w, h, radius * s);
    ctx.fillStyle = 'rgba(13, 16, 26, 0.88)';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, -w / 2, -h / 2, w, h, radius * s);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2.5 * s;
    ctx.stroke();
  };

  switch (ov.templateId) {
    case 'hook-card': {
      const w = 820 * s;
      const h = 260 * s;
      drawGlassCard(w, h, 32);

      // Left accent bar
      roundRect(ctx, -w / 2 + 24 * s, -h / 2 + 34 * s, 10 * s, h - 68 * s, 6 * s);
      ctx.fillStyle = accent;
      ctx.fill();

      // Badge pill
      if (ov.badge) {
        ctx.font = `700 ${24 * s}px "Inter", sans-serif`;
        const bw = ctx.measureText(ov.badge).width + 36 * s;
        roundRect(ctx, -w / 2 + 58 * s, -h / 2 + 36 * s, bw, 44 * s, 22 * s);
        ctx.fillStyle = `${accent}2E`;
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ov.badge, -w / 2 + 76 * s, -h / 2 + 58 * s);
      }

      // Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${46 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const titleLines = wrapText(ctx, ov.title, w - 104 * s).slice(0, 2);
      titleLines.forEach((ln, idx) => {
        ctx.fillText(ln, -w / 2 + 58 * s, -6 * s + idx * 52 * s);
      });

      // Subtitle
      if (ov.subtitle) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
        ctx.font = `500 ${28 * s}px "Inter", sans-serif`;
        ctx.fillText(ov.subtitle, -w / 2 + 58 * s, h / 2 - 42 * s);
      }
      break;
    }

    case 'stat-counter': {
      const w = 580 * s;
      const h = 250 * s;
      drawGlassCard(w, h, 36);

      // Animated count-up number
      const parsed = parseStatNumber(ov.title);
      const countP = isThumb ? 1 : easeOutCubic(clamp01(elapsed / 0.95));
      const displayVal = parsed
        ? `${parsed.prefix}${(parsed.num * countP).toFixed(parsed.decimals)}${parsed.suffix}`
        : ov.title;

      if (ov.badge) {
        ctx.font = `700 ${22 * s}px "Inter", sans-serif`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ov.badge, 0, -h / 2 + 44 * s);
      }

      ctx.save();
      ctx.shadowColor = `${accent}88`;
      ctx.shadowBlur = 26 * s;
      ctx.font = `900 ${98 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayVal, 0, 4 * s);
      ctx.restore();

      if (ov.subtitle) {
        ctx.font = `500 ${28 * s}px "Inter", sans-serif`;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
        ctx.textAlign = 'center';
        ctx.fillText(ov.subtitle, 0, h / 2 - 44 * s);
      }
      break;
    }

    case 'list-poin': {
      const items = (ov.items && ov.items.length > 0 ? ov.items : ['Poin pertama', 'Poin kedua', 'Poin ketiga']).slice(0, 4);
      const w = 780 * s;
      const h = (140 + items.length * 74) * s;
      drawGlassCard(w, h, 32);

      if (ov.badge) {
        ctx.font = `700 ${21 * s}px "Inter", sans-serif`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ov.badge, -w / 2 + 42 * s, -h / 2 + 44 * s);
      }

      ctx.font = `800 ${40 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.title, -w / 2 + 42 * s, -h / 2 + 92 * s);

      items.forEach((item, i) => {
        const delay = i * 0.28;
        const ip = isThumb ? 1 : easeOutCubic(clamp01((elapsed - delay) / 0.28));
        if (ip <= 0.01) return;
        const y = -h / 2 + (162 + i * 74) * s;
        ctx.save();
        ctx.globalAlpha *= ip;
        ctx.translate((1 - ip) * -32 * s, 0);

        // Number pill
        roundRect(ctx, -w / 2 + 42 * s, y - 24 * s, 48 * s, 48 * s, 14 * s);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.fillStyle = '#090C14';
        ctx.font = `900 ${26 * s}px "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), -w / 2 + 66 * s, y + 1 * s);

        // Label
        ctx.fillStyle = '#F1F5F9';
        ctx.font = `600 ${32 * s}px "Inter", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(item, -w / 2 + 110 * s, y + 1 * s);
        ctx.restore();
      });
      break;
    }

    case 'notif-social': {
      const w = 820 * s;
      const h = 166 * s;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 34 * s;
      ctx.shadowOffsetY = 14 * s;
      roundRect(ctx, -w / 2, -h / 2, w, h, 36 * s);
      ctx.fillStyle = 'rgba(24, 28, 42, 0.94)';
      ctx.fill();
      ctx.restore();
      roundRect(ctx, -w / 2, -h / 2, w, h, 36 * s);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2.5 * s;
      ctx.stroke();

      // App icon square
      roundRect(ctx, -w / 2 + 30 * s, -48 * s, 96 * s, 96 * s, 24 * s);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${46 * s}px "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', -w / 2 + 78 * s, 2 * s);

      // Sender + time
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${32 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.title, -w / 2 + 150 * s, -22 * s);

      if (ov.badge) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(148,163,184,0.9)';
        ctx.font = `500 ${22 * s}px "Inter", sans-serif`;
        ctx.fillText(ov.badge, w / 2 - 36 * s, -24 * s);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
      ctx.font = `500 ${29 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.subtitle || '', -w / 2 + 150 * s, 26 * s);
      break;
    }

    case 'chat-bubble': {
      const w = 780 * s;
      const h = 190 * s;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 32 * s;
      ctx.shadowOffsetY = 12 * s;
      roundRect(ctx, -w / 2, -h / 2, w, h, 36 * s);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      // Speech tail
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 64 * s, h / 2 - 2 * s);
      ctx.lineTo(-w / 2 + 34 * s, h / 2 + 34 * s);
      ctx.lineTo(-w / 2 + 114 * s, h / 2 - 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Avatar dot
      ctx.beginPath();
      ctx.arc(-w / 2 + 68 * s, -34 * s, 24 * s, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${24 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.badge || 'Membalas komentar', -w / 2 + 108 * s, -34 * s);

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 ${36 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      const lines = wrapText(ctx, ov.title, w - 92 * s).slice(0, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, -w / 2 + 48 * s, 26 * s + idx * 42 * s));
      break;
    }

    case 'split-compare': {
      const w = 840 * s;
      const h = 230 * s;
      drawGlassCard(w, h, 32);
      const leftText = ov.items?.[0] || 'Cara Lama';
      const rightText = ov.items?.[1] || 'Cara Baru';

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${34 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.title, 0, -h / 2 + 48 * s);

      // Left box (muted red)
      roundRect(ctx, -w / 2 + 28 * s, -18 * s, w / 2 - 42 * s, 106 * s, 22 * s);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
      ctx.fillStyle = '#FDA4AF';
      ctx.font = `700 ${30 * s}px "Inter", sans-serif`;
      ctx.fillText(`✕  ${leftText}`, -w / 4 + 7 * s, 36 * s);

      // Right box (emerald/accent)
      roundRect(ctx, 14 * s, -18 * s, w / 2 - 42 * s, 106 * s, 22 * s);
      ctx.fillStyle = `${accent}29`;
      ctx.fill();
      ctx.strokeStyle = `${accent}99`;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`✓  ${rightText}`, w / 4 - 7 * s, 36 * s);
      break;
    }

    case 'callout-badge': {
      ctx.font = `800 ${40 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      const textW = ctx.measureText(ov.title).width;
      const badgeText = ov.badge || 'TIP';
      ctx.font = `900 ${26 * s}px "Inter", sans-serif`;
      const bw = ctx.measureText(badgeText).width + 34 * s;
      const w = bw + textW + 84 * s;
      const h = 96 * s;
      drawGlassCard(w, h, 48);

      roundRect(ctx, -w / 2 + 16 * s, -32 * s, bw, 64 * s, 32 * s);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = '#0A0D14';
      ctx.font = `900 ${24 * s}px "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, -w / 2 + 16 * s + bw / 2, 1 * s);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${38 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(ov.title, -w / 2 + bw + 38 * s, 1 * s);
      break;
    }

    case 'progress-bar': {
      const w = 780 * s;
      const h = 152 * s;
      drawGlassCard(w, h, 28);
      const pct = Math.max(5, Math.min(100, parseFloat(ov.subtitle || '80') || 80));
      const fillP = isThumb ? pct / 100 : easeOutCubic(clamp01(elapsed / 0.85)) * (pct / 100);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accent;
      ctx.font = `700 ${22 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.badge || 'PROGRESS', -w / 2 + 38 * s, -36 * s);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${26 * s}px "JetBrains Mono", monospace`;
      ctx.fillText(`${Math.round(fillP * 100)}%`, w / 2 - 38 * s, -36 * s);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${32 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.title, -w / 2 + 38 * s, 6 * s);

      // Bar track
      roundRect(ctx, -w / 2 + 38 * s, 38 * s, w - 76 * s, 18 * s, 9 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      roundRect(ctx, -w / 2 + 38 * s, 38 * s, (w - 76 * s) * fillP, 18 * s, 9 * s);
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case 'lower-third': {
      const w = 680 * s;
      const h = 132 * s;
      drawGlassCard(w, h, 22);
      roundRect(ctx, -w / 2 + 22 * s, -h / 2 + 24 * s, 10 * s, h - 48 * s, 5 * s);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${40 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.fillText(ov.title, -w / 2 + 54 * s, -16 * s);

      ctx.fillStyle = 'rgba(203,213,225,0.85)';
      ctx.font = `500 ${26 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.subtitle || '', -w / 2 + 54 * s, 28 * s);
      break;
    }

    case 'quote-box': {
      const w = 820 * s;
      const h = 230 * s;
      drawGlassCard(w, h, 32);

      if (ov.badge) {
        ctx.font = `700 ${20 * s}px "Inter", sans-serif`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ov.badge, 0, -h / 2 + 42 * s);
      }

      ctx.font = `italic 400 ${54 * s}px "Instrument Serif", Georgia, serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapText(ctx, ov.title, w - 88 * s).slice(0, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, 0, -4 * s + idx * 54 * s));

      if (ov.subtitle) {
        ctx.font = `500 ${24 * s}px "Inter", sans-serif`;
        ctx.fillStyle = 'rgba(203,213,225,0.75)';
        ctx.fillText(ov.subtitle, 0, h / 2 - 38 * s);
      }
      break;
    }

    case 'star-rating': {
      const w = 680 * s;
      const h = 200 * s;
      drawGlassCard(w, h, 32);

      // 5 animated stars
      for (let i = 0; i < 5; i++) {
        const sp = isThumb ? 1 : easeOutBack(clamp01((elapsed - i * 0.08) / 0.24));
        const sx = (i - 2) * 66 * s;
        ctx.save();
        ctx.translate(sx, -42 * s);
        ctx.scale(sp, sp);
        ctx.font = `900 ${48 * s}px "Inter", sans-serif`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 0);
        ctx.restore();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${34 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.title, 0, 24 * s);

      ctx.fillStyle = 'rgba(203,213,225,0.8)';
      ctx.font = `500 ${23 * s}px "Inter", sans-serif`;
      ctx.fillText(`${ov.badge || '5.0 / 5.0'} · ${ov.subtitle || ''}`, 0, 66 * s);
      break;
    }

    case 'big-headline': {
      // Bold tilted top headline with comic spark burst lines (oke_fix.mp4 style!)
      const drawBurst = (bx: number, by: number, dir: 1 | -1) => {
        ctx.save();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 7 * s;
        ctx.lineCap = 'round';
        const angles = [-0.55, 0, 0.55];
        angles.forEach((a, idx) => {
          const r1 = (18 + (1 - enterP) * 10) * s;
          const r2 = (idx === 1 ? 58 : 44) * s;
          const ang = dir === 1 ? a : Math.PI - a;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(ang) * r1, by + Math.sin(ang) * r1);
          ctx.lineTo(bx + Math.cos(ang) * r2, by + Math.sin(ang) * r2);
          ctx.stroke();
        });
        ctx.restore();
      };

      ctx.rotate((-2.2 * Math.PI) / 180);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let topBottomY = -36 * s;
      if (ov.badge) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 22 * s;
        ctx.shadowOffsetY = 6 * s;
        ctx.font = `900 ${86 * s}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ov.badge.toUpperCase(), 0, -56 * s);
        ctx.restore();
        topBottomY = 44 * s;
      }

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 26 * s;
      ctx.shadowOffsetY = 8 * s;
      ctx.font = `italic 900 ${112 * s}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
      const mainText = (ov.title || 'HEADLINE').toUpperCase();
      const mw = ctx.measureText(mainText).width;
      ctx.fillStyle = accent;
      ctx.fillText(mainText, 0, topBottomY);
      ctx.restore();

      // Spark burst lines flanking the headline
      drawBurst(-mw / 2 - 22 * s, topBottomY - 6 * s, -1);
      drawBurst(mw / 2 + 22 * s, topBottomY - 6 * s, 1);
      break;
    }

    case 'big-stat': {
      // Giant frameless count-up number above head (e.g., HAMPIR / 200.000)
      const cleaned = (ov.title || '200.000').replace(/\./g, '').replace(/,/g, '.');
      const parsed = parseStatNumber(cleaned);
      const useDots = /\d\.\d{3}/.test(ov.title || '');
      const countP = isThumb ? 1 : easeOutCubic(clamp01(elapsed / 0.95));
      let displayVal = ov.title;
      if (parsed) {
        const raw = parsed.num * countP;
        if (useDots) {
          displayVal = `${parsed.prefix}${Math.round(raw).toLocaleString('id-ID')}${parsed.suffix}`;
        } else {
          displayVal = `${parsed.prefix}${raw.toFixed(parsed.decimals)}${parsed.suffix}`;
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ov.badge) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.82)';
        ctx.shadowBlur = 16 * s;
        ctx.font = `700 ${34 * s}px "Inter", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ov.badge.toUpperCase(), 0, -78 * s);
        ctx.restore();
      }
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 32 * s;
      ctx.shadowOffsetY = 10 * s;
      ctx.font = `italic 900 ${154 * s}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = accent;
      ctx.fillText(displayVal, 0, 14 * s);
      ctx.restore();
      break;
    }

    case 'white-checklist': {
      // Clean light-mode floating card with staggered yellow checkmarks!
      const items = (ov.items && ov.items.length > 0 ? ov.items : ['Siapa pengirimnya?', 'Iklan apa yang muncul?', 'Akun sesuai usia?']).slice(0, 4);
      const w = 780 * s;
      const h = (118 + items.length * 76) * s;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.52)';
      ctx.shadowBlur = 40 * s;
      ctx.shadowOffsetY = 16 * s;
      roundRect(ctx, -w / 2, -h / 2, w, h, 36 * s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#334155';
      ctx.font = `800 ${26 * s}px "Inter", sans-serif`;
      ctx.fillText((ov.badge || ov.title || 'CHECKLIST').toUpperCase(), 0, -h / 2 + 52 * s);

      items.forEach((item, i) => {
        const delay = i * 0.35;
        const ip = isThumb ? 1 : easeOutBack(clamp01((elapsed - delay) / 0.28));
        const y = -h / 2 + (128 + i * 76) * s;
        ctx.save();
        ctx.globalAlpha *= isThumb ? 1 : clamp01((elapsed - delay) / 0.2);

        // Checkbox rounded square
        roundRect(ctx, -w / 2 + 44 * s, y - 24 * s, 48 * s, 48 * s, 14 * s);
        ctx.fillStyle = ip > 0.2 ? `${accent}26` : '#F1F5F9';
        ctx.fill();
        ctx.strokeStyle = ip > 0.2 ? accent : '#CBD5E1';
        ctx.lineWidth = 3 * s;
        ctx.stroke();

        // Checkmark stroke
        if (ip > 0.15) {
          ctx.save();
          ctx.translate(-w / 2 + 68 * s, y);
          ctx.scale(ip, ip);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 6 * s;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-11 * s, 1 * s);
          ctx.lineTo(-3 * s, 9 * s);
          ctx.lineTo(12 * s, -9 * s);
          ctx.stroke();
          ctx.restore();
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${34 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(item, -w / 2 + 114 * s, y + 2 * s);
        ctx.restore();
      });
      break;
    }

    case 'dual-notif': {
      // Two stacked notifications: light top card + dark glass bottom card!
      const w = 790 * s;
      const h1 = 132 * s;
      const h2 = 132 * s;
      const gap = 22 * s;
      const sender = ov.badge || 'Teman main';

      // Top Light Card
      ctx.save();
      ctx.translate(0, -h1 / 2 - gap / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 28 * s;
      ctx.shadowOffsetY = 10 * s;
      roundRect(ctx, -w / 2, -h1 / 2, w, h1, 28 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(0, -h1 / 2 - gap / 2);
      ctx.beginPath();
      ctx.arc(-w / 2 + 64 * s, 0, 34 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#F1F5F9';
      ctx.fill();
      ctx.font = `400 ${34 * s}px "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎮', -w / 2 + 64 * s, 2 * s);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 ${21 * s}px "Inter", sans-serif`;
      ctx.fillText(sender, -w / 2 + 118 * s, -22 * s);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `500 ${19 * s}px "Inter", sans-serif`;
      ctx.fillText('sekarang', w / 2 - 34 * s, -22 * s);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `800 ${34 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.fillText(ov.title || 'Mau bonus?', -w / 2 + 118 * s, 18 * s);
      ctx.restore();

      // Bottom Dark Glass Card (staggered entrance!)
      const p2 = isThumb ? 1 : easeOutBack(clamp01((elapsed - 0.25) / 0.3));
      if (p2 > 0.05) {
        ctx.save();
        ctx.globalAlpha *= clamp01((elapsed - 0.25) / 0.2 + (isThumb ? 1 : 0));
        ctx.translate(0, h2 / 2 + gap / 2 + (1 - Math.min(1, p2)) * 28 * s);
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 32 * s;
        ctx.shadowOffsetY = 12 * s;
        roundRect(ctx, -w / 2, -h2 / 2, w, h2, 28 * s);
        ctx.fillStyle = 'rgba(17, 24, 39, 0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2 * s;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
        ctx.font = `600 ${21 * s}px "Inter", sans-serif`;
        ctx.fillText(sender, -w / 2 + 44 * s, -22 * s);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
        ctx.font = `500 ${19 * s}px "Inter", sans-serif`;
        ctx.fillText('sekarang', w / 2 - 34 * s, -22 * s);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${32 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(ov.subtitle || 'Aku kirim link-nya, ya.', -w / 2 + 44 * s, 18 * s);
        ctx.restore();
      }
      break;
    }

    case 'editorial-lt': {
      // Minimal transparent left vertical bar nameplate (| Meutya Hafid · Menteri...)
      const w = 680 * s;
      const h = 110 * s;
      const grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      grad.addColorStop(0, 'rgba(9, 11, 18, 0.78)');
      grad.addColorStop(1, 'rgba(9, 11, 18, 0)');
      roundRect(ctx, -w / 2, -h / 2, w, h, 14 * s);
      ctx.fillStyle = grad;
      ctx.fill();

      roundRect(ctx, -w / 2, -h / 2 + 16 * s, 8 * s, h - 32 * s, 4 * s);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${36 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      ctx.fillText(ov.title, -w / 2 + 28 * s, -16 * s);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = `500 ${24 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.subtitle || '', -w / 2 + 28 * s, 24 * s);
      break;
    }

    case 'polaroid-pin': {
      // 3 tilted polaroid cards pinned with red pushpins!
      const labels = ov.items && ov.items.length > 0 ? ov.items.slice(0, 3) : ['Cuplikan 1', 'Cuplikan 2', 'Cuplikan 3'];
      const angles = [-7, 2, 6];
      const offsets = [-255, 0, 255];
      const cw = 260 * s;
      const ch = 290 * s;
      const bgColors = ['#1E293B', '#312E81', '#14532D'];

      labels.forEach((lbl, i) => {
        const delay = i * 0.14;
        const p = isThumb ? 1 : easeOutBack(clamp01((elapsed - delay) / 0.3));
        if (p <= 0.02) return;
        const imgUrl = ov.imageUrls?.[i];
        const img = imgUrl ? getOverlayImage(imgUrl) : null;

        ctx.save();
        ctx.translate(offsets[i] * s, (i === 1 ? -14 : 10) * s);
        ctx.rotate((angles[i] * Math.PI) / 180);
        ctx.scale(p, p);

        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 24 * s;
        ctx.shadowOffsetY = 12 * s;
        roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 22 * s);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.shadowBlur = 0;

        // Inner image area
        const pad = 16 * s;
        roundRect(ctx, -cw / 2 + pad, -ch / 2 + pad, cw - pad * 2, ch - pad * 2 - 44 * s, 14 * s);
        ctx.fillStyle = bgColors[i % bgColors.length];
        ctx.fill();
        if (img) {
          ctx.save();
          ctx.clip();
          ctx.drawImage(img, -cw / 2 + pad, -ch / 2 + pad, cw - pad * 2, ch - pad * 2 - 44 * s);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.font = `700 ${26 * s}px "Inter", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`📷`, 0, -34 * s);
          ctx.font = `600 ${20 * s}px "Inter", sans-serif`;
          ctx.fillText(lbl, 0, 12 * s);
        }

        // Caption strip at bottom of polaroid
        ctx.fillStyle = '#334155';
        ctx.font = `700 ${20 * s}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl.slice(0, 16), 0, ch / 2 - 26 * s);

        // Red pushpin dot at top center
        ctx.beginPath();
        ctx.arc(0, -ch / 2 + 6 * s, 16 * s, 0, Math.PI * 2);
        ctx.fillStyle = accent || '#EF4444';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-4 * s, -ch / 2 + 2 * s, 5 * s, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fill();

        ctx.restore();
      });
      break;
    }

    case 'icon-burst': {
      // Crisp white circular badge + bold symbol/emoji + golden spark rays!
      const r = 92 * s;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 28 * s;
      ctx.shadowOffsetY = 12 * s;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${86 * s}px "Inter", sans-serif`;
      ctx.fillText(ov.badge || '🎮', 0, 4 * s);

      // Right-side accent badge / question mark with spark rays
      if (ov.title) {
        ctx.save();
        ctx.font = `italic 900 ${112 * s}px "Montserrat", sans-serif`;
        ctx.fillStyle = accent;
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = 18 * s;
        ctx.fillText(ov.title, r + 64 * s, 4 * s);
        ctx.restore();
      }
      // Subtle burst rays left
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6 * s;
      ctx.lineCap = 'round';
      [-0.5, 0, 0.5].forEach((a) => {
        const ang = Math.PI - a;
        ctx.beginPath();
        ctx.moveTo(-r - 16 * s + Math.cos(ang) * 6 * s, Math.sin(ang) * 16 * s);
        ctx.lineTo(-r - 16 * s + Math.cos(ang) * 40 * s, Math.sin(ang) * 44 * s);
        ctx.stroke();
      });
      ctx.restore();
      break;
    }

    case 'outro-card': {
      // Full-screen editorial closing card (Temani anak main. / Cek bareng. + brush underline)
      ctx.restore(); // draw full-canvas backdrop directly without transform offset
      ctx.save();
      const fade = isThumb ? 1 : clamp01(enterP * 1.6) * exitP * (ov.opacity ?? 1);
      ctx.globalAlpha = fade;

      const bg = ctx.createLinearGradient(0, 0, 0, canvasHeight);
      bg.addColorStop(0, '#0B1220');
      bg.addColorStop(0.55, '#0F172A');
      bg.addColorStop(1, '#111827');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Center framed square badge
      const sq = 380 * s;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 40 * s;
      roundRect(ctx, canvasWidth / 2 - sq / 2, canvasHeight * 0.34 - sq / 2, sq, sq, 38 * s);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 8 * s;
      ctx.stroke();
      const heroImg = ov.imageUrl ? getOverlayImage(ov.imageUrl) : null;
      if (heroImg) {
        ctx.clip();
        ctx.drawImage(heroImg, canvasWidth / 2 - sq / 2, canvasHeight * 0.34 - sq / 2, sq, sq);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = `700 ${86 * s}px "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', canvasWidth / 2, canvasHeight * 0.34);
      }
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ov.badge) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${50 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(ov.badge, canvasWidth / 2, canvasHeight * 0.56);
      }

      const bigTitle = ov.title || 'Cek bareng.';
      ctx.font = `italic 900 ${96 * s}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
      const tw = ctx.measureText(bigTitle).width;
      ctx.fillStyle = accent;
      ctx.fillText(bigTitle, canvasWidth / 2, canvasHeight * 0.635);

      // Curved brush underline
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(canvasWidth / 2 - tw / 2, canvasHeight * 0.678);
      ctx.quadraticCurveTo(canvasWidth / 2, canvasHeight * 0.662, canvasWidth / 2 + tw / 2, canvasHeight * 0.672);
      ctx.stroke();

      if (ov.subtitle) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
        ctx.font = `500 ${26 * s}px "Inter", sans-serif`;
        ctx.fillText(ov.subtitle, canvasWidth / 2, canvasHeight * 0.88);
      }
      break;
    }

    case 'cta-pill':
    default: {
      const pulse = isThumb ? 1 : 1 + Math.sin(elapsed * 5.2) * 0.03;
      ctx.scale(pulse, pulse);
      ctx.font = `800 ${36 * s}px "Plus Jakarta Sans", "Inter", sans-serif`;
      const tw = ctx.measureText(ov.title).width;
      const w = Math.max(460 * s, tw + 110 * s);
      const h = 104 * s;

      ctx.save();
      ctx.shadowColor = `${accent}99`;
      ctx.shadowBlur = 32 * s;
      roundRect(ctx, -w / 2, -h / 2, w, h, 52 * s);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#07100D';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ov.title}  →`, 0, 1 * s);
      break;
    }
  }

  ctx.restore();
}
