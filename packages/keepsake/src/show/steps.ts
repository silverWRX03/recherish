/**
 * When the browser has to draw each print, before it is seen and again at another size: every one at a
 * moment of its own. While the camera pulls back, prints of one size would all cross the same doubling
 * in one frame, seventy of them and more, and the picture would stand still at the moment everybody
 * watches.
 */

import { type Lens, seekTo, type Timeline, toPicture } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import { builtSmaller } from '@recherish/table';

/** After the pull-back, the last prints come to the size they are seen at within this long. */
const SETTLE_SEC = 4;
/** A share for each in turn, so that any run of them is spread evenly between 0 and 1. */
const EVENLY = (Math.sqrt(5) - 1) / 2;
/** A photo is drawn for the first time this long before it comes down, or up to a second longer. */
const READY_SEC = 1.6;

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
  return builtSmaller(size * 2 ** (own * ahead), 0.25);
}

/** Measured: built this much larger than it is seen, a photo keeps its finest detail when the browser makes it smaller. */
const FINER = 1.5;

/**
 * How large each photo and home movie the camera stops at is built, as a zoom of the camera, for all the time it is
 * looked at. Up close to a movie only its paper is drawn at that size: the moving picture comes as it is.
 */
export function builtForLooking(timeline: Timeline): ReadonlyMap<string, number> {
  const all = new Map<string, number>();
  const seen = (id: string | undefined, zoom: number) => {
    if (id !== undefined) all.set(id, Math.max(all.get(id) ?? 0, zoom));
  };
  for (const s of timeline.segments) if (s.kind === 'hold') seen(s.nodeId, s.pose.zoom * FINER);
  for (const c of timeline.closeUps) seen(c.nodeId, c.pose.zoom);
  return all;
}

/**
 * Whether a print that comes down at `land` waits beside the picture by now. Drawing one for the first
 * time takes a while and several come down together, so each is drawn before, out of sight.
 */
export function waitsAt(t: number, land: number, own: number): boolean {
  return t < land && t >= land - READY_SEC - own;
}

/**
 * Where it waits: moved out sideways until nothing of it, `reach` around its middle, is in a picture
 * `half` as wide to either side. On the same row of the tilted world it is as large as in its place.
 */
export function besidePicture(
  pose: Pose,
  zoom: number,
  lens: Lens,
  place: { x: number; y: number },
  reach: number,
  half: number,
): { x: number; y: number } {
  const at = toPicture(pose, zoom, lens, place.x, place.y);
  const r = reach * zoom;
  // Its far side is smaller, and so nearer to the middle of the picture.
  const far = 1 / at.scale + (r * Math.sin((lens.tiltDeg * Math.PI) / 180)) / lens.distance;
  const by = ((half + 30) * far + r - at.x / at.scale) / zoom;
  const turn = (pose.rotationDeg * Math.PI) / 180;
  return { x: place.x + Math.cos(turn) * by, y: place.y + Math.sin(turn) * by };
}

/** Photos are fetched this long before they are seen. */
export const AHEAD_SEC = 4;

/** The photo the camera is on its way to: fetched sharp, and built as large as it will be seen, before it gets there. */
export function comingAt(timeline: Timeline, t: number): string | undefined {
  const next = timeline.segments.find((s) => s.kind === 'hold' && s.start > t);
  return next?.kind === 'hold' && next.start - t < AHEAD_SEC ? next.nodeId : undefined;
}
