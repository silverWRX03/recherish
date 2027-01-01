/**
 * Little bits of clay. Around the line lies what is left when something is made of it: crumbs, dents of a tool, and on
 * grass or earth pebbles and pinched tufts. At the end pellets, short rolls and curls fall instead of paper. Each is a
 * few numbers from the seed, and all of one color are one shape.
 */
import { clamp, lerp, rng } from '@recherish/engine';
import type { ActPlan, Favorite } from '@recherish/themes';
import { groundColors } from '../colors.ts';
import { poly, put, show, svg } from '../draw.ts';
import { bareIn } from '../ground.ts';
import { inSteps } from '../runners.ts';
import { type Drawn, nearBy, type Placed, type SceneBuild, type Stage } from '../stage.ts';
import { hexOf, rgbOf, TOWARD } from './coats.ts';
import { clear, onLine, round } from './drops.ts';
import { growing } from './grass.ts';
import { inLight, type Rgb } from './paint.ts';
import { rubbedOut, scrapsOn } from './scraps.ts';
import type { Dot } from './stroke.ts';

type Chance = ReturnType<typeof rng>;
const n = (v: number) => v.toFixed(1);

/** The coats of a thin roll: how wide each is, how far toward the light it lies, and in how much of it. */
export const THIN_ROLL = [
  [1, 0, 0.58],
  [0.86, 0.05, 0.8],
  [0.68, 0.1, 0.96],
  [0.44, 0.17, 1.08],
  [0.2, 0.23, 1.2],
] as const;
/** The same for a lump, whose size is its radius. */
const LUMP = [
  [1, 0, 0.58],
  [0.86, 0.09, 0.82],
  [0.64, 0.2, 1],
  [0.34, 0.34, 1.16],
] as const;
/** What falls at the end is seen from afar. */
const FEW = [0, 2, 3] as const;
const SHADE = '#1a0d0640';

/** A lump that was rolled between two fingers, and is nearly round. */
function lump(x: number, y: number, r: number, uneven: readonly number[]): string {
  const all = uneven.length;
  const dot = (i: number): Dot => {
    const a = (i / all) * Math.PI * 2;
    const far = r * (uneven[i % all] as number);
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  };
  const mid = (a: Dot, b: Dot) => `${n((a[0] + b[0]) / 2)},${n((a[1] + b[1]) / 2)}`;
  let d = `M${mid(dot(all - 1), dot(0))}`;
  for (let i = 0; i < all; i++) {
    const p = dot(i);
    d += `Q${n(p[0])},${n(p[1])} ${mid(p, dot(i + 1))}`;
  }
  return `${d}Z`;
}
const unevenly = (r: Chance, much: number) =>
  Array.from({ length: 9 }, () => 1.04 + (r.next() - 0.5) * much);
/** A petal: twice as long as it is wide, whichever way it lies. */
const petal = (r: Chance) => {
  const way = r.next() * Math.PI;
  return Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 - way;
    return 1.22 / Math.hypot(Math.cos(a) * 0.72, Math.sin(a) * 1.6);
  });
};

// ---- Around the line ----------------------------------------------------------------------------------------

/** Paths by the coat they belong to, in the order in which they lie on each other. */
export class Heap {
  private readonly all = new Map<string, { d: string; at: Record<string, string | number> }>();

  add(d: string, at: Record<string, string | number>): void {
    const key = JSON.stringify(at);
    const one = this.all.get(key);
    if (one) one.d += d;
    else this.all.set(key, { d, at });
  }

  /** Lays them down, what lies lowest first. */
  lay(g: SVGGElement): void {
    const rank = (at: Record<string, string | number>) => Number(at['data-coat']);
    for (const { d, at } of [...this.all.values()].sort((a, b) => rank(a.at) - rank(b.at)))
      svg('path', { ...at, d }, g);
  }
}

export const filled = (coat: number, fill: string) => ({ 'data-coat': coat, fill, stroke: 'none' });
export const rolled = (coat: number, stroke: string, wide: number) => ({
  'data-coat': coat,
  fill: 'none',
  stroke,
  'stroke-width': Number(wide.toFixed(1)),
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
});

export type Lay = (
  heaps: readonly Heap[],
  r: Chance,
  x: number,
  y: number,
  size: number,
  c: Rgb,
) => void;

/** A few round ones side by side, a large one and small ones. */
const lumps: Lay = (heaps, r, x, y, size, c) => {
  for (let i = r.int(2, 4), k = 1; i > 0; i--, k = r.range(0.3, 0.62)) {
    const own = unevenly(r, 0.24);
    const s = 17 * size * k;
    const [px, py] =
      k === 1 ? [x, y] : [x + r.range(-1, 1) * 52 * size, y + r.range(-0.7, 1) * 38 * size];
    for (const heap of heaps) {
      heap.add(lump(px + s * 0.34, py + s * 0.44, s * 1.06, own), filled(0, SHADE));
      for (const [coat, [part, lean, light]] of LUMP.entries()) {
        const [dx, dy] = [TOWARD.x * lean * s, TOWARD.y * lean * s];
        heap.add(lump(px + dx, py + dy, s * part, own), filled(coat + 1, hexOf(inLight(c, light))));
      }
    }
  }
};

/** Thin rolls: blades that were pinched out of the ground, or the foam on a wave. */
function strands(heaps: readonly Heap[], all: readonly (readonly Dot[])[], wide: number, c: Rgb) {
  for (const dots of all) {
    const at = (lean: number) =>
      poly(dots.map(([x, y]): Dot => [x + TOWARD.x * lean * wide, y + TOWARD.y * lean * wide]));
    for (const heap of heaps) {
      heap.add(at(-0.5), rolled(0, SHADE, wide * 1.1));
      for (const [coat, [part, lean, light]] of THIN_ROLL.entries())
        heap.add(at(lean), rolled(coat + 1, hexOf(inLight(c, light)), wide * part));
    }
  }
}

const tuft: Lay = (heaps, r, x, y, size, c) => {
  const blades = r.int(3, 5);
  strands(
    heaps,
    Array.from({ length: blades }, (_, i) => {
      const lean = ((i + 0.5) / blades - 0.5) * 1.5 + r.range(-0.12, 0.12);
      const long = (60 - Math.abs(lean) * 17 + r.range(0, 14)) * size;
      const foot = (i - (blades - 1) / 2) * 7 * size;
      return [0, 0.35, 0.7, 1].map(
        (k): Dot => [
          x + foot + Math.sin(lean * (0.5 + k * 0.7)) * long * k,
          y - Math.cos(lean) * long * k,
        ],
      );
    }),
    14 * size,
    c,
  );
};

const foam: Lay = (heaps, r, x, y, size, c) => {
  const bow = r.range(0.35, 0.7);
  strands(
    heaps,
    Array.from({ length: r.int(1, 2) }, (_, i) => {
      const half = r.range(34, 62) * size * (i ? 0.6 : 1);
      return [-1, -0.6, -0.2, 0.2, 0.6, 1].map(
        (k): Dot => [x + i * 30 * size + k * half, y + i * 24 * size - (1 - k * k) * half * bow],
      );
    }),
    11 * size,
    c,
  );
};

/** Where a tool was set down a few times: each dent has a dark side, and one on which the light falls. */
const dents: Lay = (heaps, r, x, y, size, c) => {
  const [pale, deep] = [hexOf(inLight(c, 1.4)), hexOf(inLight(c, 0.3))];
  const turn = r.range(-1.2, 1.2);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const long = r.range(17, 28) * size;
  const wide = 13 * size;
  for (let i = r.int(2, 4) - 1; i >= 0; i--) {
    const [ax, ay] = [x + cos * i * 29 * size, y + sin * i * 29 * size];
    const l = long * r.range(0.86, 1.1);
    const at = (off: number) =>
      poly([
        [ax - sin * l - TOWARD.x * off * wide, ay + cos * l - TOWARD.y * off * wide],
        [ax + sin * l - TOWARD.x * off * wide, ay - cos * l - TOWARD.y * off * wide],
      ]);
    for (const heap of heaps) {
      heap.add(at(0.34), rolled(0, `${pale}50`, wide));
      heap.add(at(0.2), rolled(1, `${pale}48`, wide));
      heap.add(at(0), rolled(2, `${deep}3c`, wide));
      heap.add(at(-0.1), rolled(3, `${deep}38`, wide * 0.72));
      heap.add(at(-0.2), rolled(4, `${deep}38`, wide * 0.4));
    }
  }
};

/** What lies on a ground: how often each, and what it is made of. */
function lyingOn({ ground, line, titles }: Favorite, part: number, r: Chance): [Lay, Rgb] {
  const [light, dark] = groundColors(ground, part).map(rgbOf) as [Rgb, Rgb];
  const toward = (to: Rgb, k: number) => light.map((c, i) => lerp(c, to[i] as number, k)) as never;
  const k = r.next();
  if (ground.surface === 'water') return [foam, toward([255, 255, 255], 0.6)];
  if (ground.surface === 'grass' || ground.surface === 'clay') {
    if (ground.surface === 'grass' && k < 0.5) return [tuft, toward([255, 255, 160], 0.12)];
    if (k < 0.92) return [lumps, toward([196, 186, 172], 0.72)];
    return [dents, dark];
  }
  if (k < 0.16) return [dents, dark];
  // Not what is nearly black: that would be dirt.
  const bright = (c: string) => rgbOf(c).reduce((sum, v) => sum + v, 0) > 230;
  const own = [...line.strokes.map((s) => s.color.slice(0, 7)), titles.accent].filter(bright);
  const colors = own.length ? own : [ground.colors[0] as string];
  return [lumps, rgbOf(colors[r.int(0, colors.length - 1)] as string)];
}

/** What is left lies along the line, on both its sides, and away from every photo and every word. */
export function leftOver(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan, track, weight } = stage;
  const { course } = track;
  const all: { e: SVGSVGElement; seen: (t: number) => boolean }[] = [];
  // At the end all of them are seen at once, and very small: then they are one picture.
  const from = stage.smallFrom;
  const together = new Heap();
  for (const [i, act] of plan.acts.entries()) {
    const fav = stage.fav(act as ActPlan);
    const cut = stage.ofPaper(fav) && fav.drawings.cut;
    const made = stage.madeOf(fav);
    const r = rng(stage.seed, `your-name:bits:${i}`);
    /** What lies in this part, and how often. */
    const lies = (part: number) =>
      fav.line.material === 'graphite' && (!made || made === 'real')
        ? rubbedOut()
        : cut
          ? scrapsOn(fav, part, r)
          : made === 'clay'
            ? lyingOn(fav, part, r)
            : made === 'real'
              ? growing(fav, r)
              : null;
    if (!lies(0)) continue;
    const bare = made === 'real' ? bareIn(stage, act as ActPlan) : () => false;
    const half = (Math.max(...fav.line.strokes.map((s) => s.width)) / 2) * weight;
    for (let s = act.from + r.range(0, 400); s < act.to; s += r.range(560, 1250)) {
      const [p, h] = [course.at(s), course.heading(s)];
      const side = r.next() < 0.5 ? -1 : 1;
      const off = (half + 70 * weight) * r.range(1.3, 6);
      const [x, y] = [p.x - h.y * off * side, p.y + h.x * off * side];
      const part =
        plan.stretches?.find((q) => (q.left ?? -1e9) <= x && x < (q.right ?? 1e9))?.part ?? i;
      const [lay, c] = lies(part) as [Lay, Rgb];
      const size = r.range(0.8, 1.25) * weight;
      const far = 90 * size;
      if (!clear(stage, placed, x, y, far) || onLine(stage, x, y, far + half) || bare(x, y))
        continue;
      const own = new Heap();
      lay([own, together], r, x, y, size, c);
      const g = stage.ink('show-bits', 1);
      own.lay(g);
      all.push({
        e: g.ownerSVGElement as SVGSVGElement,
        seen: nearBy({ x: x - far, y: y - far, w: far * 2, h: far * 2 }, stage.views),
      });
    }
  }
  const once = stage.ink('show-bits', 2, '', 1, stage.under, 1.2e6);
  together.lay(once);
  return {
    draw({ t }) {
      for (const { e, seen } of all) show(e, t < from && seen(t));
      show(once.ownerSVGElement as SVGSVGElement, t >= from);
    },
  };
}

// ---- What falls at the end -----------------------------------------------------------------------------------

interface Bit {
  /** A pellet, else a roll that goes round so many times. */
  uneven: readonly number[] | null;
  round: number;
  x: number;
  y: number;
  r: number;
  turn: number;
  from: Dot;
  at: number;
  flies: number;
  color: number;
}
/** Clay hardly bounces: once, for so long and so high for its size. */
const HOPS = { sec: 0.25, high: 1.5 };

/** The middle of a short roll, or of a curl. */
function bent({ round: goes, turn }: Bit, x: number, y: number, r: number, more: number): Dot[] {
  const all = goes > 0.4 ? 21 : 5;
  const [cos, sin] = [Math.cos(turn + more), Math.sin(turn + more)];
  return Array.from({ length: all }, (_, i) => {
    const k = i / (all - 1);
    const a = k * goes * Math.PI * 2;
    // A curl is wound around itself, and a roll only bent a little.
    const [u, v] =
      goes > 0.4
        ? [Math.cos(a) * r * (0.42 + k * 1.05), Math.sin(a) * r * (0.42 + k * 1.05)]
        : [(k - 0.5) * r * 3.4, Math.sin(k * Math.PI) * r * goes * 2];
    return [x + u * cos - v * sin, y + u * sin + v * cos];
  });
}

function fall(stage: Stage, bits: readonly Bit[], colors: readonly string[], most: number): Drawn {
  const g = stage.ink('show-bits', 1, '', 1, stage.under, most);
  // Rolls of one shower are all as thick.
  const wide = (bits.reduce((sum, q) => sum + q.r, 0) / bits.length) * 0.8;
  const coats = FEW.map((i) => LUMP[i]);
  /** One path for each coat of a color: those that lie still, and those that are on their way. */
  const [still, moving] = [0, 1].map(() => ({
    shade: svg('path', { fill: SHADE, stroke: 'none' }, g),
    lying: svg('path', rolled(0, SHADE, wide), g),
    coats: coats.map(([part, , light]) =>
      colors.map((color) => {
        const c = hexOf(inLight(rgbOf(color), light));
        return [svg('path', filled(1, c), g), svg('path', rolled(1, c, wide * part), g)] as const;
      }),
    ),
  })) as [Shower, Shower];
  const reach = bits.map((q) => round(q.x, q.y, q.r * 3)).join('');
  svg('path', { d: reach, fill: 'none', stroke: 'none' }, g);
  const first = Math.min(...bits.map((q) => q.at - q.flies));
  const done = Math.max(...bits.map((q) => q.at)) + HOPS.sec + 0.1;
  let last = Number.NaN;
  let there = -1;
  const lay = (into: Shower, some: readonly (readonly [Bit, number])[]) => {
    let [shade, lying] = ['', ''];
    const paths = coats.map(() => colors.map(() => ['', ''] as [string, string]));
    for (const [q, since] of some) {
      // It comes from close to the eye: large at first, and smaller the further down it is.
      const k = clamp(1 + since / q.flies, 0, 1);
      const hop = clamp(since / HOPS.sec, 0, 1);
      const up = since < 0 ? (1 - k) * 9 : 4 * hop * (1 - hop) * HOPS.high;
      const r = q.r * (since < 0 ? 0.92 + 0.9 * (1 - k) ** 1.5 : 1);
      const [x, y] = [
        lerp(q.from[0], q.x, k),
        lerp(q.from[1], q.y, k) - (since < 0 ? 0 : up * q.r),
      ];
      const more = (1 - k) * 5;
      // Its shadow runs along under it.
      const under = since < 0 ? y : q.y;
      const [sx, sy] = [x + q.r * (0.32 + up * 0.3), under + q.r * (0.42 + up * 0.4)];
      if (q.uneven) shade += lump(sx, sy, q.r, q.uneven);
      else lying += poly(bent(q, sx, sy, q.r, more));
      for (const [i, [part, lean]] of coats.entries()) {
        const own = (paths[i] as [string, string][])[q.color] as [string, string];
        const [dx, dy] = [TOWARD.x * lean, TOWARD.y * lean];
        if (q.uneven) own[0] += lump(x + dx * r, y + dy * r, r * part, q.uneven);
        else own[1] += poly(bent(q, x + dx * wide * 0.6, y + dy * wide * 0.6, r, more));
      }
    }
    put(into.shade, 'd', shade);
    put(into.lying, 'd', lying);
    for (const [i, by] of into.coats.entries())
      for (const [c, both] of by.entries())
        for (const j of [0, 1] as const)
          put(both[j], 'd', ((paths[i] as [string, string][])[c] as [string, string])[j]);
  };
  return {
    draw({ t }) {
      const on = t > first;
      show(g.ownerSVGElement as SVGSVGElement, on);
      const now = inSteps(Math.min(t, done));
      if (!on || now === last) return;
      last = now;
      const since = bits.map((q) => [q, now - q.at] as const).filter(([q, s]) => s >= -q.flies);
      const rests = since.filter(([, s]) => s >= HOPS.sec);
      lay(
        moving,
        since.filter(([, s]) => s < HOPS.sec),
      );
      if (rests.length === there) return;
      there = rests.length;
      lay(still, rests);
    },
  };
}
interface Shower {
  shade: SVGPathElement;
  lying: SVGPathElement;
  coats: (readonly [SVGPathElement, SVGPathElement])[][];
}

/** Over the end of the line first, and then over all of it. */
export const theBits =
  (placed: readonly Placed[], petals = false): SceneBuild =>
  (stage) => {
    const { plan, lastFav, weight } = stage;
    const r = rng(stage.seed, 'your-name:pellets');
    const colors = [...lastFav.colors];
    const { x: fx, y: fy } = plan.finish;
    const landed = stage.lastArrival() - 0.1;
    const one = (i: number) => {
      const kind = petals ? 0 : r.next();
      return {
        uneven: petals ? petal(r) : kind < 0.5 ? unevenly(r, 0.16) : null,
        round: kind < 0.74 ? r.range(0.05, 0.3) : r.range(1.1, 1.5),
        turn: r.next() * Math.PI * 2,
        color: i % colors.length,
      };
    };
    const half = (Math.max(...lastFav.line.strokes.map((s) => s.width)) / 2) * weight;
    const burst: Bit[] = [];
    for (let i = 0; i < 90 && burst.length < 24; i++) {
      const a = Math.PI + (r.next() - 0.5) * 4.4;
      const far = (330 + r.next() ** 0.8 * 1150) * weight;
      const [x, y] = [fx + Math.cos(a) * far, fy + Math.sin(a) * far * 0.72];
      const size = (15 + r.next() ** 2 * 16) * weight;
      const own = one(i);
      // Not on the line: the name is to be read.
      if (!clear(stage, placed, x, y, size) || onLine(stage, x, y, size + half)) continue;
      const flies = 0.26 + (far / weight / 1480) * 0.42;
      burst.push({ ...own, x, y, r: size, from: [fx, fy], at: landed + flies, flies });
    }
    const view = stage.views[stage.views.length - 1];
    const all: Bit[] = [];
    if (view) {
      const [w, h] = [view.maxX - view.minX, view.maxY - view.minY];
      for (let i = 0; i < 380 && all.length < 76; i++) {
        const size = (0.0024 + r.next() ** 2 * 0.0026) * w;
        const [x, y] = [
          view.minX + w * (0.05 + r.next() * 0.9),
          view.minY + h * (0.06 + r.next() * 0.86),
        ];
        const own = one(i);
        if (!clear(stage, placed, x, y, size) || onLine(stage, x, y, size * 1.7 + 90 * weight))
          continue;
        all.push({
          ...own,
          x,
          y,
          r: size,
          from: [x + (x - (view.minX + w / 2)) * 0.12, y - h * 0.18],
          at: stage.revealFrom + 1.5 + r.next() * 3.6,
          flies: 0.46 + r.next() * 0.16,
        });
      }
    }
    const drawn = [burst, all].flatMap((some) =>
      some.length ? [fall(stage, some, colors, 3.6e6)] : [],
    );
    return {
      draw(frame) {
        for (const d of drawn) d.draw(frame);
      },
    };
  };
