/**
 * Smooth curves through points, the way a hand would draw them. This is John Hobby's method (the one
 * METAFONT uses): each curve leaves and arrives at the angle that keeps the bend as even as it can,
 * and a point may ask for its own direction. Pure math: same points, same curve (invariant 1).
 */

export interface Knot {
  x: number;
  y: number;
  /** The direction the line passes through this point, in degrees; left out, the curve chooses. */
  dir?: number;
}

/** A cubic from the point before it: two handles and an end. */
export type Cubic = readonly [number, number, number, number, number, number];

const SQRT5 = Math.sqrt(5);

/** How long a handle is, as a share of the chord, for the angles at its two ends. */
function reach(theta: number, phi: number): number {
  const st = Math.sin(theta);
  const sp = Math.sin(phi);
  const ct = Math.cos(theta);
  const cp = Math.cos(phi);
  const above = 2 + Math.SQRT2 * (st - sp / 16) * (sp - st / 16) * (ct - cp);
  const below = 3 * (1 + ((SQRT5 - 1) / 2) * ct + ((3 - SQRT5) / 2) * cp);
  // A handle much longer than this swings wide of where the points say the line goes.
  return Math.min(Math.max(above / below, 0.1), 1.2);
}

const wrap = (a: number) => {
  let v = a;
  while (v > Math.PI) v -= 2 * Math.PI;
  while (v <= -Math.PI) v += 2 * Math.PI;
  return v;
};

/** The curves joining the points, in order. Points on top of each other are taken as one. */
export function splineThrough(points: readonly Knot[]): Cubic[] {
  const z: Knot[] = [];
  for (const p of points) {
    const last = z[z.length - 1];
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1e-6) continue;
    z.push(p);
  }
  const n = z.length;
  if (n < 2) return [];
  const chord = (i: number) => {
    const a = z[i] as Knot;
    const b = z[i + 1] as Knot;
    return { len: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  const d = Array.from({ length: n - 1 }, (_, i) => chord(i));
  const len = (i: number) => (d[i] as { len: number }).len;
  const ang = (i: number) => (d[i] as { ang: number }).ang;
  /** How far the line turns at each point. */
  const psi = Array.from({ length: n }, (_, i) =>
    i === 0 || i === n - 1 ? 0 : wrap(ang(i) - ang(i - 1)),
  );

  // One equation per point for the angle it leaves at, measured from the chord ahead.
  const lo = new Array<number>(n).fill(0);
  const mid = new Array<number>(n).fill(1);
  const hi = new Array<number>(n).fill(0);
  const rhs = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const own = (z[i] as Knot).dir;
    if (own !== undefined) {
      const a = (own * Math.PI) / 180;
      // The last point has no chord ahead: measure from the one behind.
      rhs[i] = wrap(a - ang(Math.min(i, n - 2)));
      continue;
    }
    if (i === 0) {
      hi[i] = 1;
      rhs[i] = -(psi[1] as number);
    } else if (i === n - 1) {
      lo[i] = 1;
      rhs[i] = 0;
    } else {
      const a = 1 / len(i - 1);
      const b = 1 / len(i);
      lo[i] = a;
      mid[i] = 2 * (a + b);
      hi[i] = b;
      rhs[i] = -(2 * (psi[i] as number) * a + (psi[i + 1] as number) * b);
    }
  }
  // Two points that ask for nothing are joined by a straight line.
  if (n === 2 && z[0]?.dir === undefined && z[1]?.dir === undefined) lo[1] = 0;
  for (let i = 1; i < n; i++) {
    const m = (lo[i] as number) / (mid[i - 1] as number);
    mid[i] = (mid[i] as number) - m * (hi[i - 1] as number);
    rhs[i] = (rhs[i] as number) - m * (rhs[i - 1] as number);
  }
  const theta = new Array<number>(n).fill(0);
  theta[n - 1] = (rhs[n - 1] as number) / (mid[n - 1] as number);
  for (let i = n - 2; i >= 0; i--) {
    theta[i] =
      ((rhs[i] as number) - (hi[i] as number) * (theta[i + 1] as number)) / (mid[i] as number);
  }

  const out: Cubic[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = z[i] as Knot;
    const b = z[i + 1] as Knot;
    const th = wrap(theta[i] as number);
    const ph = wrap(-(psi[i + 1] as number) - (theta[i + 1] as number));
    const c1 = ang(i) + th;
    const c2 = ang(i) - ph;
    const r1 = len(i) * reach(th, ph);
    const r2 = len(i) * reach(ph, th);
    out.push([
      a.x + Math.cos(c1) * r1,
      a.y + Math.sin(c1) * r1,
      b.x - Math.cos(c2) * r2,
      b.y - Math.sin(c2) * r2,
      b.x,
      b.y,
    ]);
  }
  return out;
}
