/**
 * Boxes that may not touch: photos, titles and drawings as turned boxes, and the ground they are set down on, with the
 * line across it. For a long story that is asked a million times, so what stays the same about a box is worked out once,
 * and only what lies near is looked at. What is answered is the same to the last digit as by asking everything.
 */
import type { Bounds } from '@recherish/engine';

/** A box turned about its middle. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  deg: number;
}

/** Between two things set down side by side. */
export const GAP = 64;
/** How near to one another they may come on the ground, if nothing else is said. */
const APART = GAP * 0.7;

export function corners(b: Box, grow = 0): [number, number][] {
  const a = (b.deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const hw = b.w / 2 + grow;
  const hh = b.h / 2 + grow;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [
    b.x + (x as number) * c - (y as number) * s,
    b.y + (x as number) * s + (y as number) * c,
  ]);
}

export function boundsOf(b: Box): Bounds {
  // Asked many thousand times for a long story, so without its corners. To the last digit it is what they say.
  const a = (b.deg * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  const hw = b.w / 2;
  const hh = b.h / 2;
  return {
    minX: b.x - hw * c - hh * s,
    maxX: b.x + hw * c + hh * s,
    minY: b.y - hw * s - hh * c,
    maxY: b.y + hw * s + hh * c,
  };
}

/** A box given about a set's middle, put where the set lies. */
export function turned(b: Box, x: number, y: number, deg: number): Box {
  const a = (deg * Math.PI) / 180;
  return {
    x: x + b.x * Math.cos(a) - b.y * Math.sin(a),
    y: y + b.x * Math.sin(a) + b.y * Math.cos(a),
    w: b.w,
    h: b.h,
    deg: b.deg + deg,
  };
}

/** Whether two turned boxes come within `gap` of each other. */
export const boxesTouch = (a: Box, b: Box, gap = 0): boolean => touch(solid(a), solid(b), gap);

/**
 * A box with the sums done that asking about it takes. It may be put elsewhere (`put`), but never turned. Each sum is
 * made in the same order as in `corners`, `boundsOf` and `turned`, so that no last digit differs.
 */
export class Solid {
  x: number;
  y: number;
  readonly w: number;
  readonly h: number;
  readonly deg: number;
  /** Which of the ground's boxes it is, by turn. */
  index = -1;
  /** The last question it was looked at for: it may lie in several squares. */
  asked = 0;
  /** From its middle to a corner. */
  readonly half: number;
  /** Its own two sides' ways, and what it reaches along x and y. */
  private readonly c: number;
  private readonly s: number;
  private readonly c90: number;
  private readonly s90: number;
  private readonly wc: number;
  private readonly ws: number;
  private readonly hc: number;
  private readonly hs: number;
  /** The same turned back, for a point beside it. */
  private readonly backC: number;
  private readonly backS: number;
  /** From where its set lies to its own middle. */
  private readonly off: readonly [number, number, number, number];
  /** Its corners, grown by so much, and how far they reach along its own two ways. */
  private grown = Number.NaN;
  private readonly at = new Float64Array(8);
  private along0 = 0;
  private along1 = 0;
  private across0 = 0;
  private across1 = 0;

  /** `b` is given about a set's middle, and the set turned by `turn`. */
  constructor(b: Box, turn: number) {
    const t = (turn * Math.PI) / 180;
    const [tc, ts] = [Math.cos(t), Math.sin(t)];
    this.off = [b.x * tc, b.y * ts, b.x * ts, b.y * tc];
    this.x = b.x;
    this.y = b.y;
    this.w = b.w;
    this.h = b.h;
    this.half = Math.hypot(b.w, b.h) / 2;
    const deg = b.deg + turn;
    this.deg = deg;
    const a = (deg * Math.PI) / 180;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
    const a90 = ((deg + 90) * Math.PI) / 180;
    this.c90 = Math.cos(a90);
    this.s90 = Math.sin(a90);
    const [c, s] = [Math.abs(this.c), Math.abs(this.s)];
    this.wc = (b.w / 2) * c;
    this.ws = (b.w / 2) * s;
    this.hc = (b.h / 2) * c;
    this.hs = (b.h / 2) * s;
    const back = (-deg * Math.PI) / 180;
    this.backC = Math.cos(back);
    this.backS = Math.sin(back);
  }

  /** Puts it where it lies when its set is there. */
  put(x: number, y: number): void {
    const [xc, ys, xs, yc] = this.off;
    this.x = x + xc - ys;
    this.y = y + xs + yc;
    this.grown = Number.NaN;
  }

  get minX(): number {
    return this.x - this.wc - this.hs;
  }
  get maxX(): number {
    return this.x + this.wc + this.hs;
  }
  get minY(): number {
    return this.y - this.ws - this.hc;
  }
  get maxY(): number {
    return this.y + this.ws + this.hc;
  }

  /** Whether a point lies in it, or within `gap` of it. */
  near(x: number, y: number, gap: number): boolean {
    const dx = x - this.x;
    const dy = y - this.y;
    const u = Math.abs(dx * this.backC - dy * this.backS) - this.w / 2;
    if (u >= gap) return false;
    const v = Math.abs(dx * this.backS + dy * this.backC) - this.h / 2;
    if (v >= gap) return false;
    return Math.hypot(Math.max(u, 0), Math.max(v, 0)) < gap;
  }

  private grow(by: number): void {
    if (this.grown === by) return;
    this.grown = by;
    const { x, y, c, s, at } = this;
    const hw = this.w / 2 + by;
    const hh = this.h / 2 + by;
    const [wc, ws, hc, hs] = [hw * c, hw * s, hh * c, hh * s];
    at[0] = x - wc + hs;
    at[1] = y - ws - hc;
    at[2] = x + wc + hs;
    at[3] = y + ws - hc;
    at[4] = x + wc - hs;
    at[5] = y + ws + hc;
    at[6] = x - wc - hs;
    at[7] = y - ws + hc;
    this.along0 = least(at, c, s);
    this.along1 = most(at, c, s);
    this.across0 = least(at, this.c90, this.s90);
    this.across1 = most(at, this.c90, this.s90);
  }

  /** Whether another lies wholly beside it, seen along one of this one's own sides. */
  private clearOf(o: Solid): boolean {
    const { at } = o;
    return (
      this.along1 <= least(at, this.c, this.s) ||
      most(at, this.c, this.s) <= this.along0 ||
      this.across1 <= least(at, this.c90, this.s90) ||
      most(at, this.c90, this.s90) <= this.across0
    );
  }

  /** Whether another comes within `gap` of it. */
  touches(o: Solid, gap: number): boolean {
    const reach = this.half + o.half + gap;
    const dx = Math.abs(this.x - o.x);
    const dy = Math.abs(this.y - o.y);
    if (dx > reach || dy > reach || Math.hypot(dx, dy) > reach) return false;
    this.grow(gap / 2);
    o.grow(gap / 2);
    return !this.clearOf(o) && !o.clearOf(this);
  }
}

const along = (at: Float64Array, i: number, ux: number, uy: number) =>
  (at[i] as number) * ux + (at[i + 1] as number) * uy;
const least = (at: Float64Array, ux: number, uy: number) =>
  Math.min(along(at, 0, ux, uy), along(at, 2, ux, uy), along(at, 4, ux, uy), along(at, 6, ux, uy));
const most = (at: Float64Array, ux: number, uy: number) =>
  Math.max(along(at, 0, ux, uy), along(at, 2, ux, uy), along(at, 4, ux, uy), along(at, 6, ux, uy));

const solid = (b: Box): Solid => new Solid(b, 0);
const touch = (a: Solid, b: Solid, gap: number): boolean => a.touches(b, gap);

/** One square of ground: a little more than a big photo. */
const SQUARE = 900;
const squareOf = (x: number) => Math.floor(x / SQUARE);

/** Everything already set down: the line as points, and boxes. */
export class Ground {
  readonly points: [number, number][] = [];
  readonly boxes: Box[] = [];
  readonly clear: number;
  /** The same, by the square of ground it lies on, so that only what is near is ever looked at. */
  private readonly pointsIn = new Map<number, number[]>();
  private readonly boxesIn = new Map<number, Solid[]>();
  private sorted = { points: 0, boxes: 0 };
  private asked = 0;
  /**
   * What a set ran into the last time. It is looked for a place a little further on each time, and mostly the same
   * photo is still on the same letter there.
   */
  private last: {
    set: readonly Solid[];
    one: Solid;
    on: Solid | readonly [number, number];
  } | null = null;
  constructor(clear: number) {
    this.clear = clear;
  }

  /** Whether all these have room where they are. */
  free(boxes: readonly Box[], gap = APART): boolean {
    this.sort();
    return boxes.every((b) => this.inTheWay(solid(b), gap) === null);
  }

  /** Whether a set has room with its middle there: its boxes, each given about that middle. */
  hasRoom(set: readonly Solid[], x: number, y: number): boolean {
    this.sort();
    const { last } = this;
    if (last?.set === set) {
      const { one, on } = last;
      one.put(x, y);
      if (on instanceof Solid ? one.touches(on, APART) : one.near(on[0], on[1], this.clear))
        return false;
    }
    for (const one of set) {
      one.put(x, y);
      const on = this.inTheWay(one, APART);
      if (on === null) continue;
      this.last = { set, one, on };
      return false;
    }
    return true;
  }

  /** What was set down from the `from`th box on and touches this one. */
  under(one: Solid, from: number): Solid[] {
    this.sort();
    const out: Solid[] = [];
    this.lookRound(one, 0, (o) => {
      if (o.index >= from && one.touches(o, 0)) out.push(o);
      return false;
    });
    return out;
  }

  private inTheWay(b: Solid, gap: number): Solid | readonly [number, number] | null {
    const c = this.clear;
    const right = squareOf(b.maxX + c);
    const bottom = squareOf(b.maxY + c);
    for (let i = squareOf(b.minX - c); i <= right; i++)
      for (let j = squareOf(b.minY - c); j <= bottom; j++) {
        const there = this.pointsIn.get(i * 65536 + j);
        if (!there) continue;
        for (let k = 0; k < there.length; k += 2) {
          const [x, y] = [there[k] as number, there[k + 1] as number];
          if (b.near(x, y, c)) return [x, y];
        }
      }
    // Both boxes grow by half the gap, and a turned one's corners reach further out than its sides.
    return this.lookRound(b, gap * 1.5, (o) => b.touches(o, gap));
  }

  /** The first of the boxes on the squares round this one that is what is looked for. */
  private lookRound(b: Solid, grow: number, is: (o: Solid) => boolean): Solid | null {
    const asked = ++this.asked;
    const right = squareOf(b.maxX + grow);
    const bottom = squareOf(b.maxY + grow);
    for (let i = squareOf(b.minX - grow); i <= right; i++)
      for (let j = squareOf(b.minY - grow); j <= bottom; j++)
        for (const o of this.boxesIn.get(i * 65536 + j) ?? []) {
          if (o.asked === asked) continue;
          o.asked = asked;
          if (is(o)) return o;
        }
    return null;
  }

  /** Puts what was set down since the last look into its squares. */
  private sort() {
    for (; this.sorted.points < this.points.length; this.sorted.points++) {
      const [x, y] = this.points[this.sorted.points] as [number, number];
      const square = squareOf(x) * 65536 + squareOf(y);
      const there = this.pointsIn.get(square);
      if (there) there.push(x, y);
      else this.pointsIn.set(square, [x, y]);
    }
    for (; this.sorted.boxes < this.boxes.length; this.sorted.boxes++) {
      const b = solid(this.boxes[this.sorted.boxes] as Box);
      b.index = this.sorted.boxes;
      const right = squareOf(b.maxX);
      const bottom = squareOf(b.maxY);
      for (let i = squareOf(b.minX); i <= right; i++)
        for (let j = squareOf(b.minY); j <= bottom; j++) {
          const there = this.boxesIn.get(i * 65536 + j);
          if (there) there.push(b);
          else this.boxesIn.set(i * 65536 + j, [b]);
        }
    }
  }
}
