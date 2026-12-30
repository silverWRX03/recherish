/**
 * One stroke of a brush, as a shape: it sets on round and full, is pressed a little here and less there, and where it
 * is lifted its hairs leave the paper one after another. The field's lines and the small drawings are painted with it.
 * And the pencil line that was there before it.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import { svg } from '../draw.ts';
import { weave } from './pixels.ts';

export type Dot = readonly [x: number, y: number];

const at = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`;

const STRAIGHT = /^M(-?[\d.]+)[ ,](-?[\d.]+) *L(-?[\d.]+)[ ,](-?[\d.]+)\s*$/;

/** The dots of a path, evenly spaced, one run for each piece of it. A run ends at a sharp corner, unless `whole`. */
export function runsOf(d: string, into: Element, every: number, whole = false): Dot[][] {
  const all: Dot[][] = [];
  const e = svg('path', {}, into);
  for (const piece of d.split(/(?=M)/)) {
    // A straight line needn't be measured by the browser, which takes its time over that.
    const line = STRAIGHT.exec(piece);
    if (line) {
      const [x0, y0, x1, y1] = line.slice(1).map(Number) as [number, number, number, number];
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / every));
      all.push(
        Array.from(
          { length: n + 1 },
          (_, i): Dot => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n],
        ),
      );
      continue;
    }
    e.setAttribute('d', piece);
    const long = e.getTotalLength();
    if (!(long > 0)) continue;
    const n = Math.max(2, Math.round(long / every));
    let run: Dot[] = [];
    for (let i = 0; i <= n; i++) {
      const { x, y } = e.getPointAtLength((long * i) / n);
      const [a, b] = [run[run.length - 2], run[run.length - 1]];
      if (!whole && a && b) {
        const was = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const turn = Math.abs(Math.sin((Math.atan2(y - b[1], x - b[0]) - was) / 2)) * 2;
        if (turn > 0.62) {
          if (run.length > 2) all.push(run);
          run = [b];
        }
      }
      run.push([x, y]);
    }
    if (run.length > 1) all.push(run);
  }
  e.remove();
  return all;
}

/** How long one brushful lasts on the ground, in widths of the stroke. */
const LASTS = [34, 62] as const;

/** A long line as so many strokes, each setting on a little before the one before it was lifted. */
export function brushfuls(run: readonly Dot[], width: number, seed: number, name: string): Dot[][] {
  const r = rng(seed, `your-name:${name}`);
  const step = Math.hypot(
    (run[1]?.[0] ?? 0) - (run[0]?.[0] ?? 0),
    (run[1]?.[1] ?? 0) - (run[0]?.[1] ?? 0),
  );
  const all: Dot[][] = [];
  const laps = Math.max(1, Math.round((width * 1.3) / Math.max(step, 0.1)));
  let from = 0;
  while (from < run.length - 1) {
    let to = from + Math.round((r.range(...LASTS) * width) / Math.max(step, 0.1));
    // What is left over is no stroke of its own.
    if (run.length - to < (LASTS[0] * width * 0.4) / Math.max(step, 0.1)) to = run.length;
    // No hand begins again right on the line.
    const [ox, oy] = [r.range(-0.07, 0.07) * width, r.range(-0.07, 0.07) * width];
    all.push(run.slice(from, to + 1).map(([x, y]): Dot => [x + ox, y + oy]));
    from = to - laps;
    if (to >= run.length) break;
  }
  return all;
}

/** One stroke of the brush: `upTo` says what of it is there, 0..1. */
export interface Brushstroke {
  long: number;
  upTo(k: number): string;
}

export function brushstroke(
  run: readonly Dot[],
  width: number,
  seed: number,
  name: string,
): Brushstroke {
  const r = rng(seed, `your-name:${name}`);
  const [slow, rag] = [weave('laid', 8, 3), weave('rag', 24, 4)];
  const own = r.next() * 256;
  const n = run.length;
  const away: number[] = [0];
  for (let i = 1; i < n; i++) {
    const [a, b] = [run[i - 1] as Dot, run[i] as Dot];
    away.push((away[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const long = away[n - 1] as number;
  // The end of a circle goes over its beginning.
  const dots = run.map(([x, y], i) => {
    const [a, b] = [run[Math.max(0, i - 1)] as Dot, run[Math.min(n - 1, i + 1)] as Dot];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x, y, tx: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l, s: away[i] as number };
  });
  const tail = Math.min(long * 0.45, width * 4);
  const halfAt = (s: number, side: number): number => {
    const w = s / width;
    const pressed = 1 + slow.at(w * 5 + own, own) * 0.2 + 0.14 * Math.exp(-((w / 0.9) ** 2));
    const uneven = rag.at(w * 9 + own, side * 60 + own) * 0.13;
    const lifted = 1 - 0.3 * smoothstep(long - tail, long, s);
    // It sets on round, though never quite.
    const sets = Math.sqrt(clamp((s + width * 0.03) / (width * 0.4), 0, 1));
    return (width / 2) * (pressed * lifted + uneven) * (0.35 + 0.65 * sets);
  };
  const place = (i: number, off: number) => {
    const d = dots[i] as (typeof dots)[number];
    return at(d.x - d.ty * off, d.y + d.tx * off);
  };
  /** The tips of the hairs, from the left side to the right. */
  const hairs = Math.max(3, Math.min(7, Math.round(3 + width / 14)));
  const reach = Array.from({ length: hairs * 2 - 1 }, (_, i) =>
    i % 2 ? -r.range(0.2, 1.1) : r.range(0, 1.25) * (i === 0 || i === hairs * 2 - 2 ? 0.5 : 1),
  );
  // Where the hairs part the ground is seen: most of all toward the end.
  const parts = Array.from({ length: Math.min(40, Math.round(long / width / 1.6)) }, () => {
    const late = r.next() < 0.55;
    const middle = late ? long - r.next() ** 1.4 * tail * 1.6 : r.next() * long;
    const reaches = width * r.range(0.5, late ? 1.9 : 1.2);
    return {
      from: Math.max(width * 0.5, middle - reaches),
      to: Math.min(long - width * 0.05, middle + reaches),
      off: r.range(-0.36, 0.36),
      wide: r.range(0.018, 0.05) * (late ? 1.5 : 1),
    };
  }).filter((p) => p.to - p.from > width * 0.4);
  const slits = parts.map((p) => {
    const mine = dots.flatMap((d, i) => (d.s >= p.from && d.s <= p.to ? [i] : []));
    if (mine.length < 3) return { to: p.to, d: '' };
    const off = (i: number, side: number) => {
      const k = mine.indexOf(i) / (mine.length - 1);
      return (p.off + side * p.wide * Math.sin(Math.PI * k)) * width;
    };
    // Wound the other way round than the stroke, so that it is a hole in it.
    const there = mine.map((i) => place(i, off(i, -1)));
    const back = [...mine].reverse().map((i) => place(i, off(i, 1)));
    return { to: p.to, d: `M${[...there, ...back].join('L')}Z` };
  });
  const [left, right] = [1, -1].map((side) =>
    dots.map((d, i) => place(i, side * halfAt(d.s, side))),
  ) as [string[], string[]];
  const end = dots[n - 1] as (typeof dots)[number];
  const tips = reach.map((k, i) => {
    const off = halfAt(long, 0) * (1 - (2 * i) / (reach.length - 1)) * 0.96;
    const on = k * width * 0.8;
    return at(end.x - end.ty * off + end.tx * on, end.y + end.tx * off + end.ty * on);
  });
  const whole = `M${[...left, ...tips, ...[...right].reverse()].join('L')}Z${slits.map((q) => q.d).join('')}`;
  return {
    long,
    upTo(k) {
      if (k >= 1) return whole;
      const s = k * long;
      let m = 0;
      while (m < n - 1 && (away[m + 1] as number) <= s) m++;
      if (m < 1) return '';
      const [a, b] = [dots[m] as (typeof dots)[number], width * 0.42];
      // The brush is still on the paper: there it is round.
      const round = [0.7, 0, -0.7].map((o) =>
        at(
          a.x - a.ty * o * b + a.tx * b * Math.sqrt(1 - o * o),
          a.y + a.tx * o * b + a.ty * b * Math.sqrt(1 - o * o),
        ),
      );
      const some = [...left.slice(0, m + 1), ...round, ...right.slice(0, m + 1).reverse()];
      return `M${some.join('L')}Z${slits.map((q) => (q.to < s ? q.d : '')).join('')}`;
    },
  };
}

/** What a pencil leaves on white paper. */
export const GRAPHITE = '#4b4a55';

/** A pencil's line along some dots: never quite on them, and a little further than it had to go. */
export function penciled(run: readonly Dot[], far: number, seed: number, name: string): string {
  const r = rng(seed, `your-name:pencil:${name}`);
  const sway = weave('laid', 8, 3);
  const [own, dx, dy] = [r.next() * 256, r.range(-1, 1) * far, r.range(-1, 1) * far];
  const every = Math.max(1, Math.floor(run.length / 160));
  const some = run.filter((_, i) => i % every === 0 || i === run.length - 1);
  const dots = some.map(([x, y], i): Dot => {
    const k = i * every * 1.7;
    return [x + dx + sway.at(k + own, own) * far * 0.8, y + dy + sway.at(own, k + own) * far * 0.8];
  });
  const [a, b] = [dots[0] as Dot, dots[1] as Dot];
  const [y, z] = [dots[dots.length - 2] as Dot, dots[dots.length - 1] as Dot];
  const past = (p: Dot, q: Dot, by: number): Dot => {
    const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
    return [p[0] + ((p[0] - q[0]) / l) * by, p[1] + ((p[1] - q[1]) / l) * by];
  };
  const out = [past(a, b, far * r.range(1, 5)), ...dots, past(z, y, far * r.range(1, 5))];
  return `M${out.map(([px, py]) => at(px, py)).join('L')}`;
}
