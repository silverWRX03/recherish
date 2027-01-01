import type { Pose } from '@recherish/schema';
import { lerp, lerpAngle, smoothstep } from './math.ts';
import { type Bounds, type Placement, PRINT_LONG_EDGE, type Size } from './world.ts';

/** The picture Watch and the TV video are made for. Windows show it scaled to fit. */
export const STAGE: Size = { width: 1920, height: 1080 };

/*
 * The lens. Far away, the camera leans back from looking straight down, as you see a table from a
 * chair: the far side recedes and the near side comes closer. As it comes down to a photo it
 * straightens, until it looks squarely at the print. How far it leans depends only on the zoom, so
 * the same pose always gives the same picture (invariant 1).
 */

/** The most the camera leans back from straight down, far from the table. */
export const MAX_TILT_DEG = 34;
/** Viewing distance in picture heights: how much nearer things grow and farther things shrink. */
export const PERSPECTIVE = 1.3;

/**
 * How a world is seen: how far the camera leans back when far away, in degrees. A world can also say
 * where the lean comes and goes: a print filling `far` of the picture's height is seen fully leaned
 * back, and one filling `near` of it squarely.
 */
export type Lean = number | { deg: number; far: number; near: number };

export interface Lens {
  tiltDeg: number;
  /** Viewing distance, in picture pixels. */
  distance: number;
}

/**
 * The lens for a zoom (picture pixels per world unit) on a picture this many pixels high. A world
 * can lean less, or not at all: a table is seen from a chair, a page from above.
 */
export function lensFor(zoomPx: number, pictureHeight: number, lean: Lean = MAX_TILT_DEG): Lens {
  const { deg, far, near } =
    typeof lean === 'number' ? { deg: lean, far: 0.075, near: 0.42 } : lean;
  const printShare = (PRINT_LONG_EDGE * zoomPx) / Math.max(pictureHeight, 1);
  const square = smoothstep(Math.log(far), Math.log(near), Math.log(Math.max(printShare, 1e-9)));
  return { tiltDeg: deg * (1 - square), distance: PERSPECTIVE * pictureHeight };
}

/** Where a world point lands on the picture (relative to its center), and how much it is enlarged. */
export function toPicture(
  pose: Pose,
  zoomPx: number,
  lens: Lens,
  wx: number,
  wy: number,
): { x: number; y: number; scale: number } {
  const r = (-pose.rotationDeg * Math.PI) / 180;
  const dx = (wx - pose.x) * zoomPx;
  const dy = (wy - pose.y) * zoomPx;
  const u = Math.cos(r) * dx - Math.sin(r) * dy;
  const v = Math.sin(r) * dx + Math.cos(r) * dy;
  const t = (lens.tiltDeg * Math.PI) / 180;
  const f = lens.distance / (lens.distance - v * Math.sin(t));
  return { x: u * f, y: v * Math.cos(t) * f, scale: f };
}

/** The world point seen at a place on the picture (relative to its center). */
export function fromPicture(
  pose: Pose,
  zoomPx: number,
  lens: Lens,
  sx: number,
  sy: number,
): { x: number; y: number } {
  const t = (lens.tiltDeg * Math.PI) / 180;
  const P = lens.distance;
  const v = (sy * P) / (P * Math.cos(t) + sy * Math.sin(t));
  const f = P / (P - v * Math.sin(t));
  const u = sx / f;
  const r = (pose.rotationDeg * Math.PI) / 180;
  const dx = Math.cos(r) * u - Math.sin(r) * v;
  const dy = Math.sin(r) * u + Math.cos(r) * v;
  return { x: pose.x + dx / zoomPx, y: pose.y + dy / zoomPx };
}

/** A pose that fits a box of the world on the stage, with room around it, as the lens sees it. */
export function fitPose(
  b: Bounds,
  stage: Size,
  fill = 0.82,
  rotationDeg = 0,
  lean: Lean = MAX_TILT_DEG,
): Pose {
  const corners: [number, number][] = [
    [b.minX, b.minY],
    [b.maxX, b.minY],
    [b.minX, b.maxY],
    [b.maxX, b.maxY],
  ];
  return fitPoints(corners, stage, fill, rotationDeg, lean);
}

/** As `fitPose`, for things that don't fill their box: it comes closer when the corners are empty. */
export function fitPoints(
  points: readonly (readonly [number, number])[],
  stage: Size,
  fill = 0.82,
  rotationDeg = 0,
  lean: Lean = MAX_TILT_DEG,
): Pose {
  const b = boundsOfPoints(points);
  const w = Math.max(b.maxX - b.minX, 1);
  const h = Math.max(b.maxY - b.minY, 1);
  let pose: Pose = {
    x: (b.minX + b.maxX) / 2,
    y: (b.minY + b.maxY) / 2,
    zoom: Math.min((stage.width * fill) / w, (stage.height * fill) / h),
    rotationDeg,
  };
  // Leaning back makes the near side bigger and the far side smaller: refit until it sits right.
  for (let i = 0; i < 6; i++) {
    const lens = lensFor(pose.zoom, stage.height, lean);
    if (lens.tiltDeg < 0.01) break;
    const { minX, maxX, minY, maxY } = boundsOfPoints(
      points.map(([x, y]) => {
        const p = toPicture(pose, pose.zoom, lens, x, y);
        return [p.x, p.y] as const;
      }),
    );
    const k = Math.min(
      (stage.width * fill) / Math.max(maxX - minX, 1),
      (stage.height * fill) / Math.max(maxY - minY, 1),
    );
    const mid = fromPicture(pose, pose.zoom, lens, (minX + maxX) / 2, (minY + maxY) / 2);
    pose = { ...pose, x: mid.x, y: mid.y, zoom: pose.zoom * k };
  }
  return pose;
}

function boundsOfPoints(points: readonly (readonly [number, number])[]): Bounds {
  const b = {
    minX: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
  for (const [x, y] of points) {
    b.minX = Math.min(b.minX, x);
    b.maxX = Math.max(b.maxX, x);
    b.minY = Math.min(b.minY, y);
    b.maxY = Math.max(b.maxY, y);
  }
  return b;
}

/** A pose looking straight at one print: the camera turns with it, so the photo reads level. */
export function printPose(p: Placement, stage: Size): Pose {
  const w = p.base.width * p.scale;
  const h = p.base.height * p.scale;
  return {
    x: p.x,
    y: p.y,
    zoom: Math.min((stage.height * 0.68) / h, (stage.width * 0.72) / w),
    rotationDeg: p.rotationDeg,
  };
}

/**
 * Smooth zooming and panning (van Wijk & Nuij, 2003): the camera rises a little to travel and lands
 * on the next view, so perceived speed stays even. Zoom changes are smooth on a log scale.
 */
export interface FlyPath {
  /** Path length in "screen widths" of perceived motion. */
  length: number;
  at(s01: number): Pose;
}

const RHO = 1.4;

/**
 * How high the camera has to rise (`rho`) to see `out` times as much on its way as at whichever end it sees more.
 * The nearer two views lie together, the higher: from a photo to the one beside it, it would only slide across.
 */
export function riseTo(from: Pose, to: Pose, stage: Size, out: number): number {
  const [w0, w1] = [stage.width / from.zoom, stage.width / to.zoom];
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const most = Math.max(w0, w1) * out;
  return Math.sqrt(
    (Math.sqrt(most ** 2 - w0 ** 2) + Math.sqrt(most ** 2 - w1 ** 2)) / Math.max(d, 1e-6),
  );
}

export function flyPath(from: Pose, to: Pose, stage: Size, rho = RHO): FlyPath {
  const w0 = stage.width / from.zoom;
  const w1 = stage.width / to.zoom;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  const rho2 = rho * rho;
  const rot = (t: number) => lerpAngle(from.rotationDeg, to.rotationDeg, t);

  if (d < 1e-6 * Math.max(w0, w1)) {
    // Only zooming (or not moving at all).
    const S = Math.abs(Math.log(w1 / w0)) / rho;
    return {
      length: S,
      at: (t) => {
        const w = w0 * (w1 / w0) ** t;
        return {
          x: lerp(from.x, to.x, t),
          y: lerp(from.y, to.y, t),
          zoom: stage.width / w,
          rotationDeg: rot(t),
        };
      },
    };
  }

  const b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * d * d) / (2 * w0 * rho2 * d);
  const b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * d * d) / (2 * w1 * rho2 * d);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  const coshR0 = Math.cosh(r0);
  const sinhR0 = Math.sinh(r0);

  return {
    length: S,
    at: (t) => {
      if (t <= 0) return { ...from };
      if (t >= 1) return { ...to };
      const s = t * S;
      const u = (w0 / (rho2 * d)) * (coshR0 * Math.tanh(rho * s + r0) - sinhR0);
      const w = (w0 * coshR0) / Math.cosh(rho * s + r0);
      return { x: from.x + u * dx, y: from.y + u * dy, zoom: stage.width / w, rotationDeg: rot(t) };
    },
  };
}
