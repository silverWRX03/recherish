/**
 * What hangs loose from somebody: hair, and cloth. It swings after them, and hangs straight down when they are upside
 * down. Any moment can be asked for, in any order, so nothing here remembers how it hung a moment ago: that is reckoned
 * each time, from where whatever it hangs on was during the seconds before (invariant 1).
 */
import { type Point, TALL } from './body.ts';
import { clamp, smoothstep } from './math.ts';

/** Where somebody is at a moment, in their own units. */
export interface Hooked {
  /** Their place in the world, and how far the picture is turned against it, in radians. */
  at: Point;
  turned: number;
  /** From there to each hook, upright on the picture, and how far round from hanging down the thing would lie there. */
  hooks: readonly Hook[];
}

export interface Hook extends Point {
  deg: number;
  /** How wide whoever it is on is seen: 1 looking to the right, -1 to the left, 0 straight at us. */
  wide?: number;
}

export interface Hung {
  /** Which of the hooks it hangs on. */
  hook: number;
  /** How long each link of it is, the first one first. */
  links: readonly number[];
  /** How firmly it is held the way it lies on them, 0 for not at all. */
  held?: number;
  /** How far it can swing from there, in degrees. */
  most?: number;
  /** How soon it comes to rest; more is sooner. */
  calms: number;
  /** It hangs behind a head, and never swings through it to the face. */
  behind?: boolean;
}

/** Everybody weighs what they do: a little slower than life, as it is seen from further away. */
const FALLS = TALL * 4.6;
/** So many moments a second. */
const RATE = 60;
/**
 * It is let go anew after every so many of them. Whoever asks gets one that has swung for a while, and it passes gently
 * into the next: so nobody sees where one was let go.
 */
const ANEW = 45;
/** More than this no hook pulls, in falls: whoever draws a line sets off faster than anybody could. */
const PULLS = 1.1;
/** How firmly hair keeps its line from one link to the next, and how sharply it can bend there, in radians. */
const BENDS = 45;
const SHARP = 1;
/** The air at this speed holds as much as the ground pulls. */
const AIR = TALL * 3.4;

const RAD = Math.PI / 180;
/**
 * Where behind a head hair can be, from the way it lies: from just before the neck, round the back and over the crown,
 * in radians. And how firmly the head keeps it there.
 */
const BACK = [-6 * RAD, 202 * RAD] as const;
const HEAD = 240;
/** So many are kept; whoever goes on needs only the last of them. */
const KEPT = 600;

export class Swings {
  private readonly hung: readonly Hung[];
  private readonly was: (t: number) => Hooked;
  private readonly kept = new Map<number, Hooked>();

  constructor(hung: readonly Hung[], was: (t: number) => Hooked) {
    this.hung = hung;
    this.was = was;
  }

  private moment(i: number): Hooked {
    let one = this.kept.get(i);
    if (!one) {
      if (this.kept.size > KEPT) this.kept.clear();
      one = this.was(i / RATE);
      this.kept.set(i, one);
    }
    return one;
  }

  /** How far each link of each of them hangs from straight down, in degrees: more is to the left on the picture. */
  at(t: number): number[][] {
    const last = Math.floor(t * RATE + 1e-6);
    const now = this.was(t);
    const turn = Math.floor(last / ANEW);
    const next = smoothstep(0, 1, (t * RATE) / ANEW - turn);
    const [long, short] = [turn - 2, turn - 1].map((from) => this.since(from * ANEW, last, t, now));
    return this.hung.map((_, i) => {
      const [a, b] = [long?.[i] as number[], short?.[i] as number[]];
      return a.map((x, n) => (x + round((b[n] as number) - x) * next) / RAD);
    });
  }

  /** The same, in radians, for one that was let go at moment `first`. */
  private since(first: number, last: number, t: number, now: Hooked): number[][] {
    return this.hung.map((one) => {
      const angles = one.links.map(() => 0);
      const speeds = one.links.map(() => 0);
      let before = this.moment(first - 1);
      let speed: Point = { x: 0, y: 0 };
      let long = 1 / RATE;
      for (let i = first; i <= last + 1; i++) {
        const [at, dt] = i > last ? [now, t - last / RATE] : [this.moment(i), 1 / RATE];
        if (dt < 1e-5) break;
        const moved = goes(before, at, one.hook, dt);
        // Each speed is that of the middle of its own while, and so far they are apart.
        const pull = i === first ? { x: 0, y: 0 } : pulls(speed, moved, (long + dt) / 2);
        step(one, at, moved, pull, i === first, dt, angles, speeds);
        [speed, before, long] = [moved, at, dt];
      }
      return angles;
    });
  }
}

/** How fast a hook goes, as the picture shows it. */
function goes(a: Hooked, b: Hooked, hook: number, dt: number): Point {
  const [p, q] = [a.hooks[hook], b.hooks[hook]] as [Point, Point];
  const [dx, dy] = [b.at.x - a.at.x, b.at.y - a.at.y];
  const [c, s] = [Math.cos(b.turned), Math.sin(b.turned)];
  return { x: (dx * c + dy * s + q.x - p.x) / dt, y: (dy * c - dx * s + q.y - p.y) / dt };
}

function pulls(was: Point, now: Point, dt: number): Point {
  const [x, y] = [(now.x - was.x) / dt, (now.y - was.y) / dt];
  const much = Math.hypot(x, y);
  const most = PULLS * FALLS;
  // Gently up to the most there is, so that nothing jerks where it is reached.
  const k = much > 1e-6 ? (most * Math.tanh(much / most)) / much : 0;
  return { x: x * k, y: y * k };
}

function step(
  one: Hung,
  at: Hooked,
  moved: Point,
  pull: Point,
  first: boolean,
  dt: number,
  angles: number[],
  speeds: number[],
): void {
  const fast = Math.hypot(moved.x, moved.y);
  const air = fast > 1e-6 ? (FALLS * Math.tanh(fast / AIR) * 1.1) / fast : 0;
  // All that pulls at a link: the ground, the hook it hangs on, and the air it goes through.
  let [gx, gy] = [-pull.x - moved.x * air, FALLS - pull.y - moved.y * air];
  const lies = (at.hooks[one.hook]?.deg ?? 0) * RAD;
  one.links.forEach((long, i) => {
    if (first) {
      angles[i] = one.held ? lies : Math.atan2(-gx, gy);
      return;
    }
    const a = angles[i] as number;
    let v = speeds[i] as number;
    const over = i ? (angles[i - 1] as number) : undefined;
    // Cloth is held the way it lies, and one link goes on from the other.
    const [line, firm, most] =
      over === undefined ? [lies, one.held ?? 0, (one.most ?? 360) * RAD] : [over, BENDS, SHARP];
    let force = (-gx * Math.cos(a) - gy * Math.sin(a)) / long + firm * round(line - a);
    if (one.behind && over === undefined) force += kept(a, lies, at.hooks[one.hook]?.wide ?? 0);
    // What slows it is reckoned as it is after the step: so no step is ever too long for it.
    v = (v + force * dt) / (1 + one.calms * dt);
    let to = a + v * dt;
    const off = round(to - line);
    if (Math.abs(off) > most) {
      to -= off - clamp(off, -most, most);
      v = 0;
    }
    // The next one hangs on the end of this.
    const turned = (v - (speeds[i] as number)) / dt;
    const [sin, cos] = [Math.sin(to), Math.cos(to)];
    gx += long * (turned * cos - v * v * sin) * 0.4;
    gy += long * (turned * sin + v * v * cos) * 0.4;
    angles[i] = to;
    speeds[i] = v;
  });
}

/**
 * What the head pushes back with, where hair would come round it to the face. Whoever looks down has theirs hanging
 * before it, and no further.
 */
function kept(a: number, lies: number, wide: number): number {
  const side = wide < 0 ? -1 : 1;
  const front = Math.min(BACK[0], round(-lies * side));
  const half = (BACK[1] - front) / 2;
  const off = round((a - lies) * side - front - half);
  const past = Math.abs(off) - half;
  return past > 0 ? -side * Math.sign(off) * past * HEAD * Math.abs(wide) : 0;
}

/** The shorter way round. */
const round = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
