import type { EasingName } from '@recherish/schema';

export type Easing = (t: number) => number;
export type BezierPoints = readonly [number, number, number, number];

export const EASINGS: Record<EasingName, BezierPoints> = {
  /** Even in, even out. The default between prints. */
  gentle: [0.42, 0, 0.58, 1],
  /** Slow to start, long soft landing. Quiet chapters and the ending. */
  drift: [0.36, 0, 0.18, 1],
  /** Quick start, settles in. */
  settle: [0.2, 0, 0, 1],
  linear: [0, 0, 1, 1],
};

/**
 * A CSS-style cubic-bezier, solved in code so the browser never decides timing (invariant 1).
 * Newton's method with a bisection fallback, as browsers do internally.
 */
export function cubicBezier([x1, y1, x2, y2]: BezierPoints): Easing {
  if (x1 === y1 && x2 === y2) return (t) => t;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  const solveT = (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-7) return t;
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const v = sampleX(t);
      if (Math.abs(v - x) < 1e-7) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return t;
  };

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return sampleY(solveT(x));
  };
}

const cache = new Map<string, Easing>();

export function easingFor(e: EasingName | BezierPoints): Easing {
  const pts = typeof e === 'string' ? EASINGS[e] : e;
  const key = pts.join(',');
  let fn = cache.get(key);
  if (!fn) {
    fn = cubicBezier(pts);
    cache.set(key, fn);
  }
  return fn;
}
