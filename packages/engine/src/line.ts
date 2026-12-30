/**
 * One line running through a keepsake (Decided #23): where it goes, who draws each stretch of it, and
 * where the runner is along it at any moment. The engine knows nothing about soccer or guitars: a
 * favorite hands in numbers that say how it moves (`MoveFeel`). Pure, like everything here
 * (invariant 1): the same line and the same `t` give the same place, whatever was shown before.
 */
import type { Pose } from '@recherish/schema';
import { clamp, lerp, smoothstep } from './math.ts';
import type { Cubic } from './spline.ts';
import type { Size } from './world.ts';

/** A line as evenly spaced points, so a place on it is simply how far along it is. */
export interface LineCourse {
  /** World units between points. */
  step: number;
  length: number;
  /** x, y of every point, one after the other. */
  points: Float64Array;
  /** How far along each curve ends. */
  ends: number[];
  at(s: number): { x: number; y: number };
  /** Which way the line is heading there (unit length). */
  heading(s: number): { x: number; y: number };
  /** The same journey with the letters' wiggles smoothed away: what a camera follows. */
  calm(s: number): { x: number; y: number };
}

/**
 * Lays the curves end to end. `calmReach` is how much of the line, either side, the calm course
 * averages over: about the height of a letter.
 */
export function layLine(
  start: readonly [number, number],
  curves: readonly Cubic[],
  step = 12,
  calmReach = 1260,
): LineCourse {
  const xs: number[] = [start[0]];
  const ys: number[] = [start[1]];
  const ends: number[] = [];
  let px = start[0];
  let py = start[1];
  let from = start;
  let total = 0;
  let next = step;
  for (const c of curves) {
    const rough =
      Math.hypot(c[0] - from[0], c[1] - from[1]) +
      Math.hypot(c[2] - c[0], c[3] - c[1]) +
      Math.hypot(c[4] - c[2], c[5] - c[3]);
    const n = Math.max(8, Math.ceil(rough / (step / 3)));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const q = 1 - u;
      const x =
        q * q * q * from[0] + 3 * q * q * u * c[0] + 3 * q * u * u * c[2] + u * u * u * c[4];
      const y =
        q * q * q * from[1] + 3 * q * q * u * c[1] + 3 * q * u * u * c[3] + u * u * u * c[5];
      const d = Math.hypot(x - px, y - py);
      while (d > 0 && total + d >= next) {
        const k = (next - total) / d;
        xs.push(px + (x - px) * k);
        ys.push(py + (y - py) * k);
        next += step;
      }
      total += d;
      px = x;
      py = y;
    }
    ends.push(total);
    from = [c[4], c[5]];
  }
  const count = xs.length;
  const points = new Float64Array(count * 2);
  for (let i = 0; i < count; i++) {
    points[i * 2] = xs[i] as number;
    points[i * 2 + 1] = ys[i] as number;
  }
  // The calm course: each point is the middle of the stretch around it.
  const sumX = new Float64Array(count + 1);
  const sumY = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    sumX[i + 1] = (sumX[i] as number) + (points[i * 2] as number);
    sumY[i + 1] = (sumY[i] as number) + (points[i * 2 + 1] as number);
  }
  const reach = Math.max(1, Math.round(calmReach / step));
  const calmAt = (i: number) => {
    const w = Math.min(reach, i, count - 1 - i);
    const n = 2 * w + 1;
    return {
      x: ((sumX[i + w + 1] as number) - (sumX[i - w] as number)) / n,
      y: ((sumY[i + w + 1] as number) - (sumY[i - w] as number)) / n,
    };
  };
  const length = (count - 1) * step;
  const between = <T>(s: number, pick: (i: number) => T): [T, T, number] => {
    const at = clamp(s / step, 0, count - 1);
    const i = Math.min(Math.floor(at), count - 1);
    return [pick(i), pick(Math.min(i + 1, count - 1)), at - i];
  };
  const point = (i: number) => ({ x: points[i * 2] as number, y: points[i * 2 + 1] as number });
  const blend = (s: number, pick: (i: number) => { x: number; y: number }) => {
    const [a, b, k] = between(s, pick);
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
  };
  return {
    step,
    length,
    points,
    ends: ends.map((e) => Math.min(e, length)),
    at: (s) => blend(s, point),
    heading: (s) => {
      const a = blend(s - step * 2, point);
      const b = blend(s + step * 2, point);
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    },
    calm: (s) => blend(s, calmAt),
  };
}

/** How a favorite moves, in numbers. Every way of moving is these, tuned (`phase-1c.md`). */
export interface MoveFeel {
  /** How fast it goes along the line, in world units a second. */
  pace: number;
  /** 0 eases away like a boat; 1 is off at once and slowing, like a struck ball. */
  strike: number;
  /** Seconds between beats: what the bounces and the drawings keep time with. The camera never does. */
  beat: number;
  /**
   * Leaving the ground: how high, in its own heights; how far each hop carries, in world units; and
   * how much lower each hop is than the one before (0 keeps bouncing, 1 stops after one). `air` is
   * how much of each hop is off the ground: 1 is all of it.
   */
  hop: { height: number; length: number; fade: number; air?: number };
  /** How high the camera rises going from photo to photo: 1 skims, 2 climbs. */
  rise: number;
}

/** A stretch of the line drawn by one favorite. */
export interface LineAct {
  from: number;
  to: number;
  feel: MoveFeel;
}

/** What `compile` needs to send the camera along a line. */
export interface LineTrack {
  course: LineCourse;
  acts: readonly LineAct[];
  /** Whatever draws it is thrown from here, and off at once. */
  thrownFrom?: number;
  /** How far along the line the runner waits at each stop, by stop. */
  rests: ReadonlyMap<string, number>;
  /** The very last stretch takes so many seconds at least, however short it is: a fence is jumped in its own time. */
  lastTakes?: number;
  /** World units across the picture while the camera goes with the runner. */
  follow: number;
  /** From this far along, the camera lets the runner go: it is already pulling back to see it all. */
  alone?: number;
  /**
   * Between the line and a part of the life the camera rises until it as good as sees both, so that there
   * is something in the picture all the way.
   */
  bridges?: boolean;
  /**
   * Until the runner is this far along, the camera comes down to it no faster than it can keep it in the
   * picture: from a view of all there is, where the line begins may lie far to one side.
   */
  keeps?: number;
}

/** The runner going from one resting place to the next, or to where another takes over. */
export interface Leg {
  start: number;
  dur: number;
  from: number;
  to: number;
  act: number;
  /** It hands the line over at its end, or takes it over at its start. */
  handsOver: boolean;
  takesOver: boolean;
  /** It sets off otherwise than whoever draws it does as a rule (`strike` of its feel). */
  strike?: number;
}

/** Out of a hand, it is as fast as it gets. */
const THROWN_STRIKE = 0.85;

/** Seconds the camera has to leave the photo before the runner sets off. */
const LEAD_SEC = 0.5;
/** Seconds the runner lies still before the camera is all the way there. */
const SETTLE_SEC = 0.3;
/** The breath as the line changes hands. */
export const HANDOVER_SEC = 0.7;
const LEG_SEC = { min: 1.5, max: 11 };

/** The legs of one journey along the line, timed from 0, and how long the whole of it takes. */
export function planLegs(track: LineTrack, from: number, to: number): { legs: Leg[]; dur: number } {
  const legs: Leg[] = [];
  let at = from;
  let t = LEAD_SEC;
  for (let guard = 0; guard < 64 && at < to - 1; guard++) {
    const act = actAt(track.acts, at);
    const a = track.acts[act] as LineAct;
    const end = act === track.acts.length - 1 ? to : Math.min(to, a.to);
    const handsOver = end < to - 1;
    const least = end > track.course.length - 1 ? (track.lastTakes ?? 0) : 0;
    const dur = Math.max(clamp((end - at) / a.feel.pace, LEG_SEC.min, LEG_SEC.max), least);
    legs.push({
      start: t,
      dur,
      from: at,
      to: end,
      act,
      handsOver,
      takesOver: legs.length > 0,
      ...(Math.abs(at - (track.thrownFrom ?? -9)) < 1
        ? { strike: Math.max(a.feel.strike, THROWN_STRIKE) }
        : {}),
    });
    t += dur + (handsOver ? HANDOVER_SEC : 0);
    at = end;
  }
  return { legs, dur: t + SETTLE_SEC };
}

/** Who is drawing at a place on the line; where two meet, the one that goes on. */
export function actAt(acts: readonly LineAct[], s: number): number {
  for (let i = acts.length - 1; i > 0; i--) if (s >= (acts[i] as LineAct).from - 0.5) return i;
  return 0;
}

/** Share of a leg covered by a share of its time. */
export function stride(strike: number, v: number): number {
  const p = clamp(v, 0, 1);
  const eased = p * p * p * (p * (p * 6 - 15) + 10) * 0.45 + p * p * (3 - 2 * p) * 0.55;
  const struck = 1 - (1 - p) ** 2.2;
  return lerp(eased, struck, strike);
}

export interface RunnerState {
  /** How far along the line it is. */
  s: number;
  /** Who is drawing: an index into the acts. */
  act: number;
  /** The leg it is on or last finished; -1 before the first. */
  leg: number;
  moving: boolean;
  /** Seconds since it last set off, and since it last came to rest (Infinity before). */
  sinceOff: number;
  sinceRest: number;
  /** How fast it goes, as a share of its usual pace. */
  speed: number;
}

/** Where the runner is at `t`, from the legs of the whole story in order. */
export function runnerAt(
  legs: readonly Leg[],
  acts: readonly LineAct[],
  t: number,
  home: number,
): RunnerState {
  let k = -1;
  for (let i = 0; i < legs.length && t >= (legs[i] as Leg).start; i++) k = i;
  if (k < 0) {
    return {
      s: home,
      act: actAt(acts, home),
      leg: -1,
      moving: false,
      sinceOff: Number.POSITIVE_INFINITY,
      sinceRest: Number.POSITIVE_INFINITY,
      speed: 0,
    };
  }
  const leg = legs[k] as Leg;
  const feel = (acts[leg.act] as LineAct).feel;
  const v = (t - leg.start) / leg.dur;
  const { strike = feel.strike } = leg;
  const s = lerp(leg.from, leg.to, stride(strike, v));
  const moving = v < 1;
  const dv = 0.004;
  const speed = moving
    ? ((stride(strike, v + dv) - stride(strike, v)) / dv / leg.dur) *
      ((leg.to - leg.from) / feel.pace)
    : 0;
  return {
    s,
    act: leg.act,
    leg: k,
    moving,
    sinceOff: t - leg.start,
    sinceRest: moving ? Number.POSITIVE_INFINITY : t - leg.start - leg.dur,
    speed,
  };
}

/**
 * How many whole hops one that steps through each hop makes on a leg this long. It always makes one,
 * and is always back on its feet at the end.
 */
export function hopsIn(feel: MoveFeel, way: number): number {
  return Math.max(1, Math.round(way / Math.max(feel.hop.length, 1)));
}

/**
 * Where it comes down along a leg, measured from where it set off, not counting where it comes to rest. One that is
 * `whole` makes only whole hops; one that bounces along goes hop after hop, and rolls the last bit if that is short.
 */
export function landingsIn(feel: MoveFeel, way: number, whole: boolean): number[] {
  const { length } = feel.hop;
  if (length <= 0) return [];
  const hops = whole ? hopsIn(feel, way) : Math.ceil(way / length - 0.5);
  const each = whole ? way / hops : length;
  return Array.from({ length: Math.max(0, hops - 1) }, (_, k) => (k + 1) * each);
}

/**
 * How far to the side of the line's middle it is after going `gone` along a leg: from the middle to each of
 * `places` in turn, one a hop, and back in the middle where it comes to rest.
 */
export function acrossAt(
  places: readonly number[],
  length: number,
  gone: number,
  left: number,
): number {
  if (places.length === 0 || length <= 0 || gone <= 0) return 0;
  const n = Math.floor(gone / length);
  const at = (k: number) => (k < 0 ? 0 : (places[k % places.length] as number));
  const calm = smoothstep(0, length * 1.2, left);
  return (at(n - 1) + (at(n) - at(n - 1)) * smoothstep(0, 1, gone / length - n)) * calm;
}

/** When the runner is at `s`, a place on this leg. */
export function whenAt(leg: Leg, feel: MoveFeel, s: number): number {
  const { strike = feel.strike } = leg;
  const share = (s - leg.from) / Math.max(leg.to - leg.from, 1e-6);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (stride(strike, middle) < share) low = middle;
    else high = middle;
  }
  return leg.start + leg.dur * high;
}

/** How high it is, 0..1, a share `p` of the way through one hop: up only in the middle of it. */
export function leapAt(p: number, air = 1): number {
  const q = (p - 0.5) / air + 0.5;
  return q <= 0 || q >= 1 ? 0 : Math.sin(Math.PI * q);
}

/** How high off the ground it is after going `gone` along a leg, 0..1 of its first hop. */
export function hopAt(feel: MoveFeel, gone: number, left: number): number {
  const { height, length, fade, air = 1 } = feel.hop;
  if (height <= 0 || length <= 0 || gone <= 0) return 0;
  const n = Math.floor(gone / length);
  // It is down again before it comes to rest.
  const calm = smoothstep(0, length * 1.2, left);
  return leapAt(gone / length - n, air) * (1 - fade) ** n * calm;
}

/** How long the camera takes to come to the runner. */
const COME_SEC = 1.35;

/** The camera going with the runner, laid over the plain flight from one view to the next. */
export function withRunner(
  plain: Pose,
  track: LineTrack,
  runner: RunnerState,
  t: number,
  since: number,
  left: number,
  stage: Size,
): Pose {
  // It lets the runner go little by little: all at once would be a leap from one frame to the next.
  const alone = track.alone ?? Number.POSITIVE_INFINITY;
  const w =
    smoothstep(0, COME_SEC, since) *
    (1 - smoothstep(0.1, 1.9, 1.9 - left)) *
    (1 - smoothstep(alone - track.follow, alone, runner.s));
  if (w <= 0) return plain;
  const { course } = track;
  const feel = (track.acts[runner.act] as LineAct).feel;
  const ahead = track.follow * 0.03;
  const at = course.calm(runner.s + ahead);
  const near = course.at(runner.s);
  const far = course.calm(runner.s + track.follow * 0.24);
  // It leans into a climb, as a kite does. It never moves with the music: that made people queasy.
  const climb = clamp((at.y - far.y) / (track.follow * 0.24), -1, 1);
  const [x, y] = [lerp(at.x, near.x, 0.16), lerp(at.y, near.y, 0.16)];
  let zoom = Math.exp(lerp(Math.log(plain.zoom), Math.log(stage.width / track.follow), w));
  if (track.bridges) {
    // How far apart the two are, in pictures. It is highest halfway between them, and neither is a dot:
    // a little less than all of the way is enough. As a power it sets off gently.
    const apart = Math.hypot((plain.x - x) / stage.width, (plain.y - y) / stage.height) * zoom;
    zoom /= Math.max(1, apart * 0.8) ** (4 * w * (1 - w));
  }
  const here = { x: lerp(plain.x, x, w), y: lerp(plain.y, y, w) };
  if (runner.s < (track.keeps ?? 0) && since < COME_SEC) {
    const [dx, dy] = [Math.abs(near.x - here.x), Math.abs(near.y - here.y)];
    // Not at the very edge, where it would be cut off.
    zoom /= Math.max(1, (Math.max(dx / stage.width, dy / stage.height) * zoom) / 0.4);
  }
  return {
    ...here,
    zoom,
    rotationDeg: plain.rotationDeg + w * climb * 7,
  };
}
