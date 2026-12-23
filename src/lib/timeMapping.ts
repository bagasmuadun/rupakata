import { v4 as uuidv4 } from 'uuid';
import type { AutoSfxSettings, CaptionCue, SfxAsset, SfxEvent, TimelineClip } from '../types.ts';

export function getClipTimelineDuration(clip: TimelineClip): number {
  const speed = Math.max(0.25, clip.speed || 1);
  return Math.max(0, (clip.sourceEnd - clip.sourceStart) / speed);
}

export function getTotalTimelineDuration(clips: TimelineClip[]): number {
  return clips.reduce((acc, c) => acc + getClipTimelineDuration(c), 0);
}

export interface ClipSpan {
  clip: TimelineClip;
  index: number;
  timelineStart: number;
  timelineEnd: number;
  duration: number;
}

export function getClipSpans(clips: TimelineClip[]): ClipSpan[] {
  const spans: ClipSpan[] = [];
  let cursor = 0;
  clips.forEach((clip, index) => {
    const dur = getClipTimelineDuration(clip);
    spans.push({
      clip,
      index,
      timelineStart: cursor,
      timelineEnd: cursor + dur,
      duration: dur,
    });
    cursor += dur;
  });
  return spans;
}

/**
 * Convert a timeline timestamp into the active clip & source video timestamp.
 */
export function timelineToSource(
  clips: TimelineClip[],
  timelineTime: number
): { span: ClipSpan; sourceTime: number } | null {
  const spans = getClipSpans(clips);
  if (spans.length === 0) return null;
  const clamped = Math.max(0, timelineTime);
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    if (clamped >= s.timelineStart && clamped < s.timelineEnd) {
      const offset = clamped - s.timelineStart;
      const speed = Math.max(0.25, s.clip.speed || 1);
      return { span: s, sourceTime: s.clip.sourceStart + offset * speed };
    }
  }
  const last = spans[spans.length - 1];
  return { span: last, sourceTime: last.clip.sourceEnd };
}

/**
 * Convert a source video timestamp into a timeline timestamp (returns null if that moment was cut out).
 */
export function sourceToTimeline(clips: TimelineClip[], sourceTime: number): number | null {
  const spans = getClipSpans(clips);
  for (const s of spans) {
    if (sourceTime >= s.clip.sourceStart - 0.02 && sourceTime <= s.clip.sourceEnd + 0.02) {
      const offset = Math.max(0, Math.min(s.clip.sourceEnd - s.clip.sourceStart, sourceTime - s.clip.sourceStart));
      const speed = Math.max(0.25, s.clip.speed || 1);
      return s.timelineStart + offset / speed;
    }
  }
  return null;
}

/**
 * Re-map raw Whisper cues (in source time) onto the current edited timeline clips.
 */
export function mapSourceCuesToTimeline(sourceCues: CaptionCue[], clips: TimelineClip[]): CaptionCue[] {
  const mapped: CaptionCue[] = [];
  for (const cue of sourceCues) {
    const newWords = cue.words
      .map((w) => {
        const ts = sourceToTimeline(clips, w.start);
        const te = sourceToTimeline(clips, w.end);
        if (ts === null && te === null) return null;
        const start = ts ?? Math.max(0, (te ?? 0) - 0.12);
        const end = Math.max(start + 0.08, te ?? start + 0.25);
        return { ...w, start: round3(start), end: round3(end) };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (newWords.length === 0) continue;
    mapped.push({
      ...cue,
      start: newWords[0].start,
      end: newWords[newWords.length - 1].end,
      text: newWords.map((w) => w.text).join(' '),
      words: newWords,
    });
  }
  return mapped;
}

/**
 * Automatically generate synced micro-SFX events on the "SFX teks" track for captions & highlight words.
 */
export function generateAutoSfxEvents(
  cues: CaptionCue[],
  sfxAssets: SfxAsset[],
  settings: AutoSfxSettings
): SfxEvent[] {
  if (!settings.enabled || settings.mode === 'off' || sfxAssets.length === 0) return [];

  const cueAsset = sfxAssets.find((s) => s.id === settings.cueSfxId) || sfxAssets[0];
  const hiAsset =
    sfxAssets.find((s) => s.id === settings.highlightSfxId) ||
    sfxAssets.find((s) => s.category === 'accent') ||
    cueAsset;

  const events: SfxEvent[] = [];

  for (const cue of cues) {
    if (settings.mode === 'cue' || settings.mode === 'both') {
      events.push({
        id: uuidv4().slice(0, 8),
        cueId: cue.id,
        sfxId: cueAsset.id,
        sfxUrl: cueAsset.url,
        label: cueAsset.label,
        start: round3(Math.max(0, cue.start)),
        duration: cueAsset.duration,
        volume: settings.volume,
        isHighlightAccent: false,
      });
    }

    if (settings.mode === 'highlight' || settings.mode === 'both') {
      const hiWord = cue.words.find((w) => w.isHighlight);
      if (hiWord) {
        // Avoid doubling at exact same millisecond if mode === 'both' and hiWord is word 0
        const tooClose = settings.mode === 'both' && Math.abs(hiWord.start - cue.start) < 0.08;
        if (!tooClose) {
          events.push({
            id: uuidv4().slice(0, 8),
            cueId: cue.id,
            sfxId: hiAsset.id,
            sfxUrl: hiAsset.url,
            label: hiAsset.label,
            start: round3(Math.max(0, hiWord.start)),
            duration: hiAsset.duration,
            volume: Math.min(1, settings.volume * 0.9),
            isHighlightAccent: true,
          });
        }
      }
    }
  }

  return events.sort((a, b) => a.start - b.start);
}

export function formatTimecode(sec: number, showHundredths = true): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  const mm = String(mins).padStart(2, '0');
  const ss = String(whole).padStart(2, '0');
  if (!showHundredths) return `${mm}:${ss}`;
  return `${mm}:${ss}.${String(hundredths).padStart(2, '0')}`;
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
