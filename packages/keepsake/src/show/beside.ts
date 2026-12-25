/** A stroke that runs beside the middle of the line: a string, one of five lines, the edge of a ribbon. */
import type { LineCourse } from '@recherish/engine';

type At = [x: number, y: number];

/**
 * Its points, one for each of the line's own between `from` and `to`; `offAt` says how far beside the middle it is.
 *
 * In a bend tighter than that distance such a stroke runs backward for a while and leaves a little curl. Those points
 * are the ones nearer to the line than they should be: they are left out, and what comes before is joined to what
 * comes after, right where the two would have crossed.
 *
 * At one of its `folds` the line comes back over itself, as a ribbon does. There each side goes on right up to the
 * turn: what would cross on the way out is under the way back.
 */
export function besides(
  course: Pick<LineCourse, 'points' | 'step' | 'heading'>,
  from: number,
  to: number,
  offAt: (i: number) => number,
  folds: readonly number[] = [],
): At[] {
  const { points, step } = course;
  const count = points.length / 2;
  const middle = (i: number): At => [points[i * 2] as number, points[i * 2 + 1] as number];
  const offs: number[] = [];
  const out: At[] = [];
  for (let i = from; i <= to; i++) {
    const [x, y] = middle(i);
    const off = offAt(i);
    const h = course.heading(i * step);
    offs.push(off);
    out.push([x - h.y * off, y + h.x * off]);
  }

  /** The line turns so tightly there that the stroke runs backward. */
  const turnsBack = (n: number) => {
    const a = course.heading(Math.max(0, from + n - 1) * step);
    const b = course.heading((from + n + 1) * step);
    return ((a.x * b.y - a.y * b.x) / (2 * step)) * (offs[n] as number) > 0.95;
  };
  const tooNear = (n: number) => {
    const [x, y] = out[n] as At;
    const off = Math.abs(offs[n] as number);
    const reach = Math.ceil((off * 3.2) / step);
    const least = (off * 0.995) ** 2;
    const last = Math.min(count - 1, from + n + reach);
    for (let i = Math.max(0, from + n - reach); i <= last; i++) {
      const [mx, my] = middle(i);
      if ((mx - x) ** 2 + (my - y) ** 2 < least) return true;
    }
    return false;
  };
  for (let n = 0; n < out.length; n++) {
    if (!turnsBack(n)) continue;
    let a = n;
    let b = n;
    while (b < out.length - 1 && turnsBack(b)) b++;
    const near = Math.ceil((Math.abs(offs[n] as number) * 3.2) / step);
    const fold = folds.find((f) => f - from > a - near && f - from < b + near);
    if (fold !== undefined) {
      const f = fold - from;
      a = Math.max(0, Math.min(a - 1, f - 1));
      b = Math.max(b, f);
      const [p, q] = [out[a] as At, out[b] as At];
      for (let i = a + 1; i < b; i++) out[i] = i < f ? p : q;
      n = b;
      continue;
    }
    // Both ways from here, as far as it is too near.
    while (a > 0 && tooNear(a)) a--;
    while (b < out.length - 1 && (turnsBack(b) || tooNear(b))) b++;
    const [p, q] = [out[a] as At, out[b] as At];
    for (let i = a + 1; i < b; i++) out[i] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    n = b;
  }
  return out;
}

/** The turns where a line this `wide` comes back so close that it lies over itself. */
export function foldsOf(
  { points, step }: Pick<LineCourse, 'points' | 'step'>,
  from: number,
  to: number,
  wide: number,
): number[] {
  if (wide <= 0) return [];
  // Farther along than this it can only be near because it has turned back.
  const far = Math.ceil((wide * 1.7) / step);
  const apart = (i: number) =>
    Math.hypot(
      (points[i * 2] as number) - (points[(i - far) * 2] as number),
      (points[i * 2 + 1] as number) - (points[(i - far) * 2 + 1] as number),
    );
  const out: number[] = [];
  for (let i = from + far; i <= to; i++) {
    if (apart(i) >= wide) continue;
    // The turn is halfway between the two places that are closest.
    while (i < to && apart(i + 1) < apart(i)) i++;
    out.push(i - Math.round(far / 2));
    while (i < to && apart(i + 1) < wide) i++;
  }
  return out;
}

/** Where each piece of a line ends: at each of its `folds`, and every `most` points between them. */
export function piecesOf(
  from: number,
  to: number,
  most: number,
  folds: readonly number[] = [],
): number[] {
  const out: number[] = [];
  let a = from;
  for (const end of [...folds, to]) {
    while (a < end) {
      a = Math.min(end, a + most);
      out.push(a);
    }
  }
  return out;
}
