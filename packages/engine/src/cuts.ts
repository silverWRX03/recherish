/**
 * Cuts on a beat: a look can go from one photo to the next with a cut, one change and no flight, and let
 * every change fall on a steady beat. A photo that is cut to is there at once, lands with a small push
 * and then comes slowly closer while it is held, so the picture never stands still like a slide. Pure
 * (invariant 1): how close it is depends on the moment within the hold and nothing else.
 */

/** A time made as long as whole beats: longer if need be, never shorter. No beat leaves it as it is. */
export function onBeat(sec: number, beat: number | undefined): number {
  return beat ? Math.ceil(sec / beat - 1e-6) * beat : sec;
}

/** With cuts there is no flight to look at a photo in, so it is held at least this long. */
export const LEAST_HELD_SEC = 3;

/** How much closer the camera comes over a hold. */
const CLOSER = 0.045;
/** How much further off a cut lands, and how quickly it is made up: gone in a third of a second. */
const LANDS = 0.04;
const SETTLES = 9;

/**
 * How much of its framing the camera is in at, `sec` into a hold of `dur` seconds, for a hold that begins
 * or ends with a cut. Where a flight comes in or goes out the camera is at rest in the middle of the hold,
 * as in any other, so that nothing jumps.
 */
export function closing(cut: { in: boolean; out: boolean }, sec: number, dur: number): number {
  const share = dur > 0 ? Math.min(Math.max(sec / dur, 0), 1) : 1;
  let k = 1;
  if (cut.in && cut.out) k -= CLOSER * (1 - share);
  else if (cut.in) k -= (CLOSER / 2) * Math.max(0, 1 - share * 2) ** 2;
  else if (cut.out) k += (CLOSER / 2) * Math.max(0, share * 2 - 1) ** 2;
  return cut.in ? k - LANDS * Math.exp(-SETTLES * Math.max(sec, 0)) : k;
}
