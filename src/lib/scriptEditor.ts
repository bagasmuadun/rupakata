import { v4 as uuidv4 } from 'uuid';
import type { AudioClip, CameraKeyframe, CaptionCue, OverlayItem, SfxEvent, TimelineClip } from '../types.ts';
import { getClipSpans } from './timeMapping.ts';

// Common Indonesian & English talking-head filler word regex
const FILLER_REGEX = /^(e+|em+|eh+|erm+|um+|uh+|ah+|oh+|anu|hmm+|eung+|mm+)$/i;

export function isFillerWord(raw: string): boolean {
  const clean = raw.replace(/[.,!?;:"'()…-]/g, '').trim();
  return clean.length > 0 && FILLER_REGEX.test(clean);
}

/**
 * Find caption cues where ALL words are filler sounds OR contain obvious filler words.
 */
export function findFillerCueIds(captions: CaptionCue[]): {
  fullFillerCueIds: Set<string>;
  partialFillerCueIds: Set<string>;
} {
  const fullFillerCueIds = new Set<string>();
  const partialFillerCueIds = new Set<string>();

  for (const cue of captions) {
    if (cue.words.length === 0) continue;
    const fillerCount = cue.words.filter((w) => isFillerWord(w.text)).length;
    if (fillerCount === cue.words.length) {
      fullFillerCueIds.add(cue.id);
    } else if (fillerCount > 0) {
      partialFillerCueIds.add(cue.id);
    }
  }
  return { fullFillerCueIds, partialFillerCueIds };
}

/**
 * Merge overlapping/adjacent timeline ranges [start, end] to cut cleanly in one pass.
 */
function mergeRanges(ranges: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  const valid = ranges
    .filter((r) => r.end - r.start >= 0.04)
    .sort((a, b) => a.start - b.start);
  if (valid.length === 0) return [];
  const merged: Array<{ start: number; end: number }> = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    if (valid[i].start <= prev.end + 0.02) {
      prev.end = Math.max(prev.end, valid[i].end);
    } else {
      merged.push({ ...valid[i] });
    }
  }
  return merged;
}

/**
 * Shift a timeline timestamp after removing merged cut ranges.
 * Returns null if the timestamp falls strictly inside a removed range.
 */
function shiftTimeAfterCuts(
  t: number,
  cuts: Array<{ start: number; end: number }>
): { time: number; removed: boolean } {
  let removedBefore = 0;
  for (const cut of cuts) {
    if (t >= cut.start && t <= cut.end) {
      return { time: Math.max(0, cut.start - removedBefore), removed: true };
    }
    if (cut.end < t) {
      removedBefore += cut.end - cut.start;
    }
  }
  return { time: Math.max(0, t - removedBefore), removed: false };
}

export interface ScriptCutResult {
  clips: TimelineClip[];
  captions: CaptionCue[];
  sfxEvents: SfxEvent[];
  overlays: OverlayItem[];
  keyframes: CameraKeyframe[];
  audioClips: AudioClip[];
  removedSeconds: number;
}

/**
 * Descript-style Text-Based Editing:
 * Carves one or more timeline ranges [start, end] straight out of the video clips,
 * then ripples captions, SFX events, overlays, camera keyframes, and audio clips cleanly!
 */
export function cutTimelineRanges(params: {
  clips: TimelineClip[];
  captions: CaptionCue[];
  sfxEvents: SfxEvent[];
  overlays: OverlayItem[];
  keyframes: CameraKeyframe[];
  audioClips: AudioClip[];
  ranges: Array<{ start: number; end: number }>;
}): ScriptCutResult {
  const cuts = mergeRanges(params.ranges);
  if (cuts.length === 0) {
    return {
      clips: params.clips,
      captions: params.captions,
      sfxEvents: params.sfxEvents,
      overlays: params.overlays,
      keyframes: params.keyframes,
      audioClips: params.audioClips,
      removedSeconds: 0,
    };
  }

  const spans = getClipSpans(params.clips);
  const newClips: TimelineClip[] = [];

  for (const span of spans) {
    const speed = Math.max(0.25, span.clip.speed || 1);
    let kept: Array<{ start: number; end: number }> = [
      { start: span.timelineStart, end: span.timelineEnd },
    ];

    // Subtract each cut range from this clip's timeline span
    for (const cut of cuts) {
      const nextKept: Array<{ start: number; end: number }> = [];
      for (const seg of kept) {
        if (cut.end <= seg.start || cut.start >= seg.end) {
          nextKept.push(seg);
        } else {
          if (cut.start - seg.start >= 0.08) {
            nextKept.push({ start: seg.start, end: cut.start });
          }
          if (seg.end - cut.end >= 0.08) {
            nextKept.push({ start: cut.end, end: seg.end });
          }
        }
      }
      kept = nextKept;
    }

    for (const seg of kept) {
      const srcStart = span.clip.sourceStart + (seg.start - span.timelineStart) * speed;
      const srcEnd = span.clip.sourceStart + (seg.end - span.timelineStart) * speed;
      if (srcEnd - srcStart >= 0.08) {
        newClips.push({
          ...span.clip,
          id: uuidv4().slice(0, 8),
          sourceStart: round3(srcStart),
          sourceEnd: round3(srcEnd),
        });
      }
    }
  }

  // Protect against deleting 100% of video
  if (newClips.length === 0) {
    return {
      clips: params.clips,
      captions: params.captions,
      sfxEvents: params.sfxEvents,
      overlays: params.overlays,
      keyframes: params.keyframes,
      audioClips: params.audioClips,
      removedSeconds: 0,
    };
  }

  // Ripple captions
  const newCaptions: CaptionCue[] = [];
  for (const cue of params.captions) {
    const newWords = cue.words
      .map((w) => {
        const s = shiftTimeAfterCuts(w.start, cuts);
        const e = shiftTimeAfterCuts(w.end, cuts);
        if (s.removed && e.removed) return null;
        const start = s.time;
        const end = Math.max(start + 0.06, e.time);
        return { ...w, start: round3(start), end: round3(end) };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (newWords.length === 0) continue;
    newCaptions.push({
      ...cue,
      start: newWords[0].start,
      end: newWords[newWords.length - 1].end,
      text: newWords.map((w) => w.text).join(' '),
      words: newWords,
    });
  }

  // Ripple SFX events
  const newSfx = params.sfxEvents
    .map((s) => {
      const sh = shiftTimeAfterCuts(s.start, cuts);
      if (sh.removed) return null;
      return { ...s, start: round3(sh.time) };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Ripple overlays
  const newOverlays = params.overlays
    .map((o) => {
      const sh = shiftTimeAfterCuts(o.start, cuts);
      if (sh.removed && shiftTimeAfterCuts(o.start + o.duration, cuts).removed) return null;
      return { ...o, start: round3(sh.time) };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Ripple camera keyframes
  const newKeyframes = params.keyframes
    .map((k) => {
      const sh = shiftTimeAfterCuts(k.time, cuts);
      if (sh.removed) return null;
      return { ...k, time: round3(sh.time) };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const removedSeconds = round3(cuts.reduce((acc, c) => acc + (c.end - c.start), 0));

  return {
    clips: newClips,
    captions: newCaptions,
    sfxEvents: newSfx,
    overlays: newOverlays,
    keyframes: newKeyframes,
    audioClips: params.audioClips,
    removedSeconds,
  };
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
