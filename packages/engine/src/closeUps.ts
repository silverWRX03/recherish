/**
 * Going up close to a home movie while it plays: the music has gone down, the movie begins, and the camera
 * comes slowly nearer until the moving picture nearly fills the screen. There it stands still. As the movie comes
 * to its end the camera goes back out, and then the music returns. One slow move in and one out, never in time
 * with anything, and not a second longer than the movie.
 * Pure (invariant 1): how close it is hangs on the moment in the story and nothing else.
 */
import type { Pose } from '@recherish/schema';
import { clamp, lerp, lerpAngle } from './math.ts';
import type { Placement, Size } from './world.ts';

/** Of the picture's height or width, whichever it comes to first. Many TVs cut off a little at the edge. */
const FILLS = 0.94;
/** The paper round a photo (`Print`), and how a held one comes up off the page (`.print-lift`). */
const BORDER = 11;
const LIFT = { grow: 1.035, up: 6 };
/** An old, small movie isn't blown up to more than so many dots for each of its own. */
const MOST_BLOWN_UP = 3;

/** The camera on the moving picture alone, without its paper: `dots` is how large the movie itself is. */
export function moviePose(p: Placement, stage: Size, plain: Pose, dots?: Size): Pose {
  const w = (p.base.width - BORDER * 2) * LIFT.grow * p.scale;
  const h = (p.base.height - BORDER * 2) * LIFT.grow * p.scale;
  const fills = Math.min((stage.height * FILLS) / h, (stage.width * FILLS) / w);
  const sharp = dots ? (Math.max(dots.width, dots.height) * MOST_BLOWN_UP) / Math.max(w, h) : fills;
  const zoom = Math.max(plain.zoom, Math.min(fills, sharp));
  if (zoom === plain.zoom) return plain;
  const a = (p.rotationDeg * Math.PI) / 180;
  const up = LIFT.up * p.scale;
  return {
    x: p.x + Math.sin(a) * up,
    y: p.y - Math.cos(a) * up,
    zoom,
    rotationDeg: p.rotationDeg,
  };
}

/** One movie the camera goes up to, in seconds on the story's clock. */
export interface CloseUp {
  nodeId: string;
  pose: Pose;
  /** It sets off as the movie begins, and is there. */
  from: number;
  there: number;
  /** It leaves again, and is back where a photo is seen from. */
  leaves: number;
  gone: number;
}

/** Nearer by less than this isn't worth the way. */
const WORTH = 1.05;
/** A movie shorter than this is over before the camera would be there. */
const LEAST_SEC = 4;
/** How long the way in takes: of a short movie, no more than this share. */
const IN_SEC = 3.2;
const IN_SHARE = 0.45;
/**
 * And the way out, which ends with the movie: only then does the camera go on to what comes next, or a word on
 * its back is told. Out and away at once would be a swing that turns the stomach.
 */
const OUT_SEC = 1.6;
const OUT_SHARE = 0.25;

/** Nothing for a movie that is over too soon, or that is seen as near already. */
export function closeUp(
  nodeId: string,
  plain: Pose,
  close: Pose,
  movie: { start: number; end: number },
): CloseUp | undefined {
  const sec = movie.end - movie.start;
  if (sec < LEAST_SEC || close.zoom < plain.zoom * WORTH) return undefined;
  return {
    nodeId,
    pose: close,
    from: movie.start,
    there: movie.start + Math.min(IN_SEC, sec * IN_SHARE),
    leaves: movie.end - Math.min(OUT_SEC, sec * OUT_SHARE),
    gone: movie.end,
  };
}

/** Sets off and arrives without a jolt: its speed and its change of speed both begin and end at nothing. */
function soft(a: number, b: number, t: number): number {
  if (b <= a) return t < a ? 0 : 1;
  const k = clamp((t - a) / (b - a), 0, 1);
  return k * k * k * (k * (k * 6 - 15) + 10);
}

/** The camera, as close to a movie as it is at `t`. */
export function upClose(plain: Pose, closeUps: readonly CloseUp[], t: number): Pose {
  const c = closeUps.find((q) => t > q.from && t < q.gone);
  if (!c) return plain;
  const w = soft(c.from, c.there, t) * (1 - soft(c.leaves, c.gone, t));
  if (w >= 1) return c.pose;
  return {
    x: lerp(plain.x, c.pose.x, w),
    y: lerp(plain.y, c.pose.y, w),
    zoom: Math.exp(lerp(Math.log(plain.zoom), Math.log(c.pose.zoom), w)),
    rotationDeg: lerpAngle(plain.rotationDeg, c.pose.rotationDeg, w),
  };
}
