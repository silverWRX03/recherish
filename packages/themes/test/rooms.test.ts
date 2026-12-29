/** Where photos live inside a drawing, none of its lines runs under them (Decided #53). */
import { describe, expect, it } from 'vitest';
import { FAVORITES } from '../src/index.ts';
import { thingsOf } from '../src/nests.ts';

type At = [number, number];
const STEPS = 24;

/** The points along a path, close to each other: enough to see what it runs through. */
function along(d: string): At[][] {
  const t = d.match(/[a-z]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const lines: At[][] = [];
  let i = 0;
  let command = '';
  let now: At = [0, 0];
  let first: At = [0, 0];
  let line: At[] = [];
  const next = () => Number(t[i++]);
  const own = () => command === command.toLowerCase();
  const point = (): At => {
    const [x, y] = [next(), next()];
    return own() ? [now[0] + x, now[1] + y] : [x, y];
  };
  const curve = (of: (u: number) => At) => {
    for (let k = 1; k <= STEPS; k++) line.push(of(k / STEPS));
  };
  while (i < t.length) {
    if (/[a-z]/i.test(t[i] as string)) command = t[i++] as string;
    const from = now;
    switch (command.toUpperCase()) {
      case 'M':
        now = point();
        first = now;
        line = [now];
        lines.push(line);
        command = own() ? 'l' : 'L';
        break;
      case 'L':
        now = point();
        line.push(now);
        break;
      case 'H':
        now = [own() ? now[0] + next() : next(), now[1]];
        line.push(now);
        break;
      case 'V':
        now = [now[0], own() ? now[1] + next() : next()];
        line.push(now);
        break;
      case 'C': {
        const [a, b, to] = [point(), point(), point()];
        const at = (n: 0 | 1, u: number) =>
          (1 - u) ** 3 * from[n] +
          3 * (1 - u) ** 2 * u * a[n] +
          3 * (1 - u) * u ** 2 * b[n] +
          u ** 3 * to[n];
        curve((u) => [at(0, u), at(1, u)]);
        now = to;
        break;
      }
      case 'Q': {
        const [a, to] = [point(), point()];
        const at = (n: 0 | 1, u: number) =>
          (1 - u) ** 2 * from[n] + 2 * (1 - u) * u * a[n] + u ** 2 * to[n];
        curve((u) => [at(0, u), at(1, u)]);
        now = to;
        break;
      }
      case 'A': {
        const [rx, ry] = [next(), next()];
        next();
        const [large, sweep] = [next(), next()];
        const to = point();
        const [dx, dy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
        const grow = Math.max(1, Math.hypot(dx / rx, dy / ry));
        const [a, b] = [rx * grow, ry * grow];
        const off = (a * dy) ** 2 + (b * dx) ** 2;
        const q = Math.sqrt(Math.max(0, ((a * b) ** 2 - off) / off)) * (large === sweep ? -1 : 1);
        const [cx, cy] = [(q * a * dy) / b, (-q * b * dx) / a];
        const start = Math.atan2((dy - cy) / b, (dx - cx) / a);
        let turn = Math.atan2((-dy - cy) / b, (-dx - cx) / a) - start;
        if (sweep && turn < 0) turn += 2 * Math.PI;
        if (!sweep && turn > 0) turn -= 2 * Math.PI;
        curve((u) => [
          cx + (from[0] + to[0]) / 2 + a * Math.cos(start + turn * u),
          cy + (from[1] + to[1]) / 2 + b * Math.sin(start + turn * u),
        ]);
        now = to;
        break;
      }
      case 'Z':
        now = first;
        line.push(now);
        break;
      default:
        throw new Error(`${command} in ${d}`);
    }
  }
  return lines;
}

/** How near the line from one point to the next comes to the middle, where 1 is the edge of the room. */
function nearest(a: At, b: At, [x, y]: readonly [number, number], w: number, h: number): number {
  let least = Number.POSITIVE_INFINITY;
  for (let u = 0; u <= 1; u += 1 / STEPS) {
    const across = Math.abs(a[0] + (b[0] - a[0]) * u - x) / (w / 2);
    const down = Math.abs(a[1] + (b[1] - a[1]) * u - y) / (h / 2);
    least = Math.min(least, Math.max(across, down));
  }
  return least;
}

const drawn = FAVORITES.flatMap((f) =>
  thingsOf(f).flatMap((thing) => {
    const strokes = f.drawings.set[thing.name ?? '']?.strokes;
    return thing.kind === 'drawing' && strokes ? [{ of: f.id, thing, strokes }] : [];
  }),
);

describe('the room in a drawing', () => {
  it.each(drawn.map((d) => [d.of, d.thing.name, d] as const))('%s: %s', (_, __, d) => {
    const { at, w, h } = d.thing.room;
    for (const [i, stroke] of d.strokes.entries())
      for (const line of along(stroke))
        for (const [k, to] of line.entries()) {
          const from = line[k - 1];
          if (from) expect(nearest(from, to, at, w, h), `line ${i + 1}`).toBeGreaterThan(1.1);
        }
  });
});
