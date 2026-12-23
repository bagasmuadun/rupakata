import { v4 as uuidv4 } from 'uuid';
import type { CameraKeyframe, CaptionCue, OverlayItem } from '../types.ts';

export interface AutoDirectorSuggestion {
  id: string;
  selected: boolean;
  reason: string;
  overlay: OverlayItem;
}

const STAT_REGEX =
  /((?:\+|Rp\s?|US?\$)?\d+(?:[.,]\d+)?\s*(?:%|jt|juta|rb|ribu|k|m|x|kali|menit|jam|hari|bulan|tahun|detik|s)\b)/i;

const SEQUENCE_REGEX =
  /\b(pertama|kedua|ketiga|keempat|first|second|third|langkah|step|poin|tips?)\b/i;

const COMPARE_REGEX = /\b(dibanding|daripada|versus|vs\.?|bedanya|lama|baru)\b/i;

const SOCIAL_REGEX = /\b(dm|order|rating|review|bintang|testimoni|komen|komentar|tanya)\b/i;

const CTA_REGEX = /\b(follow|save|simpan|link|bio|cek|share|bagikan|subscribe|klik)\b/i;

function truncateWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ');
}

/**
 * Analyze Whisper transcript cues locally (offline, Rp 0) and propose
 * smart UGC motion graphic placements & optional camera punch-in keyframes!
 */
export function analyzeTranscriptForDirector(
  captions: CaptionCue[],
  totalDuration: number,
  accentColor = '#6B86FF',
  brandHandle = '@bagasstudio.lab'
): {
  suggestions: AutoDirectorSuggestion[];
  suggestedKeyframes: CameraKeyframe[];
} {
  const suggestions: AutoDirectorSuggestion[] = [];
  const suggestedKeyframes: CameraKeyframe[] = [];

  if (captions.length === 0 || totalDuration <= 0.5) {
    return { suggestions, suggestedKeyframes };
  }

  const usedRanges: Array<{ start: number; end: number; track: 1 | 2 }> = [];
  const isTrackFree = (start: number, dur: number, track: 1 | 2) =>
    !usedRanges.some(
      (r) => r.track === track && !(start + dur <= r.start + 0.1 || start >= r.end - 0.1)
    );
  const reserve = (start: number, dur: number, track: 1 | 2) =>
    usedRanges.push({ start, end: start + dur, track });

  // 1. Hook Card (0.15s opening)
  const hookText = captions
    .slice(0, 2)
    .map((c) => c.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hookDur = Math.min(2.8, Math.max(1.8, totalDuration * 0.25));
  reserve(0.1, hookDur, 1);
  suggestions.push({
    id: uuidv4().slice(0, 8),
    selected: true,
    reason: 'Pembuka (Hook 3 detik awal)',
    overlay: {
      id: uuidv4().slice(0, 8),
      track: 1,
      kind: 'motion-graphic',
      templateId: 'hook-card',
      badge: 'HOOK',
      title: truncateWords(hookText, 6) || 'Poin Penting Hari Ini',
      subtitle: 'Tonton sampai selesai',
      accentColor,
      start: 0.1,
      duration: round2(hookDur),
      xPercent: 50,
      yPercent: 24,
      scale: 0.96,
      opacity: 1,
    },
  });

  // Track sequence items for a combined List Poin 1-2-3 card
  const sequenceItems: string[] = [];
  let firstSeqStart = -1;

  // 2. Scan every cue for numbers, compare, social proof, sequence
  for (let i = 0; i < captions.length; i++) {
    const cue = captions[i];
    const text = cue.text.trim();

    // Stat Counter for numbers / percentages / currency / time
    const statMatch = text.match(STAT_REGEX);
    if (statMatch && suggestions.filter((s) => s.overlay.templateId === 'stat-counter').length < 3) {
      const dur = 2.6;
      const track: 1 | 2 = isTrackFree(cue.start, dur, 2) ? 2 : 1;
      if (isTrackFree(cue.start, dur, track)) {
        reserve(cue.start, dur, track);
        suggestions.push({
          id: uuidv4().slice(0, 8),
          selected: true,
          reason: `Angka terdeteksi: "${statMatch[1]}"`,
          overlay: {
            id: uuidv4().slice(0, 8),
            track,
            kind: 'motion-graphic',
            templateId: 'stat-counter',
            badge: 'DATA / ANGKA',
            title: statMatch[1].trim(),
            subtitle: truncateWords(text, 5),
            accentColor: '#34D399',
            start: round2(cue.start),
            duration: dur,
            xPercent: 50,
            yPercent: 22,
            scale: 0.95,
            opacity: 1,
          },
        });
        suggestedKeyframes.push({
          id: uuidv4().slice(0, 8),
          time: round2(cue.start),
          zoom: 1.32,
          panX: 0,
          panY: 0,
          rotation: 0,
          easing: 'snappy',
          label: `Punch: ${statMatch[1].trim()}`,
        });
        continue;
      }
    }

    // Sequence collection for List Poin 1-2-3
    if (SEQUENCE_REGEX.test(text) && sequenceItems.length < 3) {
      if (firstSeqStart < 0) firstSeqStart = cue.start;
      const nextCue = captions[i + 1];
      const combined = nextCue ? `${text} ${nextCue.text}` : text;
      sequenceItems.push(truncateWords(combined, 4));
      continue;
    }

    // Split Compare
    if (
      COMPARE_REGEX.test(text) &&
      suggestions.filter((s) => s.overlay.templateId === 'split-compare').length < 1
    ) {
      const dur = 3.0;
      const track: 1 | 2 = isTrackFree(cue.start, dur, 1) ? 1 : 2;
      if (isTrackFree(cue.start, dur, track)) {
        reserve(cue.start, dur, track);
        suggestions.push({
          id: uuidv4().slice(0, 8),
          selected: true,
          reason: `Perbandingan terdeteksi di "${truncateWords(text, 4)}"`,
          overlay: {
            id: uuidv4().slice(0, 8),
            track,
            kind: 'motion-graphic',
            templateId: 'split-compare',
            badge: 'PERBANDINGAN',
            title: 'Lama vs Baru',
            items: ['Cara manual', 'Lebih cepat'],
            accentColor: '#38BDF8',
            start: round2(cue.start),
            duration: dur,
            xPercent: 50,
            yPercent: 25,
            scale: 0.96,
            opacity: 1,
          },
        });
        continue;
      }
    }

    // Social Proof (Notif Social / Star Rating)
    if (
      SOCIAL_REGEX.test(text) &&
      suggestions.filter(
        (s) => s.overlay.templateId === 'notif-social' || s.overlay.templateId === 'star-rating'
      ).length < 1
    ) {
      const dur = 2.8;
      const isRating = /rating|review|bintang|testimoni/i.test(text);
      const track: 1 | 2 = isTrackFree(cue.start, dur, 2) ? 2 : 1;
      if (isTrackFree(cue.start, dur, track)) {
        reserve(cue.start, dur, track);
        suggestions.push({
          id: uuidv4().slice(0, 8),
          selected: true,
          reason: isRating ? 'Social proof / review terdeteksi' : 'Interaksi DM / komen terdeteksi',
          overlay: isRating
            ? {
                id: uuidv4().slice(0, 8),
                track,
                kind: 'motion-graphic',
                templateId: 'star-rating',
                badge: '5.0 / 5.0',
                title: 'Recommended Banget',
                subtitle: 'Review audiens',
                accentColor: '#FBBF24',
                start: round2(cue.start),
                duration: dur,
                xPercent: 50,
                yPercent: 22,
                scale: 0.94,
                opacity: 1,
              }
            : {
                id: uuidv4().slice(0, 8),
                track,
                kind: 'motion-graphic',
                templateId: 'notif-social',
                badge: 'BARU SAJA',
                title: 'Notifikasi Masuk',
                subtitle: truncateWords(text, 6),
                accentColor: '#60A5FA',
                start: round2(cue.start),
                duration: dur,
                xPercent: 50,
                yPercent: 19,
                scale: 0.95,
                opacity: 1,
              },
        });
      }
    }
  }

  // Push List Poin 1-2-3 if sequence words found
  if (sequenceItems.length >= 2 && firstSeqStart >= 0) {
    const dur = 3.5;
    const track: 1 | 2 = isTrackFree(firstSeqStart, dur, 1) ? 1 : 2;
    if (isTrackFree(firstSeqStart, dur, track)) {
      reserve(firstSeqStart, dur, track);
      suggestions.push({
        id: uuidv4().slice(0, 8),
        selected: true,
        reason: `${sequenceItems.length} poin berurutan terdeteksi`,
        overlay: {
          id: uuidv4().slice(0, 8),
          track,
          kind: 'motion-graphic',
          templateId: 'list-poin',
          badge: 'RINGKASAN POIN',
          title: 'Langkah Utama',
          items: sequenceItems,
          accentColor: '#F5C451',
          start: round2(firstSeqStart),
          duration: dur,
          xPercent: 50,
          yPercent: 26,
          scale: 0.95,
          opacity: 1,
        },
      });
    }
  }

  // 3. CTA Pill near the end (or wherever CTA keyword appears)
  const ctaCue = [...captions].reverse().find((c) => CTA_REGEX.test(c.text));
  const ctaStart = ctaCue
    ? Math.min(totalDuration - 1.5, ctaCue.start)
    : Math.max(hookDur + 0.5, totalDuration - 2.6);
  const ctaDur = Math.min(2.6, Math.max(1.2, totalDuration - ctaStart));
  if (totalDuration > 3.2 && ctaStart > 1.2) {
    suggestions.push({
      id: uuidv4().slice(0, 8),
      selected: true,
      reason: ctaCue ? `Ajakan (CTA) terdeteksi: "${truncateWords(ctaCue.text, 4)}"` : 'Penutup video (CTA)',
      overlay: {
        id: uuidv4().slice(0, 8),
        track: 2,
        kind: 'motion-graphic',
        templateId: 'cta-pill',
        badge: 'AKSI',
        title: ctaCue ? 'Cek Selengkapnya Sekarang' : 'Save & Follow untuk Tips Lain',
        subtitle: brandHandle,
        accentColor: '#34D399',
        start: round2(ctaStart),
        duration: round2(ctaDur),
        xPercent: 50,
        yPercent: 82,
        scale: 0.94,
        opacity: 1,
      },
    });
  }

  // Add gentle baseline start/end camera keyframes if suggestions produced punches
  if (suggestedKeyframes.length > 0) {
    suggestedKeyframes.unshift({
      id: uuidv4().slice(0, 8),
      time: 0,
      zoom: 1,
      panX: 0,
      panY: 0,
      rotation: 0,
      easing: 'smooth',
      label: 'Wide Awal',
    });
    const lastT = suggestedKeyframes[suggestedKeyframes.length - 1].time;
    if (lastT + 1.5 < totalDuration) {
      suggestedKeyframes.push({
        id: uuidv4().slice(0, 8),
        time: round2(lastT + 1.3),
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        easing: 'cinema',
        label: 'Kembali Wide',
      });
    }
  }

  return {
    suggestions: suggestions.sort((a, b) => a.overlay.start - b.overlay.start),
    suggestedKeyframes,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
