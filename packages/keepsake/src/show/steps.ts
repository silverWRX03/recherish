/**
 * When each print is built again at another size: every one at a moment of its own. While the camera
 * pulls back, prints of one size would all cross the same doubling in one frame, seventy of them and
 * more, and the picture would stand still at the moment everybody watches.
 */
import { seekTo, type Timeline } from '@recherish/engine';
import { builtSmaller } from './draw.ts';

/** After the pull-back, the last prints come to the size they are seen at within this long. */
const SETTLE_SEC = 4;
/** A share for each in turn, so that any run of them is spread evenly between 0 and 1. */
const EVENLY = (Math.sqrt(5) - 1) / 2;

/** A print's own part of a doubling, 0..1, by its place in the plan. */
export const ownShare = (place: number): number => (place * EVENLY) % 1;

/**
 * How much of its own part each print is built larger by, 0..1, at a moment and a zoom. Nothing while
 * the camera rests on a photo: there, everything is built at the size it is seen. `pull` is when the
 * camera sets off from the last stop, and when it sees it all.
 */
export function aheadOf(
  timeline: Timeline,
  pull: { from: number; at: number },
): (t: number, zoom: number) => number {
  const zoomAt = (t: number) => Math.log2(seekTo(timeline, t).camera.zoom);
  const flights = timeline.segments
    .filter((s) => s.kind !== 'hold')
    .map((s) => ({
      start: s.start,
      end: s.start + s.dur,
      from: zoomAt(s.start),
      to: zoomAt(s.start + s.dur),
    }));
  const last = zoomAt(pull.from);
  const settle = Math.min(SETTLE_SEC, (timeline.duration - pull.at) / 2);
  return (t, zoom) => {
    const z = Math.log2(zoom);
    if (t >= pull.from) {
      // Too many prints here to be done by the time it arrives: the last of them come after.
      const left = t < pull.at ? 1 : settle > 0 ? Math.max(0, 1 - (t - pull.at) / settle) : 0;
      return Math.min(1, Math.abs(z - last)) * left;
    }
    const f = flights.find((q) => t >= q.start && t < q.end);
    return f ? Math.min(1, Math.abs(z - f.from), Math.abs(z - f.to)) : 0;
  };
}

/** How many times smaller to build a print seen at `size`: sharper than needed at times, never less. */
export function builtPrint(size: number, own: number, ahead: number): number {
  return builtSmaller(size * 2 ** (own * ahead), 0.5);
}
