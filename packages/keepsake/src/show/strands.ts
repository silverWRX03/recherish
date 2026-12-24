/**
 * A line laid with gold thread, shaded as something round in light from the upper left. Two threads go
 * their own ways until they meet, and from there on wind round each other. Every piece is painted once,
 * at a few sizes; only the tip is painted as it goes.
 */
import { clamp, type LineCourse, lerp, STAGE, smoothstep } from '@recherish/engine';
import { asideAt } from '@recherish/themes';
import { blend, halved, laid, type Paint, painted, penOf } from './brush.ts';
import { box, show, style } from './draw.ts';
import { type LineSpec, type Material, markDrawn } from './stage.ts';

export interface StrandsPlan {
  course: LineCourse;
  /** Points along the course. */
  from: number;
  to: number;
  threads: readonly { color: string; width: number }[];
  /** Where they have met, and how far apart they set out, in world units. */
  meets?: { s: number; apart: number } | undefined;
  weight: number;
  /** The most pixels a unit of the world ever gets while the line is what one looks at. */
  sharp: number;
  /** A mark of its own, such as the bar of a t: it narrows at both ends. */
  mark?: boolean;
}

/** Points to a piece. */
const PIECE = 72;
/** How far they wind round each other from point to point, in radians. */
const TURN = 0.128;
/** How far each goes to the side, as a share of its width. */
const OUT = 0.62;
/** From here on, in world units, threads apart wind round nothing. */
const LOOSE = 480;
/**
 * How far pieces reach into each other, in points. The strand underneath is left to the piece before a
 * little longer, or its end would lie on top of what it passes under.
 */
const LAP = 1.5;
const BELOW = 5;
/** The tip narrows over this many widths of the thread, to this share of it, and is round at the very end. */
const TIP = 3.4;
const FINE = 0.3;
/** How many widths the second thread stays behind the first. */
const LAG = 1.5;
/** The last half turn is still to be wound: there they lie side by side, this much further apart. */
const OPEN = 0.55;
/** One pixel of the shadow is this much of the world. */
const SOFT = 12;
const SHADOW = '#5e1d1c';
const DARK = 0.5;
/** One thread alone is this much thicker than one of two. */
const ALONE = 1.38;

const RIM = '#4d1a0a';
const SHADE = '#7c2f06';
const LIT = '#ffe6a0';
const GLINT = '#fffbe4';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Part {
  a: number;
  b: number;
  who: readonly number[];
  /** Its place in the pile, from below. */
  nth: number;
  box: Box;
  /** The same piece at several sizes, largest first. */
  all: { e: HTMLCanvasElement; q: number }[];
  live: HTMLCanvasElement;
}

interface Shade {
  a: number;
  b: number;
  box: Box;
  e: HTMLCanvasElement;
  /** How dark what was laid before it has already made each pixel. */
  before: Float32Array;
}

/** Where the threads run: the course's own points, and how far along each is, counted in points. */
interface Way {
  x: Float64Array;
  y: Float64Array;
  far: Float64Array;
}

/** How far a thread has wound just where it ends: it lingers at the sides, and is soon across. */
const lingering = (a: number) => a + 0.4 * Math.sin(2 * a);

/**
 * A pen may go back over its own line for a moment, where one letter begins behind the end of another.
 * Two threads can't: there they take the short way, and bend where a pen would turn on the spot.
 */
function eased(course: LineCourse, weight: number): Way {
  const n = course.points.length / 2;
  const x = Float64Array.from({ length: n }, (_, p) => course.points[p * 2] as number);
  const y = Float64Array.from({ length: n }, (_, p) => course.points[p * 2 + 1] as number);
  const way = (a: number, b: number) =>
    Math.atan2((y[b] as number) - (y[a] as number), (x[b] as number) - (x[a] as number));
  const sharp: number[] = [];
  for (let p = 4; p < n - 4; p++) {
    const d = Math.abs(way(p, p + 4) - way(p - 4, p));
    if (Math.min(d, Math.PI * 2 - d) > 1.4) sharp.push(p);
  }
  const by = Math.round(9 * weight);
  for (let i = 0; i < sharp.length; i++) {
    const first = sharp[i] as number;
    while ((sharp[i + 1] ?? Number.POSITIVE_INFINITY) - (sharp[i] as number) < 45 * weight) i++;
    const a = Math.max(0, first - by);
    const b = Math.min(n - 1, (sharp[i] as number) + by);
    const from = way(Math.max(0, a - 2), a);
    const to = way(b, Math.min(n - 1, b + 2));
    const [xa, ya, xb, yb] = [x[a], y[a], x[b], y[b]] as [number, number, number, number];
    const l = Math.hypot(xb - xa, yb - ya);
    for (let p = a; p <= b; p++) {
      const u = (p - a) / (b - a);
      const u2 = u * u;
      const u3 = u2 * u;
      const h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2] as const;
      x[p] = h[0] * xa + h[1] * l * Math.cos(from) + h[2] * xb + h[3] * l * Math.cos(to);
      y[p] = h[0] * ya + h[1] * l * Math.sin(from) + h[2] * yb + h[3] * l * Math.sin(to);
    }
  }
  const far = new Float64Array(n);
  for (let p = 1; p < n; p++)
    far[p] =
      (far[p - 1] as number) +
      Math.hypot((x[p] as number) - (x[p - 1] as number), (y[p] as number) - (y[p - 1] as number)) /
        course.step;
  return { x, y, far };
}

export class Strands {
  private readonly plan: StrandsPlan;
  private readonly shadow: HTMLElement;
  private readonly n: number;
  /** x, y and how near the eye, of each strand at each point. */
  private readonly runs: Float64Array[];
  /** The same, with their ends unwound where they have come to now. */
  private readonly now: Float64Array[];
  private bent: [number, number] = [0, -1];
  private end = Number.NaN;
  private readonly way: Way;
  private readonly far: Float64Array;
  private readonly parts: Part[] = [];
  private readonly shades: Shade[] = [];
  private readonly tip: number;
  private readonly lag: number;
  /** How far behind the tip they are wound as they stay. */
  private readonly loose: number;
  private readonly turn: number;
  private readonly unit: number;
  private readonly painted = new Map<HTMLCanvasElement, string>();

  constructor(plan: StrandsPlan, into: Element, shadow: HTMLElement) {
    // Each piece lies on the one before, whether it is done or still being laid.
    const line = box('', into, { position: 'absolute', isolation: 'isolate' });
    this.plan = plan;
    this.shadow = shadow;
    const { course, threads, weight, from, to } = plan;
    this.n = threads.length;
    this.turn = TURN / weight;
    const wide = ((threads[0]?.width ?? 1) * weight) / course.step;
    this.tip = TIP * wide;
    this.lag = this.n > 1 ? LAG * wide : 0;
    this.loose = this.n > 1 ? Math.PI / this.turn : 0;
    this.way = eased(course, weight);
    this.far = this.way.far;
    this.runs = threads.map((_, k) => this.run(k));
    this.now = this.runs.map((run) => run.slice());
    this.unit = SOFT * weight;

    const levels = [1, 0.5, 0.25, 0.125].map((v) => v * plan.sharp);
    /** Every piece begins on the same grid, so where two lap, their pixels are the same ones. */
    const grid = 1 / (levels[3] as number);
    const live = Array.from({ length: 4 }, () => {
      const c = laid(painted(1, 1), line, 0, 0, 1);
      show(c, false);
      return c;
    });
    let nth = 0;
    for (let a = from; a < to; a += PIECE) {
      // The last few points go with the piece before, or the tip would be a piece by itself.
      const b = to - a < PIECE * 1.4 ? to : a + PIECE;
      const apart = this.apart(b) > LOOSE * weight;
      const groups = apart ? threads.map((_, k) => [k]) : [threads.map((_, k) => k)];
      groups.forEach((who, j) => {
        const room = this.room(who, a, b, grid);
        this.parts.push({
          a,
          b,
          who,
          nth,
          box: room,
          live: live[(nth % 2) * 2 + (j % 2)] as HTMLCanvasElement,
          all: [],
        });
      });
      nth++;
      if (b === to) break;
    }
    for (const p of this.parts) {
      let c = painted(p.box.w * plan.sharp, p.box.h * plan.sharp);
      this.paint(penOf(c), p, to, plan.sharp);
      for (const q of levels) {
        if (q !== plan.sharp) c = halved(c);
        const e = laid(c, line, p.box.x, p.box.y, 1 / q);
        e.style.zIndex = `${p.nth}`;
        show(e, false);
        p.all.push({ e: c, q });
      }
    }
    this.buildShadow();
  }

  /** Which way the shadow falls, in widths of the thread, and how dark it still is. */
  light(dx: number, dy: number, dark: number): void {
    const w = this.plan.weight;
    this.shadow.style.transform = `translate(${(dx * w).toFixed(1)}px,${(dy * w).toFixed(1)}px)`;
    for (const s of this.shades) style(s.e, 'opacity', dark.toFixed(3));
  }

  draw(size: number, i: number): void {
    const { to, sharp } = this.plan;
    const live = new Map<HTMLCanvasElement, Part>();
    const settled = LAP + BELOW + Math.max(this.tip + this.lag, this.loose + 2);
    for (const p of this.parts) {
      const some = i > p.a - LAP + 0.05;
      const whole = i >= Math.min(p.b + settled, to) - 1e-6;
      let level = 0;
      while (level < p.all.length - 1 && (p.all[level + 1]?.q ?? 0) >= size) level++;
      p.all.forEach((c, n) => {
        show(c.e, some && whole && n === level);
      });
      if (some && !whole) live.set(p.live, p);
    }
    for (const c of new Set(this.parts.map((p) => p.live))) {
      const p = live.get(c);
      show(c, p !== undefined);
      if (!p) continue;
      let q = sharp;
      while (q / 2 >= size && q > sharp / 8) q /= 2;
      const key = `${p.a}|${p.who}|${i.toFixed(3)}|${q}`;
      if (this.painted.get(c) === key) continue;
      this.painted.set(c, key);
      c.width = Math.round(p.box.w * q);
      c.height = Math.round(p.box.h * q);
      c.style.left = `${p.box.x}px`;
      c.style.top = `${p.box.y}px`;
      c.style.transform = `scale(${1 / q})`;
      c.style.zIndex = `${p.nth}`;
      this.paint(penOf(c), p, i, q);
    }
    for (const s of this.shades) {
      const some = i > s.a;
      show(s.e, some);
      if (some) this.shade(s, Math.min(i, s.b + settled, to));
    }
  }

  private apart(p: number): number {
    const { meets, course } = this.plan;
    return meets ? asideAt(meets, p * course.step) : 0;
  }

  /** One strand, all along. */
  private run(k: number): Float64Array {
    const n = this.way.x.length;
    const out = new Float64Array(n * 3);
    for (let p = 0; p < n; p++) this.lay(out, k, p, 0, 0);
    return out;
  }

  /** Where a strand lies at a point; `open` is how far it is unwound there, towards the turn `ends`. */
  private lay(out: Float64Array, k: number, p: number, open: number, ends: number): void {
    const { way, n: count } = this;
    const { threads, weight } = this.plan;
    const n = way.x.length;
    const wide = count > 1 ? (threads[k]?.width ?? 0) * weight * OUT : 0;
    const lone = this.apart(p);
    const near = 1 - smoothstep(0, LOOSE * weight, lone);
    const wound = lerp((way.far[p] as number) * this.turn, ends, open);
    const a = wound + (k * Math.PI * 2) / count;
    const off = (k % 2 ? 1 : -1) * lone + near * wide * (1 + OPEN * open) * Math.sin(a);
    const lo = Math.max(0, p - 2);
    const hi = Math.min(n - 1, p + 2);
    const dx = (way.x[hi] as number) - (way.x[lo] as number);
    const dy = (way.y[hi] as number) - (way.y[lo] as number);
    const l = Math.hypot(dx, dy) || 1;
    out[p * 3] = (way.x[p] as number) - (dy / l) * off;
    out[p * 3 + 1] = (way.y[p] as number) + (dx / l) * off;
    out[p * 3 + 2] = near > 0 && count > 1 ? Math.cos(a) : 1;
  }

  /** Unwinds their ends, now that the tip has come to `i`. */
  private bend(i: number): void {
    if (this.end === i || this.n < 2) return;
    this.end = i;
    const [was, till] = this.bent;
    const from = Math.max(0, Math.floor(i - this.loose));
    const to = Math.min(this.way.x.length - 1, Math.ceil(i) + 2);
    const ends = lingering(this.farAt(i) * this.turn);
    this.now.forEach((run, k) => {
      const laid = this.runs[k] as Float64Array;
      run.set(laid.subarray(was * 3, (till + 1) * 3), was * 3);
      for (let p = from; p <= to; p++)
        this.lay(run, k, p, smoothstep(i - this.loose, i, p) ** 1.5, ends);
    });
    this.bent = [from, to];
  }

  private at(run: Float64Array, p: number): [number, number] {
    const n = run.length / 3 - 1;
    const c = clamp(p, 0, n);
    const i = Math.min(Math.floor(c), n - 1);
    const k = c - i;
    const v = (j: number) => {
      const a = run[i * 3 + j] as number;
      return a + ((run[i * 3 + 3 + j] as number) - a) * k;
    };
    return [v(0), v(1)];
  }

  /** How much of its width a strand has at a point, when the tip has come to `i`. */
  private full(p: number, i: number): number {
    const round = (d: number) => {
      const k = 1 - clamp((d / this.tip) * (TIP / FINE) * 1.4, 0, 1);
      return (
        Math.sqrt(1 - k * k) * lerp(FINE, 1, Math.sin((clamp(d / this.tip, 0, 1) * Math.PI) / 2))
      );
    };
    return round(i - p) * (this.plan.mark ? round(p - this.plan.from) : 1);
  }

  /** Adds a stretch of a strand, `wide` across, to the path. */
  private ribbon(
    g: Paint,
    run: Float64Array,
    a: number,
    b: number,
    i: number,
    wide: number,
    dx = 0,
    dy = 0,
  ): void {
    const lo = Math.max(a, 0);
    const hi = Math.min(b, i, run.length / 3 - 1);
    if (hi - lo < 1e-3) return;
    const ps = [lo];
    for (let p = Math.floor(lo) + 1; p < hi; p++) ps.push(p);
    // The round end needs its points closer together.
    for (const d of [0.06, 0.04, 0.024, 0.012, 0.005, 0.0015]) {
      ps.push(i - d * this.tip);
      if (this.plan.mark) ps.push(this.plan.from + d * this.tip);
    }
    ps.push(hi);
    const own = ps.filter((p) => p >= lo && p <= hi).sort((x, y) => x - y);
    const right: [number, number][] = [];
    own.forEach((p, n) => {
      const [x, y] = this.at(run, p);
      const [x0, y0] = this.at(run, p - 1);
      const [x1, y1] = this.at(run, p + 1);
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      const full = this.full(p, i);
      const nx = -(y1 - y0) / l;
      const ny = (x1 - x0) / l;
      // Moved towards the light, but only across the strand, or its cut ends would not meet.
      const by = (dx * nx + dy * ny) * full;
      const left = by + (wide / 2) * full;
      const other = by - (wide / 2) * full;
      if (n === 0) g.moveTo(x + nx * left, y + ny * left);
      else g.lineTo(x + nx * left, y + ny * left);
      right.push([x + nx * other, y + ny * other]);
    });
    for (const [x, y] of right.reverse()) g.lineTo(x, y);
    g.closePath();
  }

  /** Where a strand lies over the other, or under it, between two points. */
  private stretches(k: number, a: number, b: number, over: boolean): [number, number][] {
    const run = this.now[k] as Float64Array;
    const out: [number, number][] = [];
    let since: number | null = null;
    const is = (p: number) => (run[p * 3 + 2] as number) >= 0 === over;
    // Whole stretches, or a piece would shade its edges as if they were the ends of one.
    const more = Math.PI / this.turn;
    const lo = Math.max(0, Math.floor(a - more));
    const hi = Math.min(run.length / 3 - 1, Math.ceil(b + more));
    for (let p = lo; p <= hi; p++) {
      if (is(p) && since === null) since = p;
      if (!is(p) && since !== null) {
        out.push([since, p]);
        since = null;
      }
    }
    if (since !== null) out.push([since, hi]);
    return out.map(([x, y]) => [x - 1.1, y + 0.1]);
  }

  private paint(g: Paint, part: Part, i: number, q: number): void {
    const { threads, weight, course } = this.plan;
    this.bend(i);
    g.setTransform(q, 0, 0, q, -part.box.x * q, -part.box.y * q);
    const fill = (color: string, add: () => void) => {
      g.beginPath();
      add();
      g.fillStyle = color;
      g.fill();
    };
    for (const over of [false, true]) {
      const late = over || part.who.length === 1 ? 0 : BELOW;
      const a = part.a === this.plan.from ? part.a : part.a - LAP + late;
      const b = Math.min(part.b + LAP + late, course.points.length / 2 - 1);
      const lots = part.who.map((k) => ({
        k,
        run: this.now[k] as Float64Array,
        end: i - k * this.lag,
        w: (threads[k]?.width ?? 0) * weight,
        color: threads[k]?.color ?? '#000000',
        list: this.stretches(k, a, b, over),
      }));
      const within = (list: readonly (readonly [number, number])[], more = 0) =>
        list
          .map(([x, y]) => [Math.max(x, a - more), Math.min(y, b + more)] as const)
          .filter(([x, y]) => y > x);
      if (over && part.who.length > 1) {
        // Where one passes over the other it leaves it in its shade, darkest in the middle.
        g.globalCompositeOperation = 'source-atop';
        for (const { run, w, list, end } of lots)
          for (const [x, y] of list) {
            const mid = (x + y) / 2;
            const half = (Math.PI / 2 / this.turn) * 0.92;
            if (y - x < 2) continue;
            for (const [share, wide, dark] of [
              [0.8, 1.9, 0.15],
              [0.66, 1.6, 0.2],
              [0.52, 1.36, 0.26],
              [0.4, 1.16, 0.32],
            ] as const)
              fill(blend(SHADE, SHADE, 0, dark), () =>
                this.ribbon(
                  g,
                  run,
                  Math.max(x, mid - half * share),
                  Math.min(y, mid + half * share),
                  end,
                  w * wide,
                  w * 0.1,
                  w * 0.1,
                ),
              );
          }
        g.globalCompositeOperation = 'source-over';
      }
      for (const { run, w, color, list, end } of lots) {
        for (const [wide, dx, dy, tone] of [
          [1, 0, 0, blend(color, RIM, 0.62)],
          [0.86, -0.03, -0.035, blend(color, RIM, 0.26)],
          [0.68, -0.07, -0.08, color],
          [0.46, -0.115, -0.135, blend(color, LIT, 0.42)],
          [0.25, -0.15, -0.175, blend(color, LIT, 0.85)],
          [0.1, -0.165, -0.19, blend(LIT, GLINT, 0.8)],
        ] as const)
          fill(tone, () => {
            for (const [x, y] of within(list))
              this.ribbon(g, run, x, y, end, w * wide, dx * w, dy * w);
          });
        this.fibres(g, run, w, within(list, w / course.step), end);
      }
    }
  }

  /** The fibres of the thread itself, wound the other way. */
  private fibres(
    g: Paint,
    run: Float64Array,
    w: number,
    list: readonly (readonly [number, number])[],
    i: number,
  ): void {
    const { step } = this.plan.course;
    const every = (w * 0.25) / step;
    const reach = (w * 0.44) / step;
    g.globalCompositeOperation = 'source-atop';
    g.lineCap = 'butt';
    for (const [shift, wide, color] of [
      [0, 0.05, 'rgba(92,34,10,.34)'],
      [0.36, 0.042, 'rgba(255,244,200,.3)'],
    ] as const) {
      g.beginPath();
      for (const [x, y] of list) {
        const end = this.farAt(y);
        for (let n = Math.ceil(this.farAt(x) / every); n * every < end; n++) {
          // No two lie quite alike.
          const p = this.pointAt((n + shift + 0.16 * Math.sin(n * 2.4)) * every);
          if (p > i) continue;
          for (let j = 0; j <= 6; j++) {
            const a = (j / 6 - 0.5) * Math.PI;
            const s = p + (a / Math.PI) * 2 * reach;
            const [px, py] = this.at(run, s);
            const [x0, y0] = this.at(run, s - 1);
            const [x1, y1] = this.at(run, s + 1);
            const l = Math.hypot(x1 - x0, y1 - y0) || 1;
            const h = Math.sin(a) * w * 0.47 * this.full(p, i);
            const X = px + ((y1 - y0) / l) * h;
            const Y = py - ((x1 - x0) / l) * h;
            if (j) g.lineTo(X, Y);
            else g.moveTo(X, Y);
          }
        }
      }
      g.lineWidth = w * wide;
      g.strokeStyle = color;
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  private farAt(p: number): number {
    const n = this.far.length - 1;
    const i = Math.min(Math.floor(clamp(p, 0, n)), n - 1);
    return lerp(this.far[i] as number, this.far[i + 1] as number, clamp(p, 0, n) - i);
  }

  private pointAt(far: number): number {
    let lo = 0;
    let hi = this.far.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((this.far[mid] as number) <= far) lo = mid;
      else hi = mid;
    }
    const from = this.far[lo] as number;
    return lo + clamp((far - from) / ((this.far[hi] as number) - from || 1), 0, 1);
  }

  private room(who: readonly number[], a: number, b: number, grid: number, more = 0): Box {
    // And room for the ends, which lie further apart before they are wound.
    const wide = Math.max(...this.plan.threads.map((s) => s.width)) * this.plan.weight * 1.3 + more;
    let [l, t, r, d] = [1e9, 1e9, -1e9, -1e9];
    for (const k of who) {
      const run = this.runs[k] as Float64Array;
      const hi = Math.min(run.length / 3 - 1, Math.ceil(b + LAP + BELOW + 1));
      for (let p = Math.max(0, Math.floor(a - LAP - 1)); p <= hi; p++) {
        l = Math.min(l, run[p * 3] as number);
        r = Math.max(r, run[p * 3] as number);
        t = Math.min(t, run[p * 3 + 1] as number);
        d = Math.max(d, run[p * 3 + 1] as number);
      }
    }
    const x = Math.floor((l - wide) / grid) * grid;
    const y = Math.floor((t - wide) / grid) * grid;
    return {
      x,
      y,
      w: Math.ceil((r + wide - x) / grid) * grid,
      h: Math.ceil((d + wide - y) / grid) * grid,
    };
  }

  // ---- The shadow ------------------------------------------------------------------------------------

  /**
   * Each piece darkens only what the pieces before it left light, so together they are one even
   * shadow: no darker where two pieces lap, or where the writing crosses itself.
   */
  private buildShadow(): void {
    const { from, to } = this.plan;
    const u = this.unit;
    const who = this.plan.threads.map((_, k) => k);
    const spans: [number, number][] = [];
    for (let a = from; a < to; a += PIECE) {
      const b = to - a < PIECE * 1.4 ? to : a + PIECE;
      spans.push([a, b]);
      if (b === to) break;
    }
    const rooms = spans.map(([a, b]) => this.room(who, a, b, u, u * 6));
    const x0 = Math.min(...rooms.map((r) => r.x));
    const y0 = Math.min(...rooms.map((r) => r.y));
    const W = Math.round((Math.max(...rooms.map((r) => r.x + r.w)) - x0) / u);
    const H = Math.round((Math.max(...rooms.map((r) => r.y + r.h)) - y0) / u);
    const seen = new Float32Array(W * H);
    spans.forEach(([a, b], n) => {
      const room = rooms[n] as Box;
      const w = Math.round(room.w / u);
      const h = Math.round(room.h / u);
      const ox = Math.round((room.x - x0) / u);
      const oy = Math.round((room.y - y0) / u);
      const before = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        before.set(seen.subarray((oy + y) * W + ox, (oy + y) * W + ox + w), y * w);
      const e = laid(painted(w, h, undefined, true), this.shadow, room.x, room.y, u);
      e.classList.add('show-thread-shade');
      show(e, false);
      const s = { a, b, box: room, e, before };
      this.shades.push(s);
      const own = this.shade(
        s,
        Math.min(b + this.tip + this.lag + this.loose + LAP + BELOW + 2, to),
      );
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const at = (oy + y) * W + ox + x;
          seen[at] = Math.max(seen[at] as number, (own?.[y * w + x] as number) ?? 0);
        }
    });
  }

  private shade(s: Shade, i: number): Float32Array | null {
    const key = i.toFixed(3);
    if (this.painted.get(s.e) === key) return null;
    this.painted.set(s.e, key);
    const g = penOf(s.e, true);
    const { width: w, height: h } = s.e;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.filter = 'blur(1.7px)';
    g.setTransform(1 / this.unit, 0, 0, 1 / this.unit, -s.box.x / this.unit, -s.box.y / this.unit);
    this.bend(i);
    g.beginPath();
    this.now.forEach((run, k) => {
      const wide = (this.plan.threads[k]?.width ?? 0) * this.plan.weight * 1.12;
      this.ribbon(g, run, s.a - 8, s.b, i - k * this.lag, wide);
    });
    g.fillStyle = '#000';
    g.fill();
    g.filter = 'none';
    const image = g.getImageData(0, 0, w, h);
    const [r, gr, bl] = [1, 3, 5].map((at) => Number.parseInt(SHADOW.slice(at, at + 2), 16));
    const own = new Float32Array(w * h);
    for (let n = 0; n < own.length; n++) {
      const was = s.before[n] as number;
      const now = ((image.data[n * 4 + 3] as number) / 255) * DARK;
      own[n] = now;
      const more = now > was ? (now - was) / (1 - was) : 0;
      image.data[n * 4] = r as number;
      image.data[n * 4 + 1] = gr as number;
      image.data[n * 4 + 2] = bl as number;
      image.data[n * 4 + 3] = Math.round(more * 255);
    }
    g.putImageData(image, 0, 0);
    return own;
  }
}

/** How far a dot reaches from its middle, in widths of the thread. */
const KNOT = 1.35;

/** The dot of an i: a small ball the thread is wound into. */
export class Knot {
  private readonly all: { e: HTMLCanvasElement; q: number }[] = [];
  private readonly under: HTMLCanvasElement;
  private readonly x: number;
  private readonly y: number;
  private readonly shadow: HTMLElement;
  private readonly weight: number;

  constructor(
    o: {
      x: number;
      y: number;
      thread: { color: string; width: number };
      weight: number;
      sharp: number;
    },
    line: Element,
    shadow: HTMLElement,
  ) {
    this.x = o.x;
    this.y = o.y;
    this.shadow = shadow;
    this.weight = o.weight;
    const r = o.thread.width * o.weight * KNOT;
    const half = r * 1.1;
    let c = painted(half * 2 * o.sharp, half * 2 * o.sharp, (g, w) => {
      g.setTransform(w / 2.2, 0, 0, w / 2.2, w / 2, w / 2);
      wind(g, o.thread.color);
    });
    for (let q = c.width / (half * 2), n = 0; n < 4; q /= 2, n++) {
      if (n) c = halved(c);
      this.all.push({ e: laid(c, line, o.x - half, o.y - half, 1 / q), q });
    }
    for (const { e } of this.all) e.style.transformOrigin = '50% 50%';
    const s = painted(48, 48, (g) => {
      const f = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      for (const [at, a] of [
        [0, DARK],
        [0.42, DARK * 0.94],
        [0.62, DARK * 0.5],
        [0.82, DARK * 0.12],
        [1, 0],
      ] as const)
        f.addColorStop(at, blend(SHADOW, SHADOW, 0, Math.min(a, 0.99)));
      g.fillStyle = f;
      g.fillRect(0, 0, 48, 48);
    });
    const reach = r * 1.65;
    this.under = laid(s, shadow, o.x - reach, o.y - reach, reach / 24);
  }

  light(dx: number, dy: number, dark: number): void {
    const w = this.weight;
    this.shadow.style.transform = `translate(${(dx * w).toFixed(1)}px,${(dy * w).toFixed(1)}px)`;
    style(this.under, 'opacity', dark.toFixed(3));
  }

  /** `k` is how far it has been wound, 0 to 1. */
  draw(size: number, k: number): void {
    let level = 0;
    while (level < this.all.length - 1 && (this.all[level + 1]?.q ?? 0) >= size) level++;
    const grown = 1 - (1 - clamp(k, 0, 1)) ** 3;
    this.all.forEach(({ e, q }, n) => {
      show(e, grown > 0 && n === level);
      const at = e.width / 2;
      // It grows about its own middle.
      style(
        e,
        'transform',
        `translate(${(at / q - at).toFixed(2)}px,${(at / q - at).toFixed(2)}px) scale(${(grown / q).toFixed(5)})`,
      );
    });
    show(this.under, grown > 0.35);
  }
}

/** A ball of thread, 1 across from its middle. */
function wind(g: Paint, color: string): void {
  g.save();
  g.beginPath();
  g.arc(0, 0, 1, 0, 7);
  g.fillStyle = blend(color, RIM, 0.62);
  g.fill();
  g.clip();
  g.lineCap = 'round';
  // One way round, and then across it.
  for (const [turn, reach] of [
    [0.5, 0.94],
    [-0.75, 0.62],
    [1.45, 0.3],
  ] as const) {
    g.save();
    g.rotate(turn);
    for (let y = -reach; y <= reach; y += 0.2) {
      const x = Math.sqrt(Math.max(0, 1 - y * y));
      for (const [wide, up, tone] of [
        [0.23, 0, blend(color, RIM, 0.62)],
        [0.18, -0.01, blend(color, RIM, 0.12)],
        [0.11, -0.03, blend(color, LIT, 0.45)],
        [0.04, -0.045, blend(LIT, GLINT, 0.5)],
      ] as const) {
        g.lineWidth = wide;
        g.strokeStyle = tone;
        g.beginPath();
        g.moveTo(-x, y * 0.86 + up);
        g.quadraticCurveTo(0, y * 0.86 + 0.34 + up, x, y * 0.86 + up);
        g.stroke();
      }
    }
    g.restore();
  }
  // Round, and lit from the upper left.
  const s = g.createRadialGradient(-0.36, -0.42, 0.1, -0.1, -0.12, 1.16);
  s.addColorStop(0, 'rgba(255,246,206,.42)');
  s.addColorStop(0.4, 'rgba(255,214,130,0)');
  s.addColorStop(0.72, 'rgba(110,44,10,.22)');
  s.addColorStop(1, 'rgba(70,24,8,.75)');
  g.fillStyle = s;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/** Gold threads, one for each person the keepsake is for. */
export const strands: Material = {
  whole(stage, { runs, marks }) {
    const { plan, weight } = stage;
    const shadow = box('show-lay', stage.under);
    const line = box('show-lay', stage.under);
    const sharp = STAGE.width / plan.follow;
    const people = plan.threads ?? 2;
    line.dataset.threads = String(people);
    const threadsOf = ({ strokes }: LineSpec) => {
      const all = strokes.map(({ color, width }) => ({ color, width }));
      return people === 1
        ? all.slice(0, 1).map((q) => ({ ...q, width: q.width * ALONE }))
        : all.slice(0, 2);
    };
    const long = runs.map(
      (run) =>
        new Strands(
          {
            course: run.course,
            from: run.from,
            to: run.to,
            threads: threadsOf(run),
            meets: plan.meets,
            weight,
            sharp,
          },
          line,
          shadow,
        ),
    );
    const short = marks.map((m) => {
      const threads = threadsOf(m);
      const [thread] = threads;
      if (m.to < 6 && thread) {
        const [x, y] = m.mark.start;
        return { m, dot: new Knot({ x, y, thread, weight, sharp }, line, shadow) };
      }
      const { course, from, to } = m;
      return {
        m,
        bar: new Strands({ course, from, to, threads, weight, sharp, mark: true }, line, shadow),
      };
    });
    const { step } = stage.track.course;
    const until = stage.leaving(stage.keepsake.project.camera.stops[0]?.id ?? '');
    const home = plan.home / step;
    return {
      draw(frame, i) {
        // They set out while the first words are still up.
        const come = frame.t < until ? home * smoothstep(0.9, until - 0.2, frame.t) : i;
        const drawn = Math.min(i, come);
        // The sun goes down, and shadows grow long and faint.
        const low = lerp(0.7, 1.5, clamp(frame.t / Math.max(stage.revealAt, 1), 0, 1));
        const dark = 1 - 0.7 * frame.reveal;
        for (const s of long) {
          s.draw(frame.size, drawn);
          s.light(64 * low, 58 * low, dark);
        }
        const s = frame.runner?.s ?? 0;
        for (const { m, dot, bar } of short) {
          const k = markDrawn(m, s);
          dot?.draw(frame.size, k);
          bar?.draw(frame.size, k * m.to);
          (dot ?? bar)?.light(64 * low, 58 * low, dark);
        }
      },
    };
  },
};
