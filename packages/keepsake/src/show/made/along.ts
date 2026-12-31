/**
 * How long a path is, and where one is so far along it. The browser can tell too, but it takes its time over it: a
 * field's painted lines alone were a tenth of a second before a show began.
 */

/** A path as the corners of a fine line: `ends` says for each how far along it is. A gap between two pieces has no length. */
export interface Along {
  readonly length: number;
  at(s: number): { x: number; y: number };
}

/** How many straight pieces stand for a bend: one for so many units, and no fewer or more than this. */
const [EVERY, FEWEST, MOST] = [4, 12, 160];
const COMMAND = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi;
/** The two flags of an arc may stand right before the next number. */
const ARC =
  /(-?[\d.]+(?:e-?\d+)?)[\s,]*(-?[\d.]+(?:e-?\d+)?)[\s,]*(-?[\d.]+(?:e-?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*(-?\d*\.?\d+(?:e-?\d+)?)[\s,]*(-?\d*\.?\d+(?:e-?\d+)?)/gi;
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi;
const LONG: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 };

type Put = (x: number, y: number) => void;

/** An arc of an ellipse, from where it begins to where it ends, as the standard for these paths has it. */
function arc(
  [x0, y0]: readonly [number, number],
  [rx0, ry0, turn, large, sweep, x1, y1]: readonly number[],
  put: Put,
): void {
  const [ex, ey] = [x1 as number, y1 as number];
  let [rx, ry] = [Math.abs(rx0 as number), Math.abs(ry0 as number)];
  if (!rx || !ry || (x0 === ex && y0 === ey)) {
    put(ex, ey);
    return;
  }
  const a = ((turn as number) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const [hx, hy] = [(x0 - ex) / 2, (y0 - ey) / 2];
  const [u, v] = [cos * hx + sin * hy, cos * hy - sin * hx];
  // One that is too small to reach is made just large enough.
  const short = Math.sqrt((u / rx) ** 2 + (v / ry) ** 2);
  if (short > 1) [rx, ry] = [rx * short, ry * short];
  const off =
    Math.sqrt(
      Math.max(0, (rx * ry) ** 2 - (rx * v) ** 2 - (ry * u) ** 2) / ((rx * v) ** 2 + (ry * u) ** 2),
    ) * (large === sweep ? -1 : 1);
  const [cu, cv] = [(off * rx * v) / ry, (-off * ry * u) / rx];
  const [cx, cy] = [cos * cu - sin * cv + (x0 + ex) / 2, sin * cu + cos * cv + (y0 + ey) / 2];
  const from = Math.atan2((v - cv) / ry, (u - cu) / rx);
  let by = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - from;
  if (sweep && by < 0) by += Math.PI * 2;
  if (!sweep && by > 0) by -= Math.PI * 2;
  const n = pieces(Math.abs(by) * Math.max(rx, ry));
  for (let i = 1; i < n; i++) {
    const at = from + (by * i) / n;
    const [p, q] = [rx * Math.cos(at), ry * Math.sin(at)];
    put(cos * p - sin * q + cx, sin * p + cos * q + cy);
  }
  put(ex, ey);
}

const pieces = (long: number) => Math.min(MOST, Math.max(FEWEST, Math.ceil(long / EVERY)));

export function along(d: string): Along {
  const xs: number[] = [];
  const ys: number[] = [];
  const ends: number[] = [];
  let [x, y, long] = [0, 0, 0];
  const put: Put = (nx, ny) => {
    long += Math.hypot(nx - x, ny - y);
    [x, y] = [nx, ny];
    xs.push(x);
    ys.push(y);
    ends.push(long);
  };
  let begun: [number, number] = [0, 0];
  /** The last handle, which a smooth bend goes on from, and what kind of bend it was. */
  let handle: [number, number] = [0, 0];
  let was = '';
  const bend = (...h: [number, number][]) => {
    const all = [[x, y] as [number, number], ...h];
    const reach = h.reduce(
      (sum, [px, py], i) =>
        sum +
        Math.hypot(px - (all[i] as [number, number])[0], py - (all[i] as [number, number])[1]),
      0,
    );
    const n = pieces(reach);
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const m = 1 - k;
      const w =
        h.length === 3 ? [m ** 3, 3 * m * m * k, 3 * m * k * k, k ** 3] : [m * m, 2 * m * k, k * k];
      put(
        w.reduce((sum, q, j) => sum + q * (all[j] as [number, number])[0], 0),
        w.reduce((sum, q, j) => sum + q * (all[j] as [number, number])[1], 0),
      );
    }
    handle = h[h.length - 2] as [number, number];
  };
  for (const [, letter = '', rest = ''] of d.matchAll(COMMAND)) {
    const what = letter.toUpperCase();
    const own = letter !== what;
    if (what === 'Z') {
      put(...begun);
      was = what;
      continue;
    }
    if (what === 'A') {
      for (const found of rest.matchAll(ARC)) {
        const v = found.slice(1).map(Number);
        if (own) [v[5], v[6]] = [(v[5] as number) + x, (v[6] as number) + y];
        arc([x, y], v, put);
      }
      was = what;
      continue;
    }
    const v = (rest.match(NUMBER) ?? []).map(Number);
    const each = LONG[what] as number;
    for (let i = 0; i + each <= v.length; i += each) {
      const q = v.slice(i, i + each);
      if (what === 'H') put((q[0] as number) + (own ? x : 0), y);
      else if (what === 'V') put(x, (q[0] as number) + (own ? y : 0));
      else {
        const dots: [number, number][] = [];
        for (let j = 0; j < each; j += 2)
          dots.push([(q[j] as number) + (own ? x : 0), (q[j + 1] as number) + (own ? y : 0)]);
        const [first] = dots as [[number, number]];
        if (what === 'M' && i === 0) {
          [x, y] = first;
          begun = first;
          put(x, y);
        } else if (what === 'M' || what === 'L') put(...first);
        else if (what === 'C' || what === 'Q') bend(...dots);
        else {
          const on = was === (what === 'S' ? 'C' : 'Q') || was === what;
          const mirrored: [number, number] = on ? [2 * x - handle[0], 2 * y - handle[1]] : [x, y];
          bend(mirrored, ...dots);
        }
      }
      was = what;
    }
  }
  let last = 1;
  return {
    length: long,
    at(s) {
      const n = ends.length;
      if (n < 2) return { x: xs[0] ?? 0, y: ys[0] ?? 0 };
      // Asked one after another as a rule: it goes on from where it was.
      if (s < (ends[last - 1] as number)) last = 1;
      while (last < n - 1 && (ends[last] as number) < s) last++;
      const [a, b] = [ends[last - 1] as number, ends[last] as number];
      const k = b > a ? Math.min(1, Math.max(0, (s - a) / (b - a))) : 1;
      const [x0, y0] = [xs[last - 1] as number, ys[last - 1] as number];
      return { x: x0 + ((xs[last] as number) - x0) * k, y: y0 + ((ys[last] as number) - y0) * k };
    },
  };
}
