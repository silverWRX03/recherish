import type { Pose } from '@recherish/schema';
import { lerp, lerpAngle } from './math.ts';
import type { Bounds, Placement, Size } from './world.ts';

/** The picture Watch and the TV video are made for. Windows show it scaled to fit. */
export const STAGE: Size = { width: 1920, height: 1080 };

/** A pose that fits a box of the world on the stage, with room around it. */
export function fitPose(b: Bounds, stage: Size, fill = 0.82, rotationDeg = 0): Pose {
  const w = Math.max(b.maxX - b.minX, 1);
  const h = Math.max(b.maxY - b.minY, 1);
  return {
    x: (b.minX + b.maxX) / 2,
    y: (b.minY + b.maxY) / 2,
    zoom: Math.min((stage.width * fill) / w, (stage.height * fill) / h),
    rotationDeg,
  };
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
