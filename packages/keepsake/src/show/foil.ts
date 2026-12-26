/**
 * Foil: a long balloon of shiny foil that blows itself up into a line, and numbers made of the same.
 *
 * What makes it look like foil is what it mirrors: a row of windows, the dark right beside them, and its
 * own color in between. That is worked out once, as a map from the way a bit of foil faces to how light it
 * is. Painting then lays cross-sections of the balloon side by side, each a little gathered at its two
 * seams, and looks every dot up in the map. All of it is painted once and kept; only the stretch that is
 * still filling is painted again as it goes.
 */
import { clamp, lerp, smoothstep } from '@recherish/engine';
import { hsl } from './shade.ts';

/** One cross-section: its middle, the way the balloon runs there, and half its width. */
export interface Section {
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
}

/** Red, green and blue for each of 256 lights, from what it shows of the dark to the light itself. */
export type Ramp = Uint8ClampedArray;

/** What is painted: where it lies in the world, how many dots go to a unit, and the dots. */
export interface Painted {
  x: number;
  y: number;
  /** In dots. */
  w: number;
  h: number;
  q: number;
}

const TAU = Math.PI * 2;

// ---- Its color -----------------------------------------------------------------------------------------

/** Where shade goes to in color, and where light does: violet and yellow, as in paint. */
const SHADE_HUE = 285;
const LIGHT_HUE = 75;

/** A hue taken some degrees the short way toward another. */
function toward(hue: number, to: number, by: number): number {
  const way = ((to - hue + 540) % 360) - 180;
  return (hue + clamp(way, -by, by) + 360) % 360;
}

function rgbOf(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const at = (n: number) => {
    const k = (n + h / 30) % 12;
    return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return [at(0), at(8), at(4)];
}

const ramps = new Map<string, Ramp>();

/** The foil of one color: deep and turned to violet in the dark, warm and almost white in the light. */
export function rampOf(color: string): Ramp {
  const known = ramps.get(color);
  if (known) return known;
  const [h, s, l] = hsl(color);
  const stops: [number, [number, number, number]][] = [
    [0, rgbOf(toward(h, SHADE_HUE, 18), Math.min(1, s * 1.1), l * 0.27)],
    [0.24, rgbOf(toward(h, SHADE_HUE, 8), Math.min(1, s * 1.08), l * 0.6)],
    [0.55, rgbOf(h, s, l)],
    [0.8, rgbOf(toward(h, LIGHT_HUE, 9), Math.min(1, s * 1.1), l + (1 - l) * 0.37)],
    [1, rgbOf(toward(h, LIGHT_HUE, 9), s, 0.98)],
  ];
  const out = new Uint8ClampedArray(256 * 3);
  let k = 1;
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    while (k < stops.length - 1 && v > (stops[k] as [number, unknown])[0]) k++;
    const [a, from] = stops[k - 1] as (typeof stops)[number];
    const [b, to] = stops[k] as (typeof stops)[number];
    const u = clamp((v - a) / (b - a), 0, 1);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = lerp(from[c] as number, to[c] as number, u);
  }
  ramps.set(color, out);
  return out;
}

// ---- What it mirrors -------------------------------------------------------------------------------------

const MAP = 512;
let map: Uint8Array | null = null;

/** How light a bit of foil is that leans this way: right and down are positive, straight up is the middle. */
function mirrored(): Uint8Array {
  if (map) return map;
  const out = new Uint8Array(MAP * MAP);
  const band = (v: number, a: number, b: number, soft = 0.014) =>
    smoothstep(a - soft, a + soft, v) * (1 - smoothstep(b - soft, b + soft, v));
  for (let j = 0; j < MAP; j++) {
    for (let i = 0; i < MAP; i++) {
      const x = (i / (MAP - 1)) * 2 - 1;
      const y = (j / (MAP - 1)) * 2 - 1;
      const long = Math.hypot(x, y);
      const l = Math.min(1, long);
      // 1 leans toward the light, up and to the left; -1 away from it.
      const up = long ? -(x * 0.5 + y * 0.866) / long : 0;
      const lit = smoothstep(-0.1, 0.12, up);
      const low = 1 - smoothstep(-0.12, 0.1, up);
      const round = Math.atan2(y, x) / TAU + 1;
      // Panes side by side all round: so many to a turn, so much of each one open.
      const panes = (many: number, open: number, off: number, s = 0.03) => {
        const k = (round * many + off) % 1;
        return smoothstep(0, s, k) * (1 - smoothstep(open, open + s, k));
      };
      let v = 0.55 + 0.2 * up * smoothstep(0, 0.6, l);
      v = lerp(v, 0.24, lit * band(l, 0.37, 0.45, 0.03) * 0.5);
      v = lerp(v, 0.06, lit * band(l, 0.6, 0.72, 0.02) * (0.45 + 0.55 * panes(7, 0.6, 0.2, 0.12)));
      v = lerp(v, 0.12, low * band(l, 0.42, 0.64, 0.06) * 0.8);
      v = lerp(v, 0.84, low * band(l, 0.66, 0.75) * panes(9, 0.64, 0.4));
      // Out by the seam it turns so fast that every fold catches a window or the dark.
      const seam = smoothstep(0.73, 0.79, l);
      v = lerp(v, 0.13, seam * 0.7);
      v = lerp(v, 0.6, seam * panes(21, 0.46, 0));
      v = lerp(v, 0.93, seam * panes(21, 0.17, 0.72) * (0.35 + 0.65 * lit));
      v = lerp(v, 0.04, smoothstep(0.93, 1, l) * 0.6);
      v = lerp(v, 1, lit * band(l, 0.455, 0.59) * panes(8, 0.8, 0));
      out[j * MAP + i] = Math.round(clamp(v, 0, 1) * 255);
    }
  }
  map = out;
  return out;
}

// ---- Painting --------------------------------------------------------------------------------------------

/** Its folds and all its lengths are measured in half its width; this many of the folds' own steps to one. */
const FOLDS = 18.5;
/** Nearer than this along it, two bits in one place are the two sides of a corner; further, it lies over itself. */
const CORNER = 3.8;

/** How the foil lies at a place along it: gathered at the seams, and never quite even. */
function folds(g: number, out: Float64Array): void {
  out[0] = Math.sin(g * 1.15 + Math.sin(g * 0.31) * 2.2) * 0.62 + Math.sin(g * 2.3 + 1.7) * 0.3;
  out[1] = Math.sin(g * 0.071 + 2) * 0.17 + Math.sin(g * 0.19 + Math.sin(g * 0.043) * 2) * 0.09;
  out[2] = Math.sin(g * 0.097 + 1) * 0.13 + Math.sin(g * 0.26 + Math.sin(g * 0.05) * 3) * 0.07;
}

export interface Stretch {
  /** Along the balloon, in world units. */
  from: number;
  to: number;
  at: (s: number) => Section;
  /** Half its width where it is full: what its folds are measured in. */
  girth: number;
  /** Dots to a world unit. */
  q: number;
  /** Its color there, the next one, and how far it is on the way from one to the other. */
  color: (s: number) => readonly [Ramp, Ramp, number];
  /** Another balloon's folds. */
  seed?: number;
  /** For a dot or a crossbar: where along the whole line it is drawn. */
  place?: (s: number) => number;
  /** One that closes on itself: over this much at its end the folds become those it began with. */
  loop?: number;
  /** 1 is blown up; 0 lies flat, as it came out of the bag. */
  puff?: number;
}

/**
 * Room to work in, kept between two paintings, as the end that is filling is painted at every moment. For
 * each dot: red, green, blue, how many samples fell on it, how far along the last one was, and how far in
 * from the edge. Side by side, because looking them up apart takes longer than all the rest.
 */
export class Room {
  cells = new Float32Array(0);
  clear(dots: number): Float32Array {
    if (this.cells.length < dots * EACH) this.cells = new Float32Array(dots * EACH);
    this.cells.fill(0, 0, dots * EACH);
    return this.cells;
  }
}
export const EACH = 6;

/** Lays a stretch down in `cell`: foil, or whatever else a line can be made of. */
export type Lay = (o: Stretch, on: Painted, cell: Float32Array, pause: boolean) => Generator<void>;

/**
 * Whether a dot takes what falls on it now, `cover` in from the edge. Two sides of one corner meet in a clean fold,
 * and a later stretch lies over an earlier one; only its very edge lets the one below through.
 */
export function takes(
  cell: Float32Array,
  n: number,
  now: number,
  cover: number,
  corner: number,
): boolean {
  const was = cell[n + 4] as number;
  const high = cell[n + 5] as number;
  if (was > 0) {
    let anew = true;
    if (now - was <= corner) {
      cell[n + 4] = now;
      if (cover < high - 1.5) return false;
      anew = cover > high + 1.5;
    } else if (cover < 0.7) return false;
    if (anew) cell.fill(0, n, n + 4);
  }
  cell[n + 4] = now;
  if (cover > high) cell[n + 5] = cover;
  return true;
}
const shared = new Room();

/** Where a stretch lies, on dots that are the same for every stretch: two that meet show no seam. */
export function extent(o: Stretch): Painted {
  let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
  const every = o.girth / 4;
  const take = (s: number) => {
    const p = o.at(s);
    x0 = Math.min(x0, p.x - p.r);
    y0 = Math.min(y0, p.y - p.r);
    x1 = Math.max(x1, p.x + p.r);
    y1 = Math.max(y1, p.y + p.r);
  };
  for (let s = o.from; s < o.to; s += every) take(s);
  take(o.to);
  const pad = 4 / o.q + o.girth * 0.06;
  const left = Math.floor((x0 - pad) * o.q);
  const top = Math.floor((y0 - pad) * o.q);
  return {
    x: left / o.q,
    y: top / o.q,
    w: Math.ceil((x1 + pad) * o.q) - left,
    h: Math.ceil((y1 + pad) * o.q) - top,
    q: o.q,
  };
}

/**
 * Lays a stretch of the balloon down in `cell`, bit by bit when it may `pause`: a long one takes longer than
 * there is between two pictures. What comes out is the same either way.
 */
function* lay(o: Stretch, on: Painted, cell: Float32Array, pause: boolean): Generator<void> {
  const { w: W, h: H, q } = on;
  const levels = mirrored();
  const step = 1 / (q * 1.45);
  const puff = o.puff ?? 1;
  const unit = o.girth / FOLDS;
  const corner = CORNER * o.girth;
  const ahead = o.girth * 0.03;
  const half = (MAP - 1) / 2;
  const lies = new Float64Array(3);
  const later = new Float64Array(3);
  let p = o.at(o.from);
  let ds = step;
  let rest = 0;
  for (let s = o.from; s <= o.to; s += ds) {
    // Now and then it asks whether there is time for more.
    if (++rest % 8 === 0 && pause) yield;
    const last = p;
    p = o.at(s);
    // Round a bend the outside has further to go: shorter steps there, so that no gap shows.
    const next = o.at(s + ahead);
    const bend = (p.r * (p.dx * next.dy - p.dy * next.dx)) / ahead;
    ds = step / (1 + Math.abs(bend));
    const R = p.r * q;
    if (R < 1) continue;
    const d = Math.hypot(p.x - last.x, p.y - last.y) || 1;
    const slope = clamp((last.r - p.r) / d, -0.9, 0.9);
    const g = s / unit + (o.seed ?? 0);
    folds(g, lies);
    if (o.loop && s > o.to - o.loop * 4) {
      folds(g - (o.to - o.loop - o.from) / unit, later);
      const k = smoothstep(o.to - o.loop * 4, o.to - o.loop, s);
      for (let c = 0; c < 3; c++) lies[c] = lerp(lies[c] as number, later[c] as number, k);
    }
    const soft = (lies[1] as number) * (1 + (1 - puff) * 1.6);
    const swell = lies[2] as number;
    const [nx, ny] = [-p.dy, p.dx];
    const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
    const m = Math.ceil(R * 1.45);
    const [A, B, k] = o.color(s);
    const own = 1 - k;
    // Counted from the start of the stretch, and never 0: that is a dot nothing has fallen on.
    const now = s - o.from + 1;
    for (let side = -1; side <= 1; side += 2) {
      // Foil gathers at its seams, and deeper on the inside of a bend.
      const inner = clamp(bend * side, 0, 1);
      const from = 0.42 - 0.3 * inner;
      const gather = (lies[0] as number) * (0.46 + 0.16 * inner);
      const [ox, oy] = [nx * R * side, ny * R * side];
      for (let j = side < 0 ? 1 : 0; j <= m; j++) {
        const e = j / m;
        const px = (x0 + ox * e) | 0;
        const py = (y0 + oy * e) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const n = (py * W + px) * EACH;
        const cover = (1 - e) * R + 0.5;
        if (!takes(cell, n, now, cover, corner)) continue;
        let t = soft * (1 - e * 0.6) + slope * (1 - e * 0.5);
        if (e > from) {
          const u = (e - from) / (1 - from);
          t += gather * u * u * (3 - 2 * u);
        }
        const a = side * e * (0.985 + swell * (1 - e * e)) * puff;
        let col = ((a * nx + t * p.dx) * half + half + 0.5) | 0;
        let row = ((a * ny + t * p.dy) * half + half + 0.5) | 0;
        if (col < 0) col = 0;
        else if (col > MAP - 1) col = MAP - 1;
        if (row < 0) row = 0;
        else if (row > MAP - 1) row = MAP - 1;
        const c = (levels[row * MAP + col] as number) * 3;
        if (k > 0) {
          cell[n] = (cell[n] as number) + (A[c] as number) * own + (B[c] as number) * k;
          cell[n + 1] =
            (cell[n + 1] as number) + (A[c + 1] as number) * own + (B[c + 1] as number) * k;
          cell[n + 2] =
            (cell[n + 2] as number) + (A[c + 2] as number) * own + (B[c + 2] as number) * k;
        } else {
          cell[n] = (cell[n] as number) + (A[c] as number);
          cell[n + 1] = (cell[n + 1] as number) + (A[c + 1] as number);
          cell[n + 2] = (cell[n + 2] as number) + (A[c + 2] as number);
        }
        cell[n + 3] = (cell[n + 3] as number) + 1;
      }
    }
  }
}

/** What was laid down, as dots of red, green, blue and see-through, `wide` dots to a row. */
function develop(on: Painted, cell: Float32Array, dots: Uint8ClampedArray, wide: number): void {
  const { w: W, h: H } = on;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = (y * W + x) * EACH;
      const to = (y * wide + x) * 4;
      const count = cell[n + 3] as number;
      if (!count) {
        dots[to + 3] = 0;
        continue;
      }
      dots[to] = (cell[n] as number) / count;
      dots[to + 1] = (cell[n + 1] as number) / count;
      dots[to + 2] = (cell[n + 2] as number) / count;
      dots[to + 3] = Math.min(1, cell[n + 5] as number) * 255;
    }
  }
}

/** Paints a stretch of the balloon at once. */
export function paintFoil(
  o: Stretch,
  on: Painted,
  dots: Uint8ClampedArray,
  wide = on.w,
  how: Lay = lay,
): void {
  const cell = shared.clear(on.w * on.h);
  for (const _ of how(o, on, cell, false));
  develop(on, cell, dots, wide);
}

/** A canvas that keeps its dots in memory: the graphics card may forget its own when the PC sleeps. */
export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [
    canvas,
    canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D,
  ];
}

/** A stretch on a canvas of its own, painted a little at a time by whoever asks for the next bit. */
export function* foilInBits(
  o: Stretch,
  room: Room | null,
  how: Lay = lay,
): Generator<void, { canvas: HTMLCanvasElement; on: Painted }> {
  const on = extent(o);
  const cell = (room ?? shared).clear(on.w * on.h);
  yield* how(o, on, cell, room !== null);
  const [canvas, g] = canvasOf(on.w, on.h);
  const image = g.createImageData(on.w, on.h);
  develop(on, cell, image.data, on.w);
  g.putImageData(image, 0, 0);
  return { canvas, on };
}

/** The same, at once. */
export function foilPicture(
  o: Stretch,
  how: Lay = lay,
): { canvas: HTMLCanvasElement; on: Painted } {
  const work = foilInBits(o, null, how);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** A round end: how wide it is, `k` of the way out of it. */
export const roundEnd = (k: number) => Math.sqrt(1 - (1 - clamp(k, 0, 1)) ** 2);

/** So far behind its tip it is as full as it gets, in half its widths. */
export const FILLING = 3.46;

/** Its width behind the tip, `back` in half its widths: flat first, filling, a little too full, settled. */
export function filled(back: number): number {
  if (back <= 0) return 0;
  return (
    roundEnd(back / 0.757) * lerp(0.36, 1, smoothstep(0.216, 2.16, back)) +
    0.07 * Math.sin(Math.PI * clamp((back - 1.51) / (FILLING - 1.51), 0, 1))
  );
}
