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
  /** Empties as much of it as so many dots need, a little at a time: for a long piece that is ten million bytes. */
  *clear(dots: number): Generator<void, Float32Array> {
    const all = dots * EACH;
    if (this.cells.length < all) this.cells = new Float32Array(all);
    else
      for (let n = 0; n < all; n += SWEEP) {
        if (n) yield;
        this.cells.fill(0, n, Math.min(n + SWEEP, all));
      }
    return this.cells;
  }
}
const SWEEP = 2 ** 18;
export const EACH = 6;

/** One place along a stretch, where it is laid from one side to the other. */
export interface Place {
  /** How far along it is, and what it is like there and at the place before. */
  s: number;
  p: Section;
  before: Section;
  /** Half its width there, in dots. */
  R: number;
  /** How much it bends: at 1 its inner edge stands still. */
  bend: number;
  /** How far it is from the place before. */
  gone: number;
  /** When it is laid, for `takes`: from the start of the stretch on, and never 0, which is a dot nothing has fallen on. */
  now: number;
}

/**
 * Lays one place of a stretch down. Where it isn't `seen` it lies there already: then it only has to be known for the
 * place after it.
 */
export type Across = (at: Place, seen: boolean) => void;

/** What a line can be made of: foil, or whatever else. It gets ready for one picture, and then lays place after place. */
export type Lay = (o: Stretch, on: Painted, cell: Float32Array) => Across;

/** Goes along a stretch in steps so small that no dot is left out. It gives the same `Place` every time, anew. */
export class Way {
  private readonly o: Stretch;
  private readonly q: number;
  private readonly step: number;
  private readonly at: Place;
  private s: number;
  private ds: number;

  /** From the beginning, or from a place it once gave. */
  constructor(o: Stretch, q: number, from = o.from) {
    this.o = o;
    this.q = q;
    this.step = 1 / (q * 1.45);
    this.s = from;
    this.ds = this.step;
    const p = o.at(from);
    this.at = { s: from, p, before: p, R: 0, bend: 0, gone: 0, now: 1 };
  }

  next(): Place | null {
    const { o, q, at, step } = this;
    const ahead = o.girth * 0.03;
    while (this.s <= o.to) {
      const { s } = this;
      const p = o.at(s);
      const next = o.at(s + ahead);
      at.s = s;
      at.before = at.p;
      at.p = p;
      at.R = p.r * q;
      at.bend = (p.r * (p.dx * next.dy - p.dy * next.dx)) / ahead;
      at.gone = this.ds;
      at.now = s - o.from + 1;
      // Round a bend the outside has further to go: shorter steps there, so that no gap shows.
      this.ds = step / (1 + Math.abs(at.bend));
      this.s = s + this.ds;
      if (at.R >= 1) return at;
    }
    return null;
  }
}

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
    if (anew) {
      cell[n] = 0;
      cell[n + 1] = 0;
      cell[n + 2] = 0;
      cell[n + 3] = 0;
    }
  }
  cell[n + 4] = now;
  if (cover > high) cell[n + 5] = cover;
  return true;
}
/** For what is painted at once. */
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

/** The balloon itself. */
export const foil: Lay = (o, on, cell) => {
  const { w: W, h: H, q } = on;
  const levels = mirrored();
  const puff = o.puff ?? 1;
  const unit = o.girth / FOLDS;
  const corner = CORNER * o.girth;
  const half = (MAP - 1) / 2;
  const lies = new Float64Array(3);
  const later = new Float64Array(3);
  return ({ s, p, before, R, bend, now }, seen) => {
    if (!seen) return;
    const d = Math.hypot(p.x - before.x, p.y - before.y) || 1;
    const slope = clamp((before.r - p.r) / d, -0.9, 0.9);
    const g = s / unit + (o.seed ?? 0);
    folds(g, lies);
    if (o.loop && s > o.to - o.loop * 4) {
      folds(g - (o.to - o.loop - o.from) / unit, later);
      const k = smoothstep(o.to - o.loop * 4, o.to - o.loop, s);
      for (let c = 0; c < 3; c++) lies[c] = lerp(lies[c] as number, later[c] as number, k);
    }
    const soft = (lies[1] as number) * (1 + (1 - puff) * 1.6);
    const swell = lies[2] as number;
    const { dx, dy } = p;
    const [nx, ny] = [-dy, dx];
    const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
    const m = Math.ceil(R * 1.45);
    const [A, B, k] = o.color(s);
    const own = 1 - k;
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
        if (!takes(cell, n, now, (1 - e) * R + 0.5, corner)) continue;
        let t = soft * (1 - e * 0.6) + slope * (1 - e * 0.5);
        if (e > from) {
          const u = (e - from) / (1 - from);
          t += gather * u * u * (3 - 2 * u);
        }
        const a = side * e * (0.985 + swell * (1 - e * e)) * puff;
        let col = ((a * nx + t * dx) * half + half + 0.5) | 0;
        let row = ((a * ny + t * dy) * half + half + 0.5) | 0;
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
  };
};

/** A part of a picture, in whole dots. */
export interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What was laid down in a part of a picture, as dots of red, green, blue and see-through, `wide` dots to a row. */
export function develop(
  on: Painted,
  cell: Float32Array,
  dots: Uint8ClampedArray,
  wide: number,
  { x0, y0, x1, y1 }: Part,
): void {
  for (let y = y0; y < y1; y++) {
    let n = (y * on.w + x0) * EACH;
    let to = (y * wide + x0) * 4;
    for (let x = x0; x < x1; x++, n += EACH, to += 4) {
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

const nowhere = (): Part => ({ x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
const isSomewhere = (p: Part) => p.x1 > p.x0 && p.y1 > p.y0;

/** A part made so much larger that a place lies in it, too, with a dot to spare. */
function grow(part: Part, { p, R }: Place, on: Painted): void {
  const [x, y] = [(p.x - on.x) * on.q, (p.y - on.y) * on.q];
  const [wide, high] = [Math.abs(p.dy) * R + 1, Math.abs(p.dx) * R + 1];
  part.x0 = Math.min(part.x0, Math.max(0, Math.floor(x - wide)));
  part.y0 = Math.min(part.y0, Math.max(0, Math.floor(y - high)));
  part.x1 = Math.max(part.x1, Math.min(on.w, Math.ceil(x + wide)));
  part.y1 = Math.max(part.y1, Math.min(on.h, Math.ceil(y + high)));
}

/**
 * The end of a line as it goes on, which is another in every picture. What lies far enough behind it is done: that much
 * is kept, and only what is new since the picture before is laid on it, and the end itself on top. It is laid place by
 * place from the same beginning, whichever moment came before, so it looks the same however one got there.
 */
export class GoingOn {
  /** Room for two pictures: as it is now, and after it as it is without the end. */
  private cells = new Float32Array(0);
  private on: Painted = { x: 0, y: 0, w: 0, h: 0, q: 1 };
  private across: Across = () => undefined;
  private key = '';
  /** The last place that is done. */
  private done: number | null = null;
  /** Where the end was that wasn't. */
  private end = nowhere();

  /**
   * Paints a stretch into `image`, and gives back where that is another now: all of it where it begins anew. That it does
   * with another `key`, and whenever one goes back. The stretch is done as far as `done`, and `reach` is all the room it
   * will need until there is another key. From one picture to the next only `at` and `to` may change in it.
   */
  paint(
    o: Stretch,
    { key, done, reach }: { key: string; done: number; reach: () => Painted },
    how: Lay,
    image: ImageData,
  ): { part: Part; on: Painted; anew: boolean } {
    const anew = key !== this.key || (this.done !== null && this.done > done);
    if (anew) this.begin(key, reach());
    const { on, cells } = this;
    // From the beginning it knows of no place before.
    if (this.done === null) this.across = how(o, on, cells);
    const { across } = this;
    const row = on.w * EACH;
    const behind = row * on.h;
    const before = this.end;
    if (isSomewhere(before))
      cells.copyWithin(before.y0 * row, behind + before.y0 * row, behind + before.y1 * row);
    const way = new Way(o, on.q, this.done ?? o.from);
    if (this.done !== null) across(way.next() as Place, false);
    const fresh = nowhere();
    let at = way.next();
    for (; at && at.s <= done; at = way.next()) {
      across(at, true);
      grow(fresh, at, on);
      this.done = at.s;
    }
    if (isSomewhere(fresh))
      cells.copyWithin(behind + fresh.y0 * row, fresh.y0 * row, fresh.y1 * row);
    const end = nowhere();
    for (; at; at = way.next()) {
      across(at, true);
      grow(end, at, on);
    }
    this.end = end;
    const part = {
      x0: Math.min(before.x0, fresh.x0, end.x0),
      y0: Math.min(before.y0, fresh.y0, end.y0),
      x1: Math.max(before.x1, fresh.x1, end.x1),
      y1: Math.max(before.y1, fresh.y1, end.y1),
    };
    if (anew) image.data.fill(0);
    develop(on, cells, image.data, image.width, part);
    return { part: anew ? { x0: 0, y0: 0, x1: image.width, y1: image.height } : part, on, anew };
  }

  private begin(key: string, on: Painted): void {
    this.key = key;
    this.on = on;
    this.done = null;
    this.end = nowhere();
    const all = on.w * on.h * EACH * 2;
    if (this.cells.length < all) this.cells = new Float32Array(all);
    else this.cells.fill(0, 0, all);
  }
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

/** So many rows of a picture are developed at a time. */
const ROWS = 48;

/**
 * A stretch on a canvas of its own, painted a little at a time by whoever asks for the next bit: a long one takes longer
 * than there is between two pictures. What comes out is the same either way.
 */
export function* foilInBits(
  o: Stretch,
  room: Room | null,
  how: Lay = foil,
): Generator<void, { canvas: HTMLCanvasElement; on: Painted }> {
  const on = extent(o);
  const pause = room !== null;
  const empty = (room ?? shared).clear(on.w * on.h);
  let swept = empty.next();
  while (!swept.done) {
    if (pause) yield;
    swept = empty.next();
  }
  const cell = swept.value;
  const across = how(o, on, cell);
  const way = new Way(o, on.q);
  let rest = 0;
  for (let at = way.next(); at; at = way.next()) {
    // Now and then it asks whether there is time for more.
    if (++rest % 8 === 0 && pause) yield;
    across(at, true);
  }
  const [canvas, g] = canvasOf(on.w, on.h);
  const image = g.createImageData(on.w, Math.min(ROWS, on.h));
  for (let y = 0; y < on.h; y += ROWS) {
    if (pause) yield;
    const part = { x0: 0, y0: 0, x1: on.w, y1: Math.min(ROWS, on.h - y) };
    develop(on, cell.subarray(y * on.w * EACH), image.data, on.w, part);
    g.putImageData(image, 0, y, 0, 0, on.w, part.y1);
  }
  return { canvas, on };
}

/** The same, at once. */
export function foilPicture(
  o: Stretch,
  how: Lay = foil,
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
