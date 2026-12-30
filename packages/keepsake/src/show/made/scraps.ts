/**
 * What is left on a sheet somebody cut a picture out of: slivers and corners of the papers, a snip that went too far,
 * a few pencil marks, and the folds the sheet was kept in. They lie along the line, away from photos and words.
 */
import { rng } from '@recherish/engine';
import type { Favorite } from '@recherish/themes';
import { groundColors } from '../colors.ts';
import { big, poly, show } from '../draw.ts';
import { type Area, type Drawn, nearly, type Stage } from '../stage.ts';
import { filled, type Heap, type Lay, rolled } from './bits.ts';
import { hexOf, rgbOf } from './coats.ts';
import { inLight, type Rgb } from './paint.ts';
import { type Dot, GRAPHITE } from './stroke.ts';

type Chance = ReturnType<typeof rng>;
const bright = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const moved = (all: readonly Dot[], x: number, y: number) =>
  all.map(([a, b]): Dot => [a + x, b + y]);
const turned = (all: readonly Dot[], x: number, y: number, a: number): Dot[] => {
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return all.map(([u, v]) => [x + u * cos - v * sin, y + u * sin + v * cos]);
};

/** A piece of paper that lies there: its shadow, its lit edge, and the paper itself. */
function sheet(heaps: readonly Heap[], all: readonly Dot[], size: number, c: Rgb): void {
  const at = (by: number) => `${poly(moved(all, by * 0.8, by))}Z`;
  for (const heap of heaps) {
    heap.add(at(8.5 * size), filled(0, '#140a0424'));
    heap.add(at(6 * size), filled(0, '#140a0430'));
    heap.add(at(3.4 * size), filled(0, '#140a0440'));
    heap.add(at(0), filled(2, hexOf(inLight(c, 1.32))));
    heap.add(at(1.7 * size), filled(3, hexOf(inLight(c, 0.98))));
  }
}

/** Triangles off a corner, slivers along an edge, and what a curve leaves. */
const offcuts: Lay = (heaps, r, x, y, size, c) => {
  for (let i = r.int(1, 3); i > 0; i--) {
    const kind = r.next();
    const [long, wide] = [r.range(34, 78) * size, r.range(12, 25) * size];
    const bow = r.range(0.2, 0.75) * long;
    const curved = [0, 0.25, 0.5, 0.75, 1];
    const shape: Dot[] =
      kind < 0.4
        ? [
            [-long / 2, wide * r.range(0.3, 0.7)],
            [long / 2, wide * r.range(-0.2, 0.9)],
            [long * r.range(-0.3, 0.3), -wide],
          ]
        : kind < 0.66
          ? [
              [-long * 0.8, -wide * 0.2],
              [long * 0.7, -wide * 0.42],
              [long * 0.86, wide * 0.16],
              [-long * 0.76, wide * 0.3],
            ]
          : [
              ...curved.map((k): Dot => [(k - 0.5) * long * 1.4, -4 * k * (1 - k) * bow]),
              ...curved.map((k): Dot => {
                const u = 1 - k;
                const thick = wide * 0.9 * Math.sin(Math.PI * (0.08 + u * 0.84));
                return [(u - 0.5) * long * 1.4, -4 * u * (1 - u) * bow + thick];
              }),
            ];
    const [px, py] = [x + r.range(-1, 1) * 66 * size, y + r.range(-1, 1) * 46 * size];
    sheet(heaps, turned(shape, px, py, r.next() * Math.PI * 2), size, c);
  }
};

/** Where the scissors went in a little too far: a slit, one side of which stands up. */
const snip: Lay = (heaps, r, x, y, size, c) => {
  const a = r.next() * Math.PI * 2;
  for (let i = r.int(1, 2); i > 0; i--) {
    const long = r.range(62, 120) * size * (i === 2 ? 0.55 : 1);
    const wide = r.range(4.5, 8) * size;
    const [ox, oy] = [x + (i - 1) * 30 * size, y + (i - 1) * 24 * size];
    const lens = (from: number, to: number, off: number): Dot[] => [
      ...[0, 0.3, 0.6, 0.85, 1].map((k): Dot => [(k - 0.5) * long, off + from * (1 - k) ** 0.8]),
      ...[0.85, 0.6, 0.3, 0].map((k): Dot => [(k - 0.5) * long, off + to * (1 - k) ** 0.8]),
    ];
    const cut = (d: Dot[]) => `${poly(turned(d, ox, oy, a + (i - 1) * 0.12))}Z`;
    for (const heap of heaps) {
      heap.add(cut(lens(-wide, wide * 1.6, 0)), filled(0, '#140a0426'));
      heap.add(cut(lens(-wide * 0.5, wide * 0.5, 0)), filled(4, '#120a06b8'));
      heap.add(cut(lens(-wide * 0.95, -wide * 0.42, 0)), filled(5, hexOf(inLight(c, 1.42))));
    }
  }
};

/** Somebody measured here before anything was cut. */
function pencil(ink: string): Lay {
  return (heaps, r, x, y, size) => {
    const a = r.range(-0.5, 0.5);
    const line = (dots: readonly Dot[], wide = 3.4) => {
      const shaky = dots.map(([u, v]): Dot => [u + r.range(-1.4, 1.4), v + r.range(-1.4, 1.4)]);
      const d = poly(
        turned(shaky, x, y, a).map(([u, v]): Dot => [x + (u - x) * size, y + (v - y) * size]),
      );
      for (const heap of heaps) heap.add(d, rolled(6, ink, wide * size));
    };
    const kind = r.next();
    if (kind < 0.3) {
      // A place marked with a cross.
      line([
        [-19, -17],
        [2, 1],
        [18, 19],
      ]);
      line([
        [17, -19],
        [0, 2],
        [-20, 17],
      ]);
    } else if (kind < 0.62) {
      // As long as this: a line, and a tick at each of its ends.
      const half = r.range(62, 110);
      line([
        [-half, 0],
        [0, 1],
        [half, 0],
      ]);
      line([
        [-half, -15],
        [-half + 1, 14],
      ]);
      line([
        [half, -14],
        [half - 1, 15],
      ]);
    } else if (kind < 0.86) {
      // Where to cut.
      const all = r.int(4, 7);
      for (let i = 0; i < all; i++)
        line([
          [i * 32 - all * 16, 0],
          [i * 32 - all * 16 + 18, 0.5],
        ]);
    } else {
      // Tried out, and then once more beside it.
      const curve = (off: number) =>
        [-1, -0.6, -0.2, 0.2, 0.6, 1].map((k): Dot => [k * 74, off + k * k * 42]);
      line(curve(0));
      line(curve(7), 2.4);
    }
  };
}

/** What an eraser leaves: a paler place where something was drawn before, and crumbs of it, rolled up and gray. */
const crumbs: Lay = (heaps, r, x, y, size, c) => {
  const way = r.next() * Math.PI;
  const [cos, sin] = [Math.cos(way), Math.sin(way)];
  // Whatever was there, not all of it is gone: gray that was rubbed to and fro.
  const was = (off: number, long: number): Dot[] => {
    const [ox, oy] = [x - sin * off * size, y + cos * off * size];
    return [-1, 0, 1].map(
      (k): Dot => [
        ox + (cos * k * long - sin * k * k * 9) * size,
        oy + (sin * k * long + cos * k * k * 9) * size,
      ],
    );
  };
  const strokes = Array.from({ length: 4 }, (_, i) => was(i * 13 - 20, r.range(34, 62)));
  for (const heap of heaps)
    for (const d of strokes) {
      heap.add(poly(d), rolled(0, `${GRAPHITE}0d`, 21 * size));
      heap.add(poly(d), rolled(1, `${GRAPHITE}0d`, 11 * size));
    }
  for (let i = r.int(5, 10); i > 0; i--) {
    // They were rubbed away from it, to one side.
    const far = r.range(16, 70) * size;
    const [px, py] = [
      x - sin * far + r.range(-1, 1) * 62 * size * cos,
      y + cos * far + r.range(-1, 1) * 62 * size * sin,
    ];
    const [a, half, bow] = [way + r.range(-0.7, 0.7), r.range(6, 15) * size, r.range(-0.7, 0.7)];
    const wide = r.range(5.5, 9) * size;
    const worm = (off: number) =>
      poly(
        [-1, -0.4, 0.3, 1].map((k): Dot => {
          const [u, v] = [k * half, bow * (1 - k * k) * half];
          return [
            px + u * Math.cos(a) - v * Math.sin(a) + off * 0.7,
            py + u * Math.sin(a) + v * Math.cos(a) + off,
          ];
        }),
      );
    const own = inLight(c, r.range(0.66, 1));
    for (const heap of heaps) {
      heap.add(worm(2.6 * size), rolled(2, '#140a0438', wide));
      heap.add(worm(0), rolled(3, hexOf(inLight(own, 0.66)), wide));
      heap.add(worm(-0.7 * size), rolled(4, hexOf(own), wide * 0.72));
      heap.add(worm(-1.3 * size), rolled(5, hexOf(inLight(own, 1.25)), wide * 0.3));
    }
  }
};
/** The eraser on the end of the pencil, with some of the graphite in it. */
export const rubbedOut = (): [Lay, Rgb] => [crumbs, [226, 176, 166]];

/** What lies on this sheet: how often each, and of what color. */
export function scrapsOn(fav: Favorite, part: number, r: Chance): [Lay, Rgb] {
  const [light] = groundColors(fav.ground, part).map(rgbOf) as [Rgb, Rgb];
  const k = r.next();
  if (k < 0.4) return [pencil(bright(light) > 96 ? `${GRAPHITE}a8` : '#f3eee68c'), light];
  if (k < 0.52) return [snip, light];
  const own = [
    ...fav.line.strokes.filter((s) => s.width > 40 && s.color.length <= 7).map((s) => s.color),
    fav.titles.accent,
    fav.drawings.color,
    ...fav.colors,
  ].map((c) => rgbOf(c.slice(0, 7)));
  // Not what can hardly be seen on it.
  const far = own.filter((c) => Math.hypot(...c.map((v, i) => v - (light[i] as number))) > 90);
  return [offcuts, far.length ? (far[r.int(0, far.length - 1)] as Rgb) : light];
}

/** How far apart the folds are, times how large the story is: about one is in the picture as the camera goes along. */
const FOLDS = { across: 3700, down: 3300 };

/** The sheet was folded before, like a map: at each fold one side catches the light and the other doesn't. */
export function folds(
  stage: Stage,
  act: { left: number | null; right: number | null },
  name: string,
  /** All the ground there is, where nothing stands round the sheet: then a fold goes on to the end of it. */
  whole: Area | null,
): Drawn {
  const { field, scale } = stage.plan;
  const r = rng(stage.seed, `your-name:folds:${name}`);
  const L = act.left ?? whole?.x ?? field.minX - 200;
  const R = act.right ?? (whole ? whole.x + whole.w : field.maxX + 200);
  const [T, D] = whole ? [whole.y, whole.y + whole.h] : [field.minY - 200, field.maxY + 200];
  const all: { e: HTMLElement; when: ReturnType<typeof nearly> }[] = [];
  const crease = (at: number, along: boolean) => {
    const wide = 460 * scale;
    // A fold goes up or down, and light falls from the upper left.
    const up = r.next() < 0.5;
    const [lit, deep] = ['rgba(255,250,238,', 'rgba(24,12,6,'];
    const [near, off] = up ? [lit, deep] : [deep, lit];
    const share = (c: string, k: number) => `${c}${(c === lit ? k * 0.8 : k).toFixed(3)})`;
    const area = along
      ? { x: L, y: at - wide / 2, w: R - L, h: wide }
      : { x: at - wide / 2, y: T, w: wide, h: D - T };
    const e = big(stage.under, 'show-fold', area, 4 * scale, {
      background: `linear-gradient(${along ? 'to bottom' : 'to right'}, ${[
        `${share(near, 0)} 0%`,
        `${share(near, 0.05)} 34%`,
        `${share(near, 0.15)} 49%`,
        `${share(near, 0.26)} 49.7%`,
        `${share(off, 0.26)} 50.3%`,
        `${share(off, 0.13)} 51%`,
        `${share(off, 0.045)} 66%`,
        `${share(off, 0)} 100%`,
      ].join(', ')})`,
    });
    all.push({ e, when: nearly(area, stage.views) });
  };
  const step = FOLDS.across * scale;
  const first = field.minX + step * r.range(0.35, 0.65);
  for (let x = first; x < field.maxX - step * 0.25; x += step)
    if (x > L + 300 * scale && x < R - 300 * scale) crease(x, false);
  const [top, high] = [field.minY - 200, field.maxY - field.minY + 400];
  const down = Math.max(1, Math.round(high / (FOLDS.down * scale)) - 1);
  for (let i = 1; i <= down; i++) crease(top + (high * i) / (down + 1), true);
  return {
    draw({ t }) {
      for (const { e, when } of all)
        show(
          e,
          when.some(([from, to]) => t >= from && t <= to),
        );
    },
  };
}
