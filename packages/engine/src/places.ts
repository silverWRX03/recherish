import type { Timeline } from './timeline.ts';

/** Somewhere "Back" and "Next" go while somebody watches: the opening, each photo and home movie, and the ending. */
export interface StoryPlace {
  /** The story goes on from here: the camera is there. */
  t: number;
  /** What is seen when it is paused there. The ending is looked at when all of it is told. */
  still: number;
  /** Its print. The opening, the ending and somebody growing up have none. */
  nodeId?: string;
  /** The part of the story it is in, in order; -1 before the first. */
  chapter: number;
}

/** All of them, in the order of the story. A part's card is none: one goes from photo to photo. */
export function placesIn(timeline: Timeline): StoryPlace[] {
  const { segments, growing, duration } = timeline;
  const places: StoryPlace[] = [{ t: 0, still: 0, chapter: -1 }];
  let ends = 0;
  let chapter = -1;
  for (const s of segments) {
    if (s.kind !== 'hold') continue;
    chapter = s.chapter;
    const grows = growing !== undefined && Math.abs(growing.when.start - s.start) < 1e-6;
    if (s.start <= 0 || (s.nodeId === undefined && !grows)) continue;
    places.push({
      t: s.start,
      still: s.start,
      ...(s.nodeId === undefined ? {} : { nodeId: s.nodeId }),
      chapter,
    });
    ends = s.start + s.dur;
  }
  if (duration - ends > 0.5 && places.length > 1)
    places.push({ t: ends, still: duration, chapter });
  return places;
}

/** Which of them the story is at. On its way from one to the next it is still at the one it left. */
export function placeAt(places: readonly StoryPlace[], t: number): number {
  let at = 0;
  for (const [i, p] of places.entries()) if (p.t <= t + 1e-3) at = i;
  return at;
}

/**
 * The part of the story it is in, by when the camera comes to each of them (NaN for one it never comes to); -1 before the
 * first. At a part's card it is in that part already, though its first photo is still to come.
 */
export function partAt(partTimes: readonly number[], t: number): number {
  let at = -1;
  for (const [i, from] of partTimes.entries()) if (from <= t + 1e-3) at = i;
  return at;
}

/** The print the story shows at a moment: on its way, the one it is nearer to. None on a card, or before and after. */
export function printAt({ segments }: Timeline, t: number): string | undefined {
  const at = segments.findIndex((s) => t < s.start + s.dur - 1e-3);
  const s = segments[at];
  if (!s) return undefined;
  if (s.kind === 'hold') return s.nodeId;
  const over = (t - s.start) / s.dur;
  const near = segments[at + (over < 0.5 ? -1 : 1)];
  return near?.kind === 'hold' ? near.nodeId : undefined;
}

/**
 * Where somebody is who was at `t`, once the story is told anew: at the same print, as far into it as before. Where
 * that one isn't told any more, at what comes now after the one before it. Or at the print they ask for.
 */
export function staysAt(was: Timeline, now: Timeline, t: number, asked?: string): number {
  const [before, after] = [placesIn(was), placesIn(now)];
  const wanted = asked === undefined ? undefined : after.find((p) => p.nodeId === asked);
  if (wanted) return wanted.t;
  if (t >= was.duration - 1e-3) return now.duration;
  const at = placeAt(before, t);
  const here = before[at] as StoryPlace;
  // The opening, or the ending: as long as they last.
  if (at === 0) return Math.min(t, after[1]?.t ?? now.duration);
  if (at === before.length - 1 && here.still !== here.t)
    return Math.max(now.duration - (was.duration - t), 0);
  const find = (p: StoryPlace | undefined) =>
    p?.nodeId === undefined ? -1 : after.findIndex((q) => q.nodeId === p.nodeId);
  const same = find(here);
  if (same >= 0) {
    const { t: from } = after[same] as StoryPlace;
    const until = after[same + 1]?.t ?? now.duration;
    return Math.min(from + t - here.t, Math.max(from, until - 0.05));
  }
  let last = 0;
  for (let i = at - 1; i > 0 && last === 0; i--) last = Math.max(find(before[i]), 0);
  const next = after[Math.min(last + 1, after.length - 1)] as StoryPlace;
  return next.t;
}
