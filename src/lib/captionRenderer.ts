import type { CaptionCue, CaptionTemplateStyle, CaptionWord } from '../types.ts';

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function clamp01(t: number) {
  return Math.max(0, Math.min(1, t));
}

function formatFontString(family: string, weight: number, size: number, italic: boolean) {
  const stylePart = italic ? 'italic ' : '';
  const quoted = family.includes(' ') && !family.startsWith('"') ? `"${family}"` : family;
  return `${stylePart}${weight} ${size}px ${quoted}, sans-serif`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface PositionedToken {
  word: CaptionWord;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  font: string;
  isHi: boolean;
  isActive: boolean;
  isSpoken: boolean;
}

export function getActiveCueAtTime(cues: CaptionCue[], time: number): CaptionCue | null {
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (time >= c.start && time <= c.end) return c;
  }
  return null;
}

export function getActiveWordIndex(cue: CaptionCue, time: number): number {
  for (let i = 0; i < cue.words.length; i++) {
    const w = cue.words[i];
    if (time >= w.start && time <= w.end) return i;
  }
  // If between words inside cue, stick to last spoken word
  let last = 0;
  for (let i = 0; i < cue.words.length; i++) {
    if (time >= cue.words[i].start) last = i;
  }
  return last;
}

function getMotionTransform(
  motion: CaptionTemplateStyle['motion'],
  progress: number,
  exitProgress: number
): { alpha: number; scale: number; translateY: number; blurPx: number } {
  const p = clamp01(progress);
  const e = clamp01(exitProgress);
  const exitAlpha = e < 1 ? 1 : 1;

  if (motion === 'none') {
    return { alpha: 1, scale: 1, translateY: 0, blurPx: 0 };
  }
  if (motion === 'pop') {
    const s = p < 1 ? 0.68 + 0.32 * easeOutBack(p) : 1;
    return { alpha: Math.min(1, p * 2.4) * exitAlpha, scale: s, translateY: (1 - easeOutCubic(p)) * 18, blurPx: 0 };
  }
  if (motion === 'slide-up') {
    const ease = easeOutCubic(p);
    return { alpha: Math.min(1, p * 1.8) * exitAlpha, scale: 0.96 + 0.04 * ease, translateY: (1 - ease) * 48, blurPx: 0 };
  }
  if (motion === 'blur-in') {
    const ease = easeOutCubic(p);
    return { alpha: ease * exitAlpha, scale: 0.94 + 0.06 * ease, translateY: (1 - ease) * 14, blurPx: (1 - ease) * 12 };
  }
  if (motion === 'bounce') {
    const s = p < 1 ? 0.55 + 0.45 * easeOutBack(p) : 1;
    return { alpha: Math.min(1, p * 2.6) * exitAlpha, scale: s, translateY: (1 - easeOutBack(p)) * 28, blurPx: 0 };
  }
  if (motion === 'word-drop') {
    const ease = easeOutCubic(p);
    return { alpha: Math.min(1, p * 2.2) * exitAlpha, scale: 1.18 - 0.18 * ease, translateY: -(1 - ease) * 32, blurPx: (1 - ease) * 4 };
  }
  if (motion === 'karaoke') {
    const ease = easeOutCubic(p);
    return { alpha: Math.min(1, p * 2.0) * exitAlpha, scale: 0.92 + 0.08 * ease, translateY: (1 - ease) * 16, blurPx: 0 };
  }
  // fade-scale
  const ease = easeOutCubic(p);
  return { alpha: ease * exitAlpha, scale: 0.92 + 0.08 * ease, translateY: (1 - ease) * 10, blurPx: 0 };
}

/**
 * Shared Canvas 2D WYSIWYG renderer for RupaKata captions.
 * Uses virtual 1080x1920 coordinates scaled uniformly to the target canvas.
 */
export function renderCaptionToCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  cue: CaptionCue | null,
  style: CaptionTemplateStyle,
  time: number,
  options: { clear?: boolean; isPreviewThumb?: boolean } = {}
) {
  if (options.clear !== false) {
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  }
  if (!cue || cue.words.length === 0) return;

  const scale = canvasWidth / 1080;
  const centerX = canvasWidth / 2 + style.xOffset * scale;
  const centerY = (canvasHeight * style.yPercent) / 100;
  const maxWidth = (canvasWidth * style.maxWidthPercent) / 100;
  const baseFontSize = style.fontSize * scale;
  const hiFontSize = baseFontSize * style.highlightScale;
  const motionDur = Math.max(0.06, style.motionDuration || 0.18);
  const cueProgress = clamp01((time - cue.start) / motionDur);
  const exitProgress = clamp01((cue.end - time) / 0.1);
  const activeIdx = getActiveWordIndex(cue, time);

  const transform = options.isPreviewThumb
    ? { alpha: 1, scale: 1, translateY: 0, blurPx: 0 }
    : getMotionTransform(style.motion, cueProgress, exitProgress);

  // Fade out slightly in last 80ms of cue
  const tailAlpha = options.isPreviewThumb ? 1 : Math.min(1, exitProgress * 1.15);

  ctx.save();
  ctx.translate(centerX, centerY + transform.translateY * scale);
  ctx.scale(transform.scale, transform.scale);
  ctx.globalAlpha = transform.alpha * tailAlpha;
  if (transform.blurPx > 0.25 && typeof ctx.filter === 'string') {
    ctx.filter = `blur(${(transform.blurPx * scale).toFixed(2)}px)`;
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const makeWordDisplay = (raw: string) => (style.uppercase ? raw.toUpperCase() : raw);

  // Ensure at least one highlight exists in stacked-editorial if none toggled
  const words = cue.words;
  let hiIdx = words.findIndex((w) => w.isHighlight);
  if (hiIdx === -1 && (style.layout === 'stacked-editorial' || style.layout === 'two-line-hero')) {
    hiIdx = words.length > 1 ? Math.floor(words.length / 2) : 0;
  }

  const drawTextToken = (token: PositionedToken) => {
    ctx.save();
    ctx.font = token.font;

    // Letter spacing if supported
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(style.letterSpacing * token.fontSize).toFixed(2)}px`;
    }

    // Highlight word pill background (SaaS Pill style)
    if (style.backgroundPill?.highlightPillColor && (token.isHi || (style.motion === 'karaoke' && token.isActive))) {
      const px = style.backgroundPill.paddingX * scale * 0.55;
      const py = style.backgroundPill.paddingY * scale * 0.45;
      ctx.fillStyle = style.backgroundPill.highlightPillColor;
      drawRoundedRect(ctx, token.x - token.w / 2 - px, token.y - token.h / 2 - py, token.w + px * 2, token.h + py * 2, style.backgroundPill.borderRadius * scale * 0.7);
      ctx.fill();
    }

    // Subtle karaoke active bounce
    if (!options.isPreviewThumb && style.motion === 'karaoke' && token.isActive) {
      const wStart = token.word.start;
      const wp = clamp01((time - wStart) / 0.14);
      const pop = 1 + Math.sin(wp * Math.PI) * 0.12;
      ctx.translate(token.x, token.y);
      ctx.scale(pop, pop);
      ctx.translate(-token.x, -token.y);
    }

    // Glow pass
    if (style.glowColor && style.glowBlur && (token.isHi || token.isActive)) {
      ctx.save();
      ctx.shadowColor = style.glowColor;
      ctx.shadowBlur = style.glowBlur * scale;
      ctx.fillStyle = style.highlightColor;
      ctx.fillText(token.text, token.x, token.y);
      ctx.restore();
    }

    // Drop shadow setup
    if (style.shadowColor && style.shadowBlur) {
      ctx.shadowColor = style.shadowColor;
      ctx.shadowBlur = style.shadowBlur * scale;
      ctx.shadowOffsetY = 5 * scale;
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }

    // Stroke
    if (style.strokeColor && style.strokeWidth && style.strokeWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = style.strokeWidth * scale;
      ctx.strokeText(token.text, token.x, token.y);
    }

    // Fill (gradient or solid)
    if (token.isHi || (style.motion === 'karaoke' && token.isActive)) {
      if (style.highlightGradientEnd) {
        const grad = ctx.createLinearGradient(token.x - token.w / 2, token.y, token.x + token.w / 2, token.y);
        grad.addColorStop(0, style.highlightColor);
        grad.addColorStop(1, style.highlightGradientEnd);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = style.highlightColor;
      }
    } else if (style.inactiveWordColor && !token.isSpoken && style.motion === 'karaoke') {
      ctx.fillStyle = style.inactiveWordColor;
    } else {
      ctx.fillStyle = style.baseColor;
    }

    ctx.fillText(token.text, token.x, token.y);

    // Optional hand-drawn curved brush underline beneath highlight word (Editorial Brush / Docu Cite!)
    if (token.isHi && style.highlightUnderline && style.highlightUnderline !== 'none') {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = style.highlightColor;
      ctx.lineCap = 'round';
      const uw = token.w * 1.02;
      const uy = token.y + token.fontSize * 0.48;
      if (style.highlightUnderline === 'brush') {
        ctx.lineWidth = Math.max(4, token.fontSize * 0.085);
        ctx.beginPath();
        ctx.moveTo(token.x - uw / 2, uy + 2 * scale);
        ctx.quadraticCurveTo(token.x, uy - 7 * scale, token.x + uw / 2, uy - 2 * scale);
        ctx.stroke();
      } else {
        ctx.lineWidth = Math.max(2, token.fontSize * 0.045);
        ctx.beginPath();
        ctx.moveTo(token.x - uw / 2, uy);
        ctx.lineTo(token.x + uw / 2, uy);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  };

  // --- LAYOUT: single-word (Per Kata) ---
  if (style.layout === 'single-word') {
    const w = words[activeIdx] || words[0];
    const text = makeWordDisplay(w.text);
    const isHi = Boolean(w.isHighlight);
    const fSize = isHi ? hiFontSize : baseFontSize;
    const font = formatFontString(
      isHi ? style.highlightFont : style.baseFont,
      isHi ? style.highlightWeight : style.baseWeight,
      fSize,
      isHi ? style.highlightItalic : style.baseItalic
    );
    ctx.font = font;
    const metrics = ctx.measureText(text);
    const wStart = w.start;
    const wp = clamp01((time - wStart) / Math.max(0.06, motionDur));
    const wt = options.isPreviewThumb ? { alpha: 1, scale: 1, translateY: 0, blurPx: 0 } : getMotionTransform(style.motion, wp, 1);

    ctx.save();
    ctx.translate(0, wt.translateY * scale);
    ctx.scale(wt.scale, wt.scale);
    ctx.globalAlpha = wt.alpha;
    drawTextToken({
      word: w,
      text,
      x: 0,
      y: 0,
      w: metrics.width,
      h: fSize,
      fontSize: fSize,
      font,
      isHi,
      isActive: true,
      isSpoken: true,
    });
    ctx.restore();
    ctx.restore();
    return;
  }

  // --- LAYOUT: stacked-editorial (Klipin Panggung / Perak / Aurora / Tenang look!) ---
  if (style.layout === 'stacked-editorial') {
    const beforeWords = words.slice(0, hiIdx);
    const hiWord = words[hiIdx];
    const afterWords = words.slice(hiIdx + 1);

    const rows: Array<{ text: string; isHi: boolean; word: CaptionWord; isActive: boolean; isSpoken: boolean }> = [];
    if (beforeWords.length > 0) {
      rows.push({
        text: makeWordDisplay(beforeWords.map((w) => w.text).join(' ')),
        isHi: false,
        word: beforeWords[0],
        isActive: activeIdx < hiIdx,
        isSpoken: true,
      });
    }
    if (hiWord) {
      rows.push({
        text: makeWordDisplay(hiWord.text),
        isHi: true,
        word: hiWord,
        isActive: activeIdx === hiIdx,
        isSpoken: activeIdx >= hiIdx,
      });
    }
    if (afterWords.length > 0) {
      rows.push({
        text: makeWordDisplay(afterWords.map((w) => w.text).join(' ')),
        isHi: false,
        word: afterWords[0],
        isActive: activeIdx > hiIdx,
        isSpoken: activeIdx >= hiIdx + 1,
      });
    }

    const rowData = rows.map((row) => {
      const fSize = row.isHi ? hiFontSize : baseFontSize;
      const font = formatFontString(
        row.isHi ? style.highlightFont : style.baseFont,
        row.isHi ? style.highlightWeight : style.baseWeight,
        fSize,
        row.isHi ? style.highlightItalic : style.baseItalic
      );
      ctx.font = font;
      let width = ctx.measureText(row.text).width;
      // Fit very long highlight word inside maxWidth
      let adjustedSize = fSize;
      let adjustedFont = font;
      if (width > maxWidth && width > 0) {
        const ratio = maxWidth / width;
        adjustedSize = Math.max(20 * scale, fSize * ratio);
        adjustedFont = formatFontString(
          row.isHi ? style.highlightFont : style.baseFont,
          row.isHi ? style.highlightWeight : style.baseWeight,
          adjustedSize,
          row.isHi ? style.highlightItalic : style.baseItalic
        );
        ctx.font = adjustedFont;
        width = ctx.measureText(row.text).width;
      }
      return { ...row, fontSize: adjustedSize, font, width, height: adjustedSize * style.lineHeight };
    });

    const totalH = rowData.reduce((acc, r) => acc + r.height, 0);
    let cursorY = -totalH / 2;

    rowData.forEach((r) => {
      const y = cursorY + r.height / 2;
      drawTextToken({
        word: r.word,
        text: r.text,
        x: 0,
        y,
        w: r.width,
        h: r.fontSize,
        fontSize: r.fontSize,
        font: r.font,
        isHi: r.isHi,
        isActive: r.isActive,
        isSpoken: r.isSpoken,
      });
      cursorY += r.height;
    });

    // Optional tiny source footer citation line beneath stacked editorial captions
    if (style.footerNote?.trim()) {
      ctx.save();
      ctx.font = `500 ${Math.max(12, 24 * scale)}px "Inter", sans-serif`;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 10 * scale;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(style.footerNote.trim(), 0, cursorY + 14 * scale);
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  // --- LAYOUT: two-line-hero ---
  if (style.layout === 'two-line-hero') {
    const splitAt = Math.max(1, Math.ceil(words.length / 2));
    const line1 = words.slice(0, splitAt);
    const line2 = words.slice(splitAt);
    const lines = [line1, line2].filter((l) => l.length > 0);

    const rowData = lines.map((lineWords, li) => {
      const isHi = li === 1 || lineWords.some((w) => w.isHighlight);
      const text = makeWordDisplay(lineWords.map((w) => w.text).join(' '));
      let fSize = isHi ? hiFontSize : baseFontSize;
      let font = formatFontString(
        isHi ? style.highlightFont : style.baseFont,
        isHi ? style.highlightWeight : style.baseWeight,
        fSize,
        isHi ? style.highlightItalic : style.baseItalic
      );
      ctx.font = font;
      let width = ctx.measureText(text).width;
      if (width > maxWidth && width > 0) {
        fSize = Math.max(20 * scale, fSize * (maxWidth / width));
        font = formatFontString(
          isHi ? style.highlightFont : style.baseFont,
          isHi ? style.highlightWeight : style.baseWeight,
          fSize,
          isHi ? style.highlightItalic : style.baseItalic
        );
        ctx.font = font;
        width = ctx.measureText(text).width;
      }
      return { text, isHi, fontSize: fSize, font, width, height: fSize * style.lineHeight, word: lineWords[0] };
    });

    const totalH = rowData.reduce((acc, r) => acc + r.height, 0);
    let cursorY = -totalH / 2;
    rowData.forEach((r) => {
      drawTextToken({
        word: r.word,
        text: r.text,
        x: 0,
        y: cursorY + r.height / 2,
        w: r.width,
        h: r.fontSize,
        fontSize: r.fontSize,
        font: r.font,
        isHi: r.isHi,
        isActive: true,
        isSpoken: true,
      });
      cursorY += r.height;
    });
    ctx.restore();
    return;
  }

  // --- LAYOUT: inline (wrapping word flow with optional background pill) ---
  const measured = words.map((w, i) => {
    const isHi = Boolean(w.isHighlight);
    const fSize = isHi ? hiFontSize : baseFontSize;
    const font = formatFontString(
      isHi ? style.highlightFont : style.baseFont,
      isHi ? style.highlightWeight : style.baseWeight,
      fSize,
      isHi ? style.highlightItalic : style.baseItalic
    );
    ctx.font = font;
    const text = makeWordDisplay(w.text);
    const width = ctx.measureText(text).width;
    const spaceW = ctx.measureText(' ').width * 1.15;
    return { word: w, text, isHi, fontSize: fSize, font, width, spaceW, idx: i };
  });

  // Word wrap into lines
  const lines: Array<typeof measured> = [];
  let currentLine: typeof measured = [];
  let currentW = 0;

  for (const item of measured) {
    const needed = currentLine.length > 0 ? currentW + item.spaceW + item.width : item.width;
    if (currentLine.length > 0 && needed > maxWidth) {
      lines.push(currentLine);
      currentLine = [item];
      currentW = item.width;
    } else {
      currentLine.push(item);
      currentW = needed;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  const lineHeights = lines.map(
    (line) => Math.max(...line.map((item) => item.fontSize)) * style.lineHeight
  );
  const totalH = lineHeights.reduce((a, b) => a + b, 0);
  const lineWidths = lines.map((line) =>
    line.reduce((acc, item, i) => acc + item.width + (i > 0 ? item.spaceW : 0), 0)
  );
  const maxLineW = Math.max(...lineWidths, 0);

  // Outer pill container if configured
  if (style.backgroundPill && !style.backgroundPill.highlightPillColor) {
    const px = style.backgroundPill.paddingX * scale;
    const py = style.backgroundPill.paddingY * scale;
    ctx.save();
    ctx.fillStyle = style.backgroundPill.color;
    drawRoundedRect(ctx, -maxLineW / 2 - px, -totalH / 2 - py, maxLineW + px * 2, totalH + py * 2, style.backgroundPill.borderRadius * scale);
    ctx.fill();
    if (style.backgroundPill.borderColor) {
      ctx.strokeStyle = style.backgroundPill.borderColor;
      ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  let cursorY = -totalH / 2;
  lines.forEach((line, li) => {
    const lw = lineWidths[li];
    const lh = lineHeights[li];
    let cursorX = -lw / 2;
    const y = cursorY + lh / 2;

    line.forEach((item, ii) => {
      if (ii > 0) cursorX += item.spaceW;
      const tokenX = cursorX + item.width / 2;
      drawTextToken({
        word: item.word,
        text: item.text,
        x: tokenX,
        y,
        w: item.width,
        h: item.fontSize,
        fontSize: item.fontSize,
        font: item.font,
        isHi: item.isHi,
        isActive: item.idx === activeIdx,
        isSpoken: item.idx <= activeIdx,
      });
      cursorX += item.width;
    });
    cursorY += lh;
  });

  ctx.restore();
}
