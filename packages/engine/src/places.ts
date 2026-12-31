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
