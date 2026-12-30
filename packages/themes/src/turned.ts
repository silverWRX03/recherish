/** A path of a sheet's drawing somewhere else, and turned: what holds a whole picture together out of its pieces. */

/** Where something is, and how far it is turned, in degrees with the clock. */
export interface Spot {
  x: number;
  y: number;
  deg: number;
}
type Pt = readonly [number, number];

const n = (v: number) => (Math.round(v * 10) / 10).toString();

const LONG: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** The path moved, and every point it goes through or bends towards. */
export function turnedPath(d: string, { x, y, deg }: Spot): { d: string; through: Pt[] } {
  const a = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const at = (px: number, py: number): Pt => [x + px * cos - py * sin, y + px * sin + py * cos];
  const through: Pt[] = [];
  const out: string[] = [];
  let [cx, cy, sx, sy] = [0, 0, 0, 0];
  const say = (px: number, py: number) => {
    const p = at(px, py);
    through.push(p);
    return `${n(p[0])},${n(p[1])}`;
  };
  for (const [, letter = '', rest = ''] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const kind = letter.toUpperCase();
    const own = letter !== kind;
    // The two flags of an arc may stand without anything between them.
    const v =
      kind === 'A'
        ? [
            ...rest.matchAll(
              /\s*,?\s*(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([01])[\s,]*([01])[\s,]*(-?[\d.]+(?:e-?\d+)?)[\s,]*(-?[\d.]+(?:e-?\d+)?)/g,
            ),
          ].flatMap((m) => m.slice(1).map(Number))
        : (rest.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number);
    const step = LONG[kind];
    if (step === undefined) continue;
    if (step === 0) {
      out.push('Z');
      [cx, cy] = [sx, sy];
      continue;
    }
    for (let i = 0; i + step <= v.length; i += step) {
      const q = v.slice(i, i + step);
      const [ox, oy] = own ? [cx, cy] : [0, 0];
      if (kind === 'H' || kind === 'V') {
        if (kind === 'H') cx = ox + (q[0] as number);
        else cy = oy + (q[0] as number);
        out.push(`L${say(cx, cy)}`);
        continue;
      }
      if (kind === 'A') {
        const [rx, ry, lean, large, sweep, ex, ey] = q as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        const before = at(cx, cy);
        [cx, cy] = [ox + ex, oy + ey];
        const end = say(cx, cy);
        const last = through.at(-1) as Pt;
        // It bulges out no further than this from the middle between its ends.
        const [mx, my] = [(before[0] + last[0]) / 2, (before[1] + last[1]) / 2];
        const r = Math.max(rx, ry);
        const half = Math.hypot(last[0] - before[0], last[1] - before[1]) / 2;
        const far = Math.min(r + (large ? Math.sqrt(Math.max(0, r * r - half * half)) : 0), r * 2);
        const side = large ? far : Math.min(far, r - Math.sqrt(Math.max(0, r * r - half * half)));
        const [dx, dy] = [
          (last[1] - before[1]) / (half * 2 || 1),
          (before[0] - last[0]) / (half * 2 || 1),
        ];
        const way = sweep ? 1 : -1;
        through.push([mx + dx * side * way, my + dy * side * way]);
        out.push(`A${n(rx)},${n(ry)} ${n(lean + deg)} ${large} ${sweep} ${end}`);
        continue;
      }
      const points: string[] = [];
      for (let j = 0; j < step; j += 2)
        points.push(say(ox + (q[j] as number), oy + (q[j + 1] as number)));
      [cx, cy] = [ox + (q[step - 2] as number), oy + (q[step - 1] as number)];
      if (kind === 'M' && i === 0) [sx, sy] = [cx, cy];
      out.push(`${kind === 'M' && i > 0 ? 'L' : kind}${points.join(' ')}`);
    }
  }
  return { d: out.join(' '), through };
}
