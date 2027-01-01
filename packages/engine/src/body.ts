/**
 * A body with joints, and how it moves (Decided #57). A movement is a few poses, and says what is on the ground when:
 * a foot or the hands stay where they were put down, the body goes over them, and in the air it flies as something
 * thrown does, turning about its own middle. Pure (invariant 1): how far along it is says all there is to know.
 *
 * Everybody is drawn going right, seen from the side, `TALL` high; x is to the right and y down, with the ground at 0.
 */
import { clamp, lerp, smoothstep } from './math.ts';

/** What kind of body it is: the names of its joints, its parts, and what it stands on. A horse is another (`horse.ts`). */
export interface Kind {
  joint: string;
  bone: string;
  foot: string;
}
/** Whatever moves turns, rounds its back, carries its head and can look back. */
export type Shared = 'turn' | 'bend' | 'head' | 'spin';
export type PoseOf<K extends Kind> = Record<K['joint'] | Shared, number>;
/** One part of the body: where it begins, and which way it goes, in degrees round from straight up. */
export interface Bone extends Point {
  deg: number;
  /** How much of its length is seen, 0..1: less than all where it points toward whoever looks, or away from them. */
  seen?: number;
}
export type BodyOf<K extends Kind> = Record<K['bone'], Bone> & {
  /** Which of its pictures what they hold shows, 0..1. */
  look?: number;
};

/** How high somebody stands, in the body's own units, and how long each part of it is. */
export const TALL = 500;
export const BONES = {
  hips: 66,
  chest: 108,
  neck: 30,
  head: 38,
  arm: 84,
  forearm: 74,
  hand: 24,
  thigh: 110,
  shin: 106,
  foot: 46,
} as const;
/** From the middle of a foot's bone to the ground under it, and of a hand's. */
export const SOLE = 11;
/** Two places so near to each other are one. */
const SAME = 4;
const PALM = 7;
/** How far a wrist bends to lay its hand on something, in degrees. */
const WRIST = 60;

/**
 * How it is bent, in degrees. `turn` tips all of it forwards, and goes on counting when it turns over; `bend` rounds the
 * back (less than nothing arches it) and `head` tucks the chin in. An arm hangs at 0, is straight out in front at 90 and
 * overhead at 180. A leg is straight down at 0 and out in front at 90. Elbows and knees bend one way only. An ankle is at
 * 90 on a flat foot, and near 0 with the toes pointed. `N` is the near side, `F` the far one. `spin` turns it round about
 * itself, in whole turns: 0.5 looks back where it came from. A wrist bends on the way its elbow does above 0, and back
 * below it. `asideN` and `asideF` are how far an arm is swung out to the side, toward us or away: from the side it is seen
 * shorter then, and at 90 not at all.
 *
 * What is in the near hand is the `tool`: it points like an arm does, down at 0, out in front at 90, up at 180. Thrown,
 * it is `toolX` and `toolY` away from the hand. With `grip` at 1 the far hand holds it too, `gripAt` along it. What bends,
 * as a flag does, has several pictures, and `toolLook` says which: 0 the first, 1 the last. `handLook` says it of a far
 * hand that is seen from another side as its forearm turns, as on a key in a door.
 *
 * Something loose, such as a puck, goes its own way: `ballX` on from the hips, whichever way they look, and `ballY` up
 * from the ground, which may go up and down there. With `ballHeld` at 1 it goes with the body, as in a hand or on a stick.
 */
export const JOINTS = [
  'turn',
  'bend',
  'head',
  'armN',
  'elbowN',
  'wristN',
  'asideN',
  'armF',
  'elbowF',
  'wristF',
  'asideF',
  'hipN',
  'kneeN',
  'ankleN',
  'hipF',
  'kneeF',
  'ankleF',
  'spin',
  'tool',
  'toolX',
  'toolY',
  'grip',
  'gripAt',
  'toolLook',
  'handLook',
  'ballX',
  'ballY',
  'ballTurn',
  'ballHeld',
] as const;
export type Joint = (typeof JOINTS)[number];
/** These go round and round, and a whole turn more is the same again. */
const ROUND: ReadonlySet<Joint> = new Set(['turn', 'tool', 'ballTurn'] as const);
/** So do these in a swimmer's stroke or a windmill pitch, but never by themselves: an arm comes down in front. */
const ARMS: ReadonlySet<Joint> = new Set(['armN', 'armF', 'elbowN', 'elbowF'] as const);
const WHOLE_WAY_ROUND = 230;
/** What a joint is to go to from `to`, without a turn that nobody would see the sense of. */
const goesTo = (j: Joint, from: number, to: number): number =>
  ROUND.has(j) || (ARMS.has(j) && Math.abs(from - to) > WHOLE_WAY_ROUND) ? nearest(from, to) : from;
export interface People extends Kind {
  joint: Joint;
  bone: BoneName;
  foot: Support;
}
export type Pose3 = PoseOf<People>;

export const UPRIGHT: Pose3 = {
  turn: 0,
  bend: 0,
  head: 0,
  armN: 8,
  elbowN: 8,
  wristN: 0,
  asideN: 0,
  armF: -4,
  elbowF: 8,
  wristF: 0,
  asideF: 0,
  hipN: 0,
  kneeN: 0,
  ankleN: 90,
  hipF: 0,
  kneeF: 0,
  ankleF: 90,
  spin: 0,
  tool: 0,
  toolX: 0,
  toolY: 0,
  grip: 0,
  gripAt: 0,
  toolLook: 0,
  handLook: 0,
  ballX: 0,
  ballY: 0,
  ballTurn: 0,
  ballHeld: 0,
};

/** What holds it up: the near or the far foot, or the hands. */
export type Support = 'N' | 'F' | 'H';

export interface Movement<K extends Kind = People> {
  /** Poses at shares of the way, 0..1; what one doesn't say stays between the ones that do. */
  poses: readonly (readonly [at: number, pose: Partial<PoseOf<K>>])[];
  /**
   * What is on the ground, and from when to when. Nothing between two of them: then it flies. On ice it `glides` so far
   * meanwhile.
   */
  holds: readonly (readonly [by: K['foot'], from: number, to: number, glides?: number])[];
  /** Each flight in turn: how far it goes and how high it rises, in the body's units. */
  flies?: readonly { go: number; rise: number }[];
  /** Looks the other way than it goes, as in a handspring backwards. */
  backwards?: boolean;
  /** Nothing holds it up, as in water: it goes so far, with its hips on the line. */
  afloat?: number;
  /** Seconds it takes, for one that is done in place. */
  takes?: number;
  /** Where its hips are at shares of the way, evenly: for one that says so itself, instead of leaving it to its feet. */
  path?: readonly Point[];
  /** It begins as they stand, or ends so: then nothing has to be made of standing and going to come from one to the other. */
  sets?: boolean;
  stops?: boolean;
}

export interface Point {
  x: number;
  y: number;
}
export type BoneName =
  | 'hips'
  | 'chest'
  | 'head'
  | 'tool'
  | 'ball'
  | `${'arm' | 'forearm' | 'hand' | 'thigh' | 'shin' | 'foot'}${'N' | 'F'}`;
export type Body = BodyOf<People> & {
  /** Which of its pictures the far hand shows, where it has any of its own. */
  handLook?: number;
};

/** How a kind of body hangs together: all that whatever moves one has to know of it. */
export interface Build<K extends Kind> {
  joints: readonly (K['joint'] | Shared)[];
  /** How it stands when nobody says anything else. */
  upright: PoseOf<K>;
  /** What a joint is to go to from `to`, without a turn that nobody would see the sense of. */
  goesTo(j: K['joint'] | Shared, from: number, to: number): number;
  bodyOf(p: PoseOf<K>, at?: Point): BodyOf<K>;
  /** Where a foot touches the ground. */
  touch(b: BodyOf<K>, by: K['foot']): Point;
  /** Bends a leg so that what is on the ground stays at `to`; `much` 0..1. The ground there goes down by so many degrees. */
  plant(b: BodyOf<K>, by: K['foot'], to: Point, much?: number, down?: number): void;
  /** The middle of it all, which flies as a stone does. */
  middleOf(b: BodyOf<K>): Point;
  /** How high its place is above the ground, less than nothing being up. */
  standing(p: PoseOf<K>): number;
  /** Bends it against a line that leans so many degrees. */
  against(p: PoseOf<K>, deg: number): void;
  /** Its feet are so far from its middle, before and behind, that the ground under them may be another. */
  astride?: number;
  /** All it stands on, for one whose feet never go through the ground on their way, however that lies. */
  feet?: readonly K['foot'][];
  /** Puts what goes with it in its place, when its own is `x` on the ground. */
  loose?(b: BodyOf<K>, p: PoseOf<K>, x: number, ground: Ground, against?: number): void;
}

const RAD = Math.PI / 180;
/** From a point so far along `deg`, round from straight up. */
export const along = (p: Point, long: number, deg: number): Point => ({
  x: p.x + Math.sin(deg * RAD) * long,
  y: p.y - Math.cos(deg * RAD) * long,
});
/** Moves `p` round `about`, so many degrees the way a clock goes. */
function turnAbout(p: Point, about: Point, deg: number): void {
  const [sin, cos] = [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  const [dx, dy] = [p.x - about.x, p.y - about.y];
  Object.assign(p, { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos });
}
const degOf = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.y - b.y) / RAD;

/** Every part of it, with the hips at (0, 0). */
export function bodyOf(p: Pose3, at: Point = { x: 0, y: 0 }): Body {
  const waist = along(at, BONES.hips, p.turn);
  const back = p.turn + p.bend;
  const shoulder = along(waist, BONES.chest - 12, back);
  const limb = (from: Point, upper: number, bend: number, l1: number, l2: number, end: number) => {
    const middle = along(from, l1, upper);
    const lower = upper + bend;
    return [
      { ...from, deg: upper },
      { ...middle, deg: lower },
      { ...along(middle, l2, lower), deg: lower + end },
    ] as const;
  };
  const arm = (a: number, e: number, w: number, aside: number) => {
    const seen = aside ? Math.cos(aside * RAD) : 1;
    const all = limb(shoulder, back + 180 - a, -e, BONES.arm * seen, BONES.forearm * seen, -w);
    if (!aside) return all;
    const [upper, lower, hand] = all;
    // A hand is rounder than it is long, and never gone.
    const ends = { ...hand, seen: Math.max(seen, 0.55) };
    return [{ ...upper, seen }, { ...lower, seen }, ends] as const;
  };
  const leg = (h: number, k: number, a: number) =>
    limb(at, p.turn + 180 - h, k, BONES.thigh, BONES.shin, -a);
  const [armN, forearmN, handN] = arm(p.armN, p.elbowN, p.wristN, p.asideN);
  const [armF, forearmF, handF] = arm(p.armF, p.elbowF, p.wristF, p.asideF);
  const [thighN, shinN, footN] = leg(p.hipN, p.kneeN, p.ankleN);
  const [thighF, shinF, footF] = leg(p.hipF, p.kneeF, p.ankleF);
  const tool = {
    ...along(handN, BONES.hand * 0.5, handN.deg),
    deg: back + 180 - p.tool,
  };
  tool.x += p.toolX;
  tool.y += p.toolY;
  const b: Body = {
    tool,
    ball: { x: at.x + p.ballX, y: -p.ballY, deg: p.ballTurn },
    hips: { ...at, deg: p.turn },
    chest: { ...waist, deg: back },
    head: { ...along(waist, BONES.chest, back), deg: back + p.head },
    armN,
    forearmN,
    handN,
    armF,
    forearmF,
    handF,
    thighN,
    shinN,
    footN,
    thighF,
    shinF,
    footF,
    look: p.toolLook,
    handLook: p.handLook,
  };
  if (p.grip > 0) {
    // The palm goes there, so the wrist stops a little short of it.
    const on = along(tool, p.gripAt, tool.deg);
    const far = degOf(shoulder, on);
    const to = along(on, -BONES.hand * 0.45, far);
    const e = b.handF;
    bent(
      b.armF,
      b.forearmF,
      e,
      { x: lerp(e.x, to.x, p.grip), y: lerp(e.y, to.y, p.grip) },
      BONES.arm,
      BONES.forearm,
      1,
    );
    // The wrist bends so that the hand lies on it, and points nowhere beside it.
    const aside = ((((degOf(e, on) - b.forearmF.deg + 180) % 360) + 360) % 360) - 180;
    e.deg = b.forearmF.deg + clamp(aside, -WRIST, WRIST) * p.grip;
  }
  return b;
}

/** Bends two bones so that what they carry comes to `end`, or as near as they reach. */
function bent(a: Bone, m: Bone, e: Bone, end: Point, l1: number, l2: number, way: 1 | -1): void {
  const far = Math.hypot(end.x - a.x, end.y - a.y);
  const d = clamp(far, Math.abs(l1 - l2) + 1, (l1 + l2) * 0.9995);
  const k = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) / RAD;
  const straight = degOf(a, end);
  a.deg = straight + way * k;
  Object.assign(m, along(a, l1, a.deg));
  const tip = along(a, d, straight);
  m.deg = degOf(m, tip);
  // The foot itself keeps lying as it lay.
  Object.assign(e, tip);
}

/** Where a foot or the hands touch the ground: under the ball of the foot, under the palms. */
export function touch(b: Body, by: Support): Point {
  if (by === 'H') {
    const n = along(b.handN, BONES.hand * 0.6, b.handN.deg);
    const f = along(b.handF, BONES.hand * 0.6, b.handF.deg);
    return { x: (n.x + f.x) / 2, y: Math.max(n.y, f.y) + PALM };
  }
  const foot = by === 'N' ? b.footN : b.footF;
  const ball = along(foot, BONES.foot * 0.72, foot.deg);
  return { x: ball.x, y: ball.y + SOLE };
}

/** The middle of it all, which flies as a stone does: each part weighs about what it does in people. */
function middleOf(b: Body): Point {
  const parts: [Bone, number, number][] = [
    [b.hips, BONES.hips * 0.4, 0.26],
    [b.chest, BONES.chest * 0.5, 0.28],
    [b.head, BONES.neck + BONES.head * 0.6, 0.08],
    [b.armN, BONES.arm * 0.7, 0.05],
    [b.armF, BONES.arm * 0.7, 0.05],
    [b.thighN, BONES.thigh * 0.5, 0.1],
    [b.thighF, BONES.thigh * 0.5, 0.1],
    [b.shinN, BONES.shin * 0.5, 0.04],
    [b.shinF, BONES.shin * 0.5, 0.04],
  ];
  let [x, y] = [0, 0];
  for (const [bone, long, weight] of parts) {
    const p = along(bone, long, bone.deg);
    x += p.x * weight;
    y += p.y * weight;
  }
  return { x, y };
}

/** How high the hips are above the ground, less than nothing being up: on the feet, or on the hands in a handstand. */
export function standing(p: Pose3): number {
  const b = bodyOf(p);
  return -Math.max(touch(b, 'N').y, touch(b, 'F').y, touch(b, 'H').y);
}

/** One joint through all the poses that name it: smooth, and never beyond what they say. */
export function through(at: readonly number[], v: readonly number[]): (p: number) => number {
  const n = at.length;
  if (n === 1) return () => v[0] as number;
  const d = Array.from(
    { length: n - 1 },
    (_, i) =>
      ((v[i + 1] as number) - (v[i] as number)) /
      Math.max((at[i + 1] as number) - (at[i] as number), 1e-6),
  );
  const m = v.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b] = [d[i - 1] as number, d[i] as number];
    if (a * b <= 0) return 0;
    const [h0, h1] = [
      (at[i] as number) - (at[i - 1] as number),
      (at[i + 1] as number) - (at[i] as number),
    ];
    const [w1, w2] = [2 * h1 + h0, h1 + 2 * h0];
    return (w1 + w2) / (w1 / a + w2 / b);
  });
  return (p) => {
    if (p <= (at[0] as number)) return v[0] as number;
    if (p >= (at[n - 1] as number)) return v[n - 1] as number;
    let i = 0;
    while (p > (at[i + 1] as number)) i++;
    const h = (at[i + 1] as number) - (at[i] as number);
    const u = (p - (at[i] as number)) / h;
    const [u2, u3] = [u * u, u * u * u];
    return (
      (2 * u3 - 3 * u2 + 1) * (v[i] as number) +
      (u3 - 2 * u2 + u) * h * (m[i] as number) +
      (3 * u2 - 2 * u3) * (v[i + 1] as number) +
      (u3 - u2) * h * (m[i + 1] as number)
    );
  };
}

/** The same all the way round, for something that goes over and over: its last pose is its first. */
export function round(at: readonly number[], v: readonly number[]): (p: number) => number {
  const n = at.length;
  if (n < 3) return through(at, v);
  const once = (v[n - 1] as number) - (v[0] as number);
  const before = at.slice(0, -1).map((a) => a - 1);
  const after = at.slice(1).map((a) => a + 1);
  return through(
    [...before, ...at, ...after],
    [...v.slice(0, -1).map((q) => q - once), ...v, ...v.slice(1).map((q) => q + once)],
  );
}

interface Held<K extends Kind> {
  by: K['foot'];
  from: number;
  to: number;
  x: number;
  glides: number;
}
/** Where a foot or hand that is down is at `p`. */
const heldAt = (h: Pick<Held<Kind>, 'x' | 'glides' | 'from' | 'to'>, p: number): number =>
  h.x + (h.glides * (clamp(p, h.from, h.to) - h.from)) / Math.max(h.to - h.from, 1e-6);

/** How deep a body is for its width. Who turns is never seen thinner than this. */
const DEEP = 0.36;

/**
 * How wide somebody is seen who has turned round so far: 1 as they are drawn, -1 looking back where they came from, and
 * between the two as wide as something oval is from there.
 */
export function wideOf(spin: number): number {
  const a = spin * Math.PI * 2;
  const c = Math.cos(a);
  return (c < 0 ? -1 : 1) * Math.hypot(c, DEEP * Math.sin(a));
}

/** A movement worked out: where the hips are all through it, and where each foot and hand is put down. */
export interface Moving<K extends Kind = People> {
  build: Build<K>;
  /** How far it goes, in the body's units. */
  go: number;
  backwards: boolean;
  afloat: boolean;
  takes: number;
  sets: boolean;
  stops: boolean;
  poseAt(p: number): PoseOf<K>;
  hipsAt(p: number): Point;
  holds: readonly Held<K>[];
}

/** So many places are worked out along a movement. */
const PLACES = 240;
/** Weight goes from one foot to the other over this share of a movement. */
const SHIFT = 0.035;

/** `over`: it goes over and over, so that its end is its beginning. */
export function moving(m: Movement, over?: boolean): Moving;
export function moving<K extends Kind>(m: Movement<K>, over: boolean, build: Build<K>): Moving<K>;
export function moving<K extends Kind>(
  m: Movement<K>,
  over = false,
  build: Build<K> = PEOPLE as unknown as Build<K>,
): Moving<K> {
  const { bodyOf, touch, middleOf } = build;
  const joints = build.joints.map((j) => {
    const said = m.poses.filter(([, p]) => p[j] !== undefined);
    if (!said.length) return () => build.upright[j];
    const at = said.map(([a]) => a);
    const v = said.map(([, p]) => p[j] as number);
    return over && at[0] === 0 && at.at(-1) === 1 ? round(at, v) : through(at, v);
  });
  const poseAt = (p: number) => {
    const now = Object.fromEntries(
      build.joints.map((j, i) => [j, (joints[i] as (p: number) => number)(p)]),
    ) as PoseOf<K>;
    if (m.backwards) now.spin += 0.5;
    return now;
  };

  const poses = Array.from({ length: PLACES + 1 }, (_, i) => poseAt(i / PLACES));
  const bodies = poses.map((p) => bodyOf(p));
  // Somebody who looks back is seen in a mirror: what is ahead of them is behind on their way.
  const wide = poses.map((p) => wideOf(p.spin));
  const touches = (i: number, by: K['foot']) => {
    const t = touch(bodies[i] as BodyOf<K>, by);
    return { x: t.x * (wide[i] as number), y: t.y };
  };
  const middle = (i: number) => {
    const c = middleOf(bodies[i] as BodyOf<K>);
    return { x: c.x * (wide[i] as number), y: c.y };
  };
  const xs = new Float64Array(PLACES + 1);
  const ys = new Float64Array(PLACES + 1);
  const holds: Held<K>[] = [];
  const on = (i: number) =>
    m.holds.filter(([, from, to]) => i / PLACES >= from - 1e-9 && i / PLACES <= to + 1e-9);
  const heldBy = (i: number) => {
    let [x, y, all] = [0, 0, 0];
    for (const h of on(i)) {
      const p = i / PLACES;
      let held = holds.find((q) => q.by === h[0] && q.from === h[1]);
      const t = touches(i, h[0]);
      if (!held) {
        held = {
          by: h[0],
          from: h[1],
          to: h[2],
          x: (xs[Math.max(i - 1, 0)] as number) + t.x,
          glides: h[3] ?? 0,
        };
        if (i > 0 && all === 0 && on(i - 1).length === 0) held.x = (xs[i] as number) + t.x;
        holds.push(held);
      }
      const w = Math.max(
        1e-3,
        Math.min(
          1,
          (p - h[1]) / SHIFT + (h[1] === 0 ? 1 : 0),
          (h[2] - p) / SHIFT + (h[2] === 1 ? 1 : 0),
        ),
      );
      x += (heldAt(held, p) - t.x) * w;
      y += -t.y * w;
      all += w;
    }
    return { x: x / all, y: y / all };
  };
  let flight = 0;
  const { afloat, path } = m;
  if (path) {
    for (let i = 0; i <= PLACES; i++) {
      const k = (i / PLACES) * (path.length - 1);
      const [a, b] = [path[Math.floor(k)] as Point, path[Math.ceil(k)] as Point];
      xs[i] = lerp(a.x, b.x, k % 1);
      ys[i] = lerp(a.y, b.y, k % 1);
    }
    for (const [by, from, to, glides = 0] of m.holds) {
      const i = Math.round(standsAt(from, to) * PLACES);
      const h = { by, from, to, glides, x: 0 };
      holds.push({ ...h, x: (xs[i] as number) + touches(i, by).x - heldAt(h, i / PLACES) });
    }
  }
  for (let i = 0; i <= PLACES && !path; i++) {
    if (afloat !== undefined) {
      xs[i] = (afloat * i) / PLACES;
      continue;
    }
    if (on(i).length) {
      const h = heldBy(i);
      xs[i] = h.x;
      ys[i] = h.y;
      continue;
    }
    // In the air until something comes down again.
    let end = i;
    while (end <= PLACES && !on(end).length) end++;
    const before = Math.max(i - 1, 0);
    const { go, rise } = m.flies?.[flight++] ?? { go: 0, rise: 0 };
    const [m0, m1] = [middle(before), middle(Math.min(end, PLACES))];
    const lands = (end <= PLACES ? on(end)[0]?.[0] : m.holds[0]?.[0]) as K['foot'];
    const downY = -touches(Math.min(end, PLACES), lands).y;
    const a = { x: (xs[before] as number) + m0.x, y: (ys[before] as number) + m0.y };
    const b = { x: a.x + go, y: downY + m1.y };
    for (let k = i; k <= Math.min(end, PLACES); k++) {
      const u = (k - before) / (Math.min(end, PLACES) - before);
      const c = middle(k);
      xs[k] = lerp(a.x, b.x, u) - c.x;
      ys[k] = lerp(a.y, b.y, u) - 4 * rise * u * (1 - u) - c.y;
    }
    i = Math.min(end, PLACES) - 1;
    if (end > PLACES) break;
  }
  const first = xs[0] as number;
  const at = (all: Float64Array, p: number) => {
    const k = clamp(p, 0, 1) * PLACES;
    const i = Math.min(Math.floor(k), PLACES - 1);
    return lerp(all[i] as number, all[i + 1] as number, k - i);
  };
  return {
    build,
    sets: m.sets ?? false,
    stops: m.stops ?? false,
    go: Math.max(0, (xs[PLACES] as number) - first),
    backwards: m.backwards ?? false,
    afloat: afloat !== undefined,
    takes: m.takes ?? 2,
    poseAt,
    hipsAt: (p) => ({ x: at(xs, p) - first, y: at(ys, p) }),
    holds: holds.map((h) => ({ ...h, x: h.x - first })),
  };
}

/** Bends a leg or both arms so that what is on the ground stays at `to`; `much` 0..1. */
export function plant(b: Body, by: Support, to: Point, much = 1): void {
  if (much <= 0) return;
  const now = touch(b, by);
  const [dx, dy] = [(to.x - now.x) * much, (to.y - now.y) * much];
  const reach = (a: Bone, m: Bone, e: Bone, l1: number, l2: number, way: 1 | -1) =>
    bent(a, m, e, { x: e.x + dx, y: e.y + dy }, l1, l2, way);
  if (by === 'H') {
    reach(b.armN, b.forearmN, b.handN, BONES.arm, BONES.forearm, 1);
    reach(b.armF, b.forearmF, b.handF, BONES.arm, BONES.forearm, 1);
    return;
  }
  const [t, s, f] = by === 'N' ? [b.thighN, b.shinN, b.footN] : [b.thighF, b.shinF, b.footF];
  reach(t, s, f, BONES.thigh, BONES.shin, -1);
}

/** Which side an elbow or a knee is on doesn't change by itself. */
const nearest = (deg: number, to: number) => deg + Math.round((to - deg) / 360) * 360;

/** People, as whatever moves them has to know them. */
export const PEOPLE: Build<People> = {
  joints: JOINTS,
  upright: UPRIGHT,
  goesTo,
  bodyOf,
  touch,
  plant,
  middleOf,
  standing,
  against(p, deg) {
    p.bend -= deg * HOLDS_UP;
    p.head -= deg * HOLDS_UP * 0.4;
  },
  loose(b, p, x, ground, against) {
    Object.assign(b.ball, looseAt(p, x, ground));
    // What is carried turns with the back about the waist, as the arms and the stick do.
    if (against === undefined) return;
    turnAbout(b.ball, b.chest, -against * HOLDS_UP * clamp(p.ballHeld, 0, 1));
  },
};

/** A movement in its place among the others of one stretch. */
interface Part<K extends Kind> {
  m: Moving<K>;
  /** How much it is drawn out. */
  k: number;
  from: number;
  to: number;
}

/** Where the ground is, `x` further on than somebody is said to be: the line they go along bends. */
export type Ground = (x: number) => Point;
const LEVEL: Ground = (x) => ({ x, y: 0 });

/** A foot, or the hands, put down on a stretch: it stands there while the body goes over it. */
export interface Stand<K extends Kind = People> {
  by: K['foot'];
  /** Where on the stretch that is, and where it is taken up again: further on, for one that glides. */
  x: number;
  leaves: number;
  /** How far the body has gone as it comes down, and as it is taken up. */
  from: number;
  to: number;
}

/** Everything somebody does between one rest and the next. */
export interface Routine<K extends Kind = People> {
  readonly way: number;
  /** All it stands on between them, in the order it comes down. */
  readonly stands: readonly Stand<K>[];
  /**
   * The body `gone` along it, in the body's units, with x from where it is said to be. It may be `truly` further on than
   * its pose is: then its feet still stand where they stand. Somebody who is seen to `lean` so many degrees with the line
   * holds their back and their head up against it.
   */
  at(
    gone: number,
    ground?: Ground,
    truly?: number,
    lean?: number,
  ): { body: BodyOf<K>; spin: number; up: number };
}

/** The first and the last bit of a stretch, in which somebody at rest sets off and comes to rest again. */
const SETS_OFF = 150;
/** So much of a lean the back makes good. */
const HOLDS_UP = 0.6;
/** Two movements flow into each other over so much of the way. */
const FLOWS = 130;

/**
 * Where on the ground something is whose own place is `x`: on it there, or in the middle between its feet, before and
 * behind.
 */
const placeOn = (ground: Ground, x: number, astride = 0): Point => {
  if (!astride) return ground(x);
  const [a, b] = [ground(x - astride), ground(x + astride)];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};

/** How far down the ground goes at `x`, in degrees, as whoever turned so far sees it. */
const slopeOf = (ground: Ground, x: number, wide: number): number => {
  const [a, b] = [ground(x - 14), ground(x + 14)];
  return (degOf(a, b) - 90) * (wide < 0 ? -1 : 1);
};

/** Lifts every foot that is under the ground onto it. */
function overGround<K extends Kind>(
  { feet = [], touch, plant }: Build<K>,
  body: BodyOf<K>,
  ground: Ground,
  wide: number,
): void {
  for (const by of feet) {
    const t = touch(body, by);
    const g = ground(t.x * wide);
    if (t.y > g.y + 0.5) plant(body, by, { x: t.x, y: g.y });
  }
}

/** Where the loose thing is that goes with somebody whose place is `x` on the ground: on it, or carried. */
export function looseAt(pose: Pose3, x: number, ground: Ground): Point {
  const wide = wideOf(pose.spin);
  const [under, beside] = [ground(x), ground(x + pose.ballX)];
  const held = clamp(pose.ballHeld, 0, 1);
  return {
    x: lerp(beside.x / wide, under.x / wide + pose.ballX, held),
    y: lerp(beside.y, under.y, held) - pose.ballY,
  };
}

/** How much of a stretch's movement there is, 0..1: it sets off from standing, and ends standing. */
export function underWay(gone: number, way: number, sets = false, stops = false): number {
  const e = Math.min(SETS_OFF, way * 0.3);
  return Math.min(sets ? 1 : smoothstep(0, e, gone), stops ? 1 : smoothstep(0, e, way - gone));
}

/**
 * Strings movements together over `way`, each drawn out or shortened by the same share. `rest` is how it stands before and
 * after; without it they are on their way already, and still when they are gone. `fits` says where some are drawn out
 * more than others. `ends` is how it stands after, where that is something else; null, and it never comes to rest.
 */
export function routine<K extends Kind>(
  list: readonly Moving<K>[],
  way: number,
  rest: PoseOf<K> | null,
  fits?: readonly number[],
  ends?: PoseOf<K> | null,
): Routine<K>;
export function routine(
  list: readonly Moving[],
  way: number,
  rest: Pose3 | null,
  fits?: readonly number[],
  ends?: Pose3 | null,
): Routine;
export function routine<K extends Kind>(
  list: readonly Moving<K>[],
  way: number,
  rest: PoseOf<K> | null,
  fits: readonly number[] = [],
  ends: PoseOf<K> | null = rest,
): Routine<K> {
  const { build, sets } = list[0] as Moving<K>;
  const { joints, goesTo, bodyOf, plant, astride } = build;
  const { stops } = list.at(-1) as Moving<K>;
  const all = list.reduce((sum, m, i) => sum + m.go * (fits[i] ?? 1), 0) || 1;
  const k = way / all;
  const parts: Part<K>[] = [];
  let from = 0;
  for (const [i, m] of list.entries()) {
    const own = (fits[i] ?? 1) * k;
    parts.push({ m, k: own, from, to: from + m.go * own });
    from += m.go * own;
  }
  const hipsOf = (p: PoseOf<K> | null) =>
    list[0]?.afloat ? 0 : build.standing(p ?? build.upright);
  const [restHips, endHips] = [hipsOf(rest), hipsOf(ends)];
  const poseIn = ({ m, from: a, to: b }: Part<K>, gone: number) => {
    const p = clamp((gone - a) / Math.max(b - a, 1e-6), 0, 1);
    return { p, pose: m.poseAt(p), hips: m.hipsAt(p) };
  };
  return {
    way,
    get stands() {
      return standsOf(parts, astride !== undefined);
    },
    at(gone, ground = LEVEL, truly = gone, lean = 0) {
      const i = Math.max(
        0,
        parts.findIndex((q) => gone <= q.to),
      );
      const part = (gone >= way ? parts.at(-1) : parts[i]) as Part<K>;
      const { p, pose, hips } = poseIn(part, gone);
      const before = parts[parts.indexOf(part) - 1];
      const { k } = part;
      let x = hips.x * k - (gone - part.from);
      let y = hips.y;
      let own = 1;
      // What was left of the movement before dies away in this one.
      if (before) {
        const was = poseIn(before, before.to);
        const fresh = poseIn(part, part.from);
        const left =
          1 - smoothstep(0, Math.min(FLOWS, (part.to - part.from) * 0.4), gone - part.from);
        if (left > 0) {
          for (const j of joints) {
            const off = was.pose[j] - fresh.pose[j];
            pose[j] += (j === 'spin' ? off - Math.round(off) : goesTo(j, off, 0)) * left;
          }
          y += (was.hips.y - fresh.hips.y) * left;
          own = 1 - left;
        }
      }
      // It sets off from standing, and ends standing.
      const near = gone < way / 2;
      const still = near ? rest : ends;
      const stands = still ? 1 - underWay(gone, way, sets, stops) : 0;
      if (still && stands > 0) {
        for (const j of joints) {
          const to = j === 'spin' ? Math.round(pose.spin) : goesTo(j, still[j], pose[j]);
          pose[j] = lerp(pose[j], to, stands);
        }
        x *= 1 - stands;
        y = lerp(y, near ? restHips : endHips, stands);
      }
      // Not while they are upside down: there is no up to hold on to.
      const against = lean * Math.max(0, Math.cos(pose.turn * RAD));
      build.against(pose, against);
      const under = placeOn(ground, x, astride);
      // The picture mirrors them about where they are said to be.
      const wide = wideOf(pose.spin);
      const seen = Math.min(1, Math.abs(wide) * 2);
      const body = bodyOf(pose, { x: under.x / wide, y: under.y + y });
      build.loose?.(body, pose, x, ground, against);
      for (const h of part.m.holds) {
        const much =
          Math.min(
            smoothstep(-0.02, 0.05, p - h.from + (h.from === 0 ? 0.05 : 0)),
            smoothstep(-0.02, 0.05, h.to - p + (h.to === 1 ? 0.05 : 0)),
          ) *
          (1 - stands) *
          own;
        // Two feet that set off from where they stand leave from just there, too, however long the stretch is.
        const stood = astride || part.m.sets ? asItStood(part.m, h, k) : 0;
        const on = heldAt(h, p) * k + stood - (truly - part.from);
        const to = ground(on);
        plant(
          body,
          h.by,
          { x: to.x / wide, y: to.y },
          p < h.from || p > h.to ? 0 : much * seen,
          astride ? slopeOf(ground, on, wide) : 0,
        );
      }
      overGround(build, body, ground, wide);
      return {
        body,
        spin: pose.spin,
        up: Math.max(0, lerp(restHips, endHips, smoothstep(0.4 * way, way, gone)) - y),
      };
    },
  };
}

/** So near to where it was already, a foot that is down as one movement ends and the next begins was never taken up. */
const STAYED = 24;

function standsOf<K extends Kind>(parts: readonly Part<K>[], astride: boolean): Stand<K>[] {
  const out: Stand<K>[] = [];
  for (const { m, k, from, to } of parts)
    for (const h of m.holds) {
      const more = from + (astride ? asItStood(m, h, k) : 0);
      const [x, leaves] = [heldAt(h, h.from) * k + more, heldAt(h, h.to) * k + more];
      const at = (p: number) => from + (to - from) * p;
      const was = out.findLast((s) => s.by === h.by);
      if (was && at(h.from) - was.to < 1 && Math.abs(x - was.leaves) < STAYED)
        Object.assign(was, { leaves: was.leaves + leaves - x, to: at(h.to) });
      else out.push({ by: h.by, x, leaves, from: at(h.from), to: at(h.to) });
    }
  return out.sort((a, b) => a.from - b.from);
}

/** When all of a foot stands: in the middle of it, or as the movement begins or ends where it is down already or still. */
const standsAt = (from: number, to: number) => (from <= 0 ? 0 : to >= 1 ? 1 : (from + to) / 2);

/**
 * How much further on a foot is put down in a movement drawn out to `k` times as far, so that it is as far from the body
 * as ever: four feet would be pulled apart by it. One that is down as the movement begins or ends is as it was then.
 */
function asItStood<K extends Kind>(m: Moving<K>, h: Held<K>, k: number): number {
  const then = standsAt(h.from, h.to);
  return (heldAt(h, then) - m.hipsAt(then).x) * (1 - k);
}

/**
 * What to do on a stretch: one phrase after the other from `phrases`, beginning with the `first`, until it is long enough.
 * A stretch too short for a phrase takes as much of it as fits.
 */
export function phrased<K extends Kind = People>(
  phrases: readonly (readonly Moving<K>[])[],
  way: number,
  first: number,
): Moving<K>[] {
  const out: Moving<K>[] = [];
  let all = 0;
  for (let i = 0; i < 400; i++) {
    const phrase = phrases[(first + i) % phrases.length] as readonly Moving<K>[];
    for (const m of phrase) {
      if (out.length && all + m.go * 0.5 > way) return out;
      out.push(m);
      all += m.go;
    }
  }
  return out;
}

/** What one that can neither set off nor stop at once does: see `strideOut`. */
export interface Strides<K extends Kind> {
  /** How it sets off and how it stops, with what goes between while it isn't as fast yet, or any more. */
  sets: readonly Moving<K>[];
  halts: readonly Moving<K>[];
  phrases: readonly (readonly Moving<K>[])[];
  /** What comes before it stops, at a place of its own, such as a fence. */
  lands?: readonly Moving<K>[];
}

/**
 * A stretch for one that can neither set off nor stop at once. As many strides go into it as fit it best, and all are
 * drawn out or shortened by the same share: nobody sees that one is a little longer than the last time, but anybody would
 * see one twice as long.
 */
export function strideOut<K extends Kind>(
  { sets, halts, phrases, lands = [] }: Strides<K>,
  way: number,
  first: number,
  rest: PoseOf<K> | null,
  ends: PoseOf<K> | null = rest,
): Routine<K> {
  const [off, ...faster] = sets as [Moving<K>, ...Moving<K>[]];
  const slower = halts.slice(0, -1);
  const last = [...lands, halts.at(-1) as Moving<K>];
  const goes = (all: readonly Moving<K>[]) => all.reduce((sum, m) => sum + m.go, 0);
  // What has to come down at its place is as long as it is, and the strides before it fill the rest.
  const own = lands.length && way > goes(last) + off.go * 0.8 ? goes(last) : 0;
  const parts: [Moving<K>[], Moving<K>[], Moving<K>[]] = [[off], [], []];
  let all = off.go + (own ? 0 : goes(last));
  /** One more, unless they are nearer to how long they are without it. */
  const more = (to: Moving<K>[], m: Moving<K>, under = false): boolean => {
    if ((way - own) / all < (all + m.go) / (way - own)) return false;
    if (under) to.unshift(m);
    else to.push(m);
    all += m.go;
    return true;
  };
  const room =
    faster.every((m) => more(parts[0], m)) &&
    [...slower].reverse().every((m) => more(parts[2], m, true));
  for (let i = 0, on = room; on && i < 400; i++)
    for (const m of phrases[(first + i) % phrases.length] as readonly Moving<K>[]) {
      on = more(parts[1], m);
      if (!on) break;
    }
  const before = parts.flat();
  const each = own ? (way - own) / all : 1;
  return routine(
    [...before, ...last],
    way,
    rest,
    [...before.map(() => each), ...last.map(() => 1)],
    ends,
  );
}

/** Somebody who does something in place, over and over: `much` of it, 0..1, and the rest of them stands as they stand. */
export function inPlace<K extends Kind = People>(
  m: Moving<K>,
  t: number,
  stands: PoseOf<K>,
  much: number,
  ground: Ground = LEVEL,
): { body: BodyOf<K>; spin: number } {
  const { joints, goesTo, bodyOf, standing, touch, plant, astride } = m.build;
  const p = (((t / m.takes) % 1) + 1) % 1;
  const now = m.poseAt(p);
  const pose = Object.fromEntries(
    joints.map((j) => [j, lerp(goesTo(j, stands[j], now[j]), now[j], much)]),
  ) as PoseOf<K>;
  const hips = m.hipsAt(p);
  const wide = wideOf(pose.spin);
  const y = m.afloat ? 0 : lerp(standing(stands), hips.y, much);
  // Whoever stands on two feet stands level, however the ground lies.
  const under = astride ? placeOn(ground, hips.x * much, astride) : { x: hips.x * much, y: 0 };
  const body = bodyOf(pose, { x: under.x / wide, y: under.y + y });
  m.build.loose?.(body, pose, hips.x * much, ground);
  const standsThere = bodyOf(stands);
  const stood = standing(stands);
  for (const h of m.holds)
    if (p >= h.from && p <= h.to) {
      const there = touch(standsThere, h.by);
      const held = heldAt(h, p);
      // A foot or a hand that is in the same place as they stand doesn't leave it on the way from one to the other.
      const stays =
        astride || (Math.abs(there.x - held) < SAME && Math.abs(there.y + stood) < SAME);
      const x = stays ? lerp(there.x, held, much) : held;
      const to = astride ? ground(x) : { x, y: 0 };
      plant(
        body,
        h.by,
        { x: to.x / wide, y: to.y },
        (stays ? 1 : much) * Math.min(1, Math.abs(wide) * 2),
        astride ? slopeOf(ground, x, wide) : 0,
      );
    }
  overGround(m.build, body, ground, wide);
  return { body, spin: pose.spin };
}
