/**
 * A sheet's own drawing as a solid thing, for the program that follows the light (`trace.ts`): how high it stands at
 * every place, and what it is of there. The pieces are the ones Clay finds (`made/pieces.ts`); here each gets a form
 * and a stuff of its own (`stuffs.ts`), and no hand has pushed them about. Runs in the page.
 */
import {
  blownUp,
  both,
  draw,
  isShadow,
  type Lump,
  lumpsOf,
  type Mark,
  wide,
} from '../../packages/keepsake/src/show/made/clay.ts';
import type { Rgb } from '../../packages/keepsake/src/show/made/paint.ts';
import { paintsOf } from '../../packages/keepsake/src/show/made/picture.ts';
import { eyes, sameClay } from '../../packages/keepsake/src/show/made/pieces.ts';
import { type Field, field, soften } from '../../packages/keepsake/src/show/made/pixels.ts';
import type { FavoritePicture } from '../../packages/themes/src/favorite.ts';
import { type Of, type Stuff, stuffOf } from './stuffs.ts';

export interface SolidAsk {
  picture: FavoritePicture;
  of: Of;
  /** Squares of the grid for each of the drawing's units, and units of room round it. */
  fine: number;
  room: number;
  /** The colors that stand for somebody's own: skin, the team's two, the hair. Each with how light it is beside its first. */
  roles: { color: string; role: number; light: number }[];
  /** Shapes that are pieces of their own, whatever they lie on, by their place in the drawing. */
  apart?: readonly number[];
}

export interface Solid {
  w: number;
  h: number;
  /** For every square: how high, and which piece, from 1. */
  grid: Float32Array;
  pieces: Piece[];
  /** Where the grid begins, in the drawing's units, and how high the highest is. */
  left: number;
  top: number;
  highest: number;
  /** What is no solid: a net, a thread, a glow. */
  loose: Mark[];
}
export interface Piece {
  /** Its number among all there is on the drawing: what `stuffs.ts` calls it by. */
  n: number;
  stuff: Stuff;
  /** 0..1, not as a screen has it but as light has it. */
  color: readonly [number, number, number];
  role: number;
  was: string;
  at: readonly [number, number, number, number];
}

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const rgbOf = (color: string): Rgb =>
  [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as unknown as Rgb;
const light = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const far = (a: Rgb, b: Rgb) => {
  const [p, q] = [eyes(a), eyes(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** How far every inside square is from the edge. */
function inward({ w, h, v }: Field): Field {
  const out = field(w, h);
  const INF = 1e9;
  const n = Math.max(w, h);
  const [f, d, at, z] = [
    new Float64Array(n),
    new Float64Array(n),
    new Int32Array(n),
    new Float64Array(n + 1),
  ];
  const line = (long: number) => {
    let k = 0;
    at[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < long; q++) {
      let s: number;
      do {
        const r = at[k] as number;
        s = ((f[q] as number) + q * q - ((f[r] as number) + r * r)) / (2 * q - 2 * r);
      } while (s <= (z[k] as number) && k-- > 0);
      k++;
      at[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < long; q++) {
      while ((z[k + 1] as number) < q) k++;
      const r = at[k] as number;
      d[q] = (q - r) ** 2 + (f[r] as number);
    }
  };
  for (let i = 0; i < v.length; i++) out.v[i] = (v[i] as number) > 0.5 ? INF : 0;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = out.v[y * w + x] as number;
    line(h);
    for (let y = 0; y < h; y++) out.v[y * w + x] = d[y] as number;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out.v[y * w + x] as number;
    line(w);
    // Where the edge runs through a square is known from how much of it is covered.
    for (let x = 0; x < w; x++) out.v[y * w + x] = Math.sqrt(d[x] as number);
  }
  return out;
}

/**
 * Whether it is only a line round something, or a shine along it: drawn along the very edge of another, or in the middle
 * of a wider stroke. A real thing gets both from the light.
 */
function isLine(lump: Lump, all: readonly Lump[]): boolean {
  const [l, a, b] = eyes(lump.color as Rgb);
  const colored = Math.hypot(a, b);
  return lump.marks.every(({ s, kind }) => {
    if (kind !== 'stroke') return false;
    const mine = s.width ?? 1;
    return all.some((other) => {
      if (!other.color || other === lump) return false;
      const [m, c, d] = eyes(other.color);
      return other.marks.some(
        (o) =>
          o.s.d === s.d &&
          (o.kind === 'fill'
            ? l < 0.45 && l < m + 0.05
            : (o.s.width ?? 1) > mine &&
              l > m &&
              (colored < 0.04 || Math.hypot(a - c, b - d) < 0.1)),
      );
    });
  });
}

export function solidOf({ picture, of, fine, room, roles, apart }: SolidAsk): Solid {
  const [bx, by, bw, bh] = picture.box;
  const [left, top] = [bx - room, by - room];
  const [W, H] = [Math.ceil((bw + room * 2) * fine), Math.ceil((bh + room * 2) * fine)];
  const g = document.createElement('canvas').getContext('2d', {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  const finding = lumpsOf(picture, g, paintsOf(picture), apart);
  let step = finding.next();
  while (!step.done) step = finding.next();
  const lumps = step.value;
  const L = Math.max(bw, bh) * fine;
  g.canvas.width = W;
  g.canvas.height = H;
  const height = field(W, H);
  const rests = field(W, H);
  const on = new Int16Array(W * H).fill(-1);
  const pieces: Piece[] = [];
  const loose: Mark[] = [];
  const known = roles.map((r) => ({ ...r, rgb: rgbOf(r.color) }));
  let highest = 0;
  for (const [n, lump] of lumps.entries()) {
    const { marks } = lump;
    const color = lump.color?.slice(0, 3) as Rgb | undefined;
    if (!color) {
      const [first] = marks;
      if (first && !isShadow(first)) loose.push(first);
      continue;
    }
    const was = hex(color);
    // A shade right beside somebody's own color may be a glove's: `own` says that it is nobody's.
    const near = `${of[String(n)] ?? of[was]} `.includes(' own ')
      ? undefined
      : known
          .map((r) => ({ r, d: far(r.rgb, color) }))
          .sort((a, b) => a.d - b.d)
          .find(({ d }) => d < 0.015)?.r;
    const stuff = stuffOf(of, n, near ? `role${near.role}` : was, color, far, rgbOf);
    if (!stuff || (!of[String(n)] && isLine(lump, lumps))) continue;
    const { form } = stuff;
    const around = Math.ceil(L * 0.02) + 3;
    const side = (v: number, most: number) => Math.min(most, Math.max(0, Math.floor(v)));
    const [ox, oy] = [-left * fine, -top * fine];
    const [x0, y0] = [
      side(lump.from[0] * fine + ox - around, W - 3),
      side(lump.from[1] * fine + oy - around, H - 3),
    ];
    const [x1, y1] = [
      side(lump.to[0] * fine + ox + around, W),
      side(lump.to[1] * fine + oy + around, H),
    ];
    const covers = field(Math.max(3, x1 - x0), Math.max(3, y1 - y0));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(x0, y0, covers.w, covers.h);
    for (const m of marks) draw(g, m, fine, ox, oy, stuff.wider, stuff.cut ? 'butt' : 'round');
    const { data } = g.getImageData(x0, y0, covers.w, covers.h);
    for (let i = 0; i < covers.v.length; i++) covers.v[i] = (data[i * 4 + 3] as number) / 255;
    const width = wide(covers);
    if (!width) continue;
    const joins = lump.joins || stuff.joins;
    const same = pieces.map(
      (p) => joins && p.stuff.name === stuff.name && sameClay(rgbOf(p.was), color),
    );
    const under = field(covers.w, covers.h);
    const goesOn = (o: number) => (on[o] as number) >= 0 && same[on[o] as number];
    const each = (go: (i: number, o: number) => void) => {
      for (let y = 0; y < covers.h; y++)
        for (let x = 0; x < covers.w; x++) go(y * covers.w + x, (y + y0) * W + x + x0);
    };
    each((i, o) => {
      under.v[i] = (goesOn(o) ? rests.v[o] : height.v[o]) as number;
    });
    const thick = (stuff.high ?? (form === 'slab' ? 0.018 * (L / fine) : 0)) * fine;
    let up: Field;
    if (form === 'flat') up = field(covers.w, covers.h);
    else if (form === 'slab') {
      const inside = inward(covers);
      const round = Math.min((stuff.edge ?? 0.45) * thick, width * 0.5);
      up = inside;
      for (let i = 0; i < up.v.length; i++) {
        const d = up.v[i] as number;
        if (d)
          up.v[i] =
            d >= round
              ? thick
              : thick - round + Math.sqrt(Math.max(0, round ** 2 - (round - d) ** 2));
      }
    } else {
      up = blownUp(soften(covers, Math.min(L * 0.0012, width * 0.08)));
      // As high as it is wide, but nothing stands higher than this.
      const most = (stuff.most ?? 0.1) * L;
      const k = stuff.much ?? 1;
      for (let i = 0; i < up.v.length; i++) {
        const u = (up.v[i] as number) * k;
        up.v[i] = u && most * (1 - Math.exp(-u / most));
      }
    }
    const lies =
      form === 'flat' || stuff.follows
        ? under
        : soften(under, Math.max(1, Math.min(width * 0.3, L * 0.02)));
    pieces.push({
      n,
      stuff,
      color: (stuff.color ?? color).map((v) => light(v / 255)) as unknown as Piece['color'],
      role: stuff.role ?? near?.role ?? 0,
      was,
      at: [
        Math.round(lump.from[0]),
        Math.round(lump.from[1]),
        Math.round(lump.to[0] - lump.from[0]),
        Math.round(lump.to[1] - lump.from[1]),
      ],
    });
    // A gray said for somebody's own color makes it that much darker, where the sun would turn it pale.
    const gray = near || stuff.role ? stuff.color?.[1] : undefined;
    const lit = (stuff.role ? 1 : near?.light) as number | undefined;
    if (lit !== undefined) {
      const k = lit * (gray === undefined ? 1 : light(gray / 255));
      (pieces[pieces.length - 1] as Piece).color = [k, k, k] as const;
    }
    const least = (stuff.lifted ?? 0) * L;
    each((i, o) => {
      if (form !== 'flat' && !up.v[i]) return;
      const base = Math.max((lies.v[i] as number) * (form === 'flat' ? 1 : 0.94), least);
      let h = base + (form === 'flat' ? 0 : (up.v[i] as number));
      const inside = (covers.v[i] as number) > 0.5;
      if (form === 'flat' && !inside) return;
      if (goesOn(o)) h = both(h, height.v[o] as number, width * 0.2);
      // What was laid down before keeps its own height where it stands out through this.
      const was = height.v[o] as number;
      if (h >= was - 0.01 || form === 'flat' || stuff.sinks) {
        height.v[o] =
          form === 'flat' ? was + (stuff.high ?? 0) * fine : stuff.sinks ? h : Math.max(was, h);
        if (inside) {
          on[o] = pieces.length - 1;
          rests.v[o] = base;
        }
      } else if (inside) {
        // Painted over it, so it is seen all the same.
        on[o] = pieces.length - 1;
        rests.v[o] = base;
      }
      if (h > highest) highest = h;
    });
  }
  const grid = new Float32Array(W * H * 4);
  for (let o = 0; o < on.length; o++) {
    grid[o * 4] = (height.v[o] as number) / fine;
    grid[o * 4 + 1] = (on[o] as number) + 1;
  }
  return { w: W, h: H, grid, pieces, left, top, highest: highest / fine, loose };
}

export type { Lump };
