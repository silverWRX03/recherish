/**
 * The start of a race: down on their marks, up at "set", and the first two steps out of the blocks. Where the hips and
 * shoulders are is said here, and where each foot and hand is on the ground; the joints are worked out from that, so that
 * nothing slips as they come up. Where the line and both blocks are is in the drawing of the blocks, in `favorites/track`.
 */
import {
  along,
  BONES,
  type Movement,
  moving,
  type Point,
  type Pose3,
  SOLE,
  UPRIGHT,
} from '../body.ts';
import { lerp, smoothstep } from '../math.ts';
import { overHurdle } from './field.ts';

export const over: string[] = ['onYourMarks'];

const RAD = Math.PI / 180;
/**
 * The hands just behind the line, a little apart so that both are seen, the front foot two lengths of it behind them, and
 * the other one a good foot further.
 */
const HANDS = { near: 150, far: 144 };
const FRONT = 10;
const REAR = -95;
/** How the soles lie against the pads. */
const PAD = 138;
/** The palm is so far down the hand, and so far from the ground. */
const PALM = { down: BONES.hand * 0.6, up: 7 };

const angle = (c: number) => Math.acos(Math.min(1, Math.max(-1, c))) / RAD;
/** What is between the sides `a` and `b` of a triangle whose third side is `c`. */
const between = (a: number, b: number, c: number) => angle((a * a + b * b - c * c) / (2 * a * b));
/** The direction from one place to another: 0 is up, and 180 down. */
const way = (from: Point, to: Point) =>
  (Math.atan2(to.x - from.x, from.y - to.y) / RAD + 360) % 360;
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The hips and the back, from where the shoulders are: a little round, as a back is that reaches for the ground. */
function backTo(hips: Point, shoulder: Point): { turn: number; bend: number } {
  const [low, high] = [BONES.hips, BONES.chest - 12];
  const d = Math.min(far(hips, shoulder), (low + high) * 0.9995);
  const [a, b] = [between(low, d, high), between(high, d, low)];
  return { turn: way(hips, shoulder) - a, bend: a + b };
}

/** A leg from the hips to a foot whose ball is on the ground at `x`, or `up` above it, and that lies `deg`. */
function legTo(hips: Point, turn: number, x: number, deg: number, up = 0) {
  const ankle = along({ x, y: -SOLE - up }, -BONES.foot * 0.72, deg);
  const d = Math.min(far(hips, ankle), (BONES.thigh + BONES.shin) * 0.9995);
  const thigh = way(hips, ankle) - between(BONES.thigh, d, BONES.shin);
  const shin = way(along(hips, BONES.thigh, thigh), ankle);
  return { hip: turn + 180 - thigh, knee: shin - thigh, ankle: shin - deg };
}
type Leg = ReturnType<typeof legTo>;
const near = (q: Leg): Partial<Pose3> => ({ hipN: q.hip, kneeN: q.knee, ankleN: q.ankle });
const other = (q: Leg): Partial<Pose3> => ({ hipF: q.hip, kneeF: q.knee, ankleF: q.ankle });

/** Down on both hands and in the blocks. */
function crouched(hips: Point, shoulder: Point, head: number, rear = PAD): Partial<Pose3> {
  const { turn, bend } = backTo(hips, shoulder);
  const [upper, lower] = [BONES.arm, BONES.forearm + PALM.down];
  const arm = (x: number) => {
    const palm = { x, y: -PALM.up };
    const d = Math.min(far(shoulder, palm), (upper + lower) * 0.9995);
    const forward = 180 - way(shoulder, palm) - between(upper, d, lower);
    return { arm: forward + turn + bend, elbow: 180 - between(upper, lower, d) };
  };
  const [n, f] = [arm(HANDS.near), arm(HANDS.far)];
  return {
    ...{ turn, bend, head },
    ...near(legTo(hips, turn, FRONT, PAD)),
    ...other(legTo(hips, turn, REAR, rear)),
    ...{ armN: n.arm, elbowN: n.elbow, armF: f.arm, elbowF: f.elbow },
  };
}

/** At "set": the hips a little higher than the shoulders, and those over the hands, or just ahead of them. */
const SET = { hips: { x: 0, y: -190 }, shoulder: { x: 160, y: -178.4 }, head: 2 };

export const stances = {
  /** In the blocks at "set": the hips up, the arms straight, the weight on the hands. */
  inTheBlocks: crouched(SET.hips, SET.shoulder, SET.head),
};

/** On their marks: one knee on the ground, and a look down the lane. */
export const onYourMarks: Movement = (() => {
  const steps = 40;
  // The knee of the rear leg, and how far the thigh leans on from over it. That foot is up on its toes.
  const knee = { x: -3, y: -12 };
  const TOES = 163;
  const sit = Math.asin(-knee.x / BONES.thigh) / RAD;
  const looks = moving(
    {
      poses: [
        [0, { head: 12 }],
        [0.22, { head: -12 }],
        [0.42, { head: -18 }],
        [0.6, { head: 16 }],
        [0.8, { head: 10 }],
        [1, { head: 12 }],
      ],
      holds: [['N', 0, 1]],
    },
    true,
  );
  const all = Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps;
    const a = 2 * Math.PI * p;
    const hips = along(knee, BONES.thigh, sit + 1.1 * Math.sin(a) + 0.4 * Math.sin(2 * a));
    const shoulder = { x: 150 + 2.5 * Math.sin(a), y: -178.4 };
    return { p, hips, pose: crouched(hips, shoulder, looks.poseAt(p).head, TOES) };
  });
  return {
    takes: 5,
    poses: all.map(({ p, pose }) => [p, pose] as const),
    path: all.map(({ hips }) => hips),
    holds: [
      ['H', 0, 1],
      ['N', 0, 1],
      ['F', 0, 1],
    ],
  };
})();

/** What a leg does in the air: how far forward the thigh points, and how far knee and ankle are bent. */
const swung = (turn: number, forward: number, knee: number, ankle: number): Leg => ({
  hip: turn + forward,
  knee,
  ankle,
});

/**
 * Out of the blocks: both legs push, the rear foot leaves first and comes through low, the body rises only from step to
 * step. Two steps, and then over the hurdle as over any other.
 */
export const outOfTheBlocks: Movement = (() => {
  const then = moving(overHurdle);
  const { go } = then;
  /** From here on it is as over every hurdle. */
  const JOINS = 0.42;
  /** Each foot on the ground: where, and where the hips are as it comes down and as it leaves. */
  const first = { x: 250, down: 250, off: 392 };
  const second = { x: 520, down: 508, off: 630 };
  const [hands, rear, front] = [10, 42, 160];
  /** Where the hips are, and how the body leans, at places on the way. */
  const lean: readonly (readonly [
    x: number,
    y: number,
    turn: number,
    bend: number,
    head: number,
  ])[] = [
    [0, SET.hips.y, stances.inTheBlocks.turn ?? 0, stances.inTheBlocks.bend ?? 0, SET.head],
    [42, -188, 61, 22, -4],
    [100, -184, 53, 13, -12],
    [front, -182, 48, 8, -15],
    [205, -190, 45, 7, -16],
    [first.down, -193, 42, 8, -16],
    [320, -191, 38, 8, -15],
    [first.off, -195, 34, 7, -14],
    [450, -205, 30, 6, -13],
    [second.down, -207, 26, 7, -13],
    [570, -204, 22, 6, -13],
    [second.off, -213, 18, 6, -14],
  ];
  const at = (x: number) => x / go;
  const poses: [number, Partial<Pose3>][] = lean.map(([x, , turn, bend, head]) => [
    at(x),
    { turn, bend, head },
  ]);
  const as = (p: number) => then.poseAt(p);
  const back = ({ turn, bend, head }: Pose3) => ({ turn, bend, head });
  const backs = moving({
    poses: [...poses, ...[JOINS, JOINS + 0.03].map((p) => [p, back(as(p))] as const)],
    holds: [['N', 0, 1]],
  });
  const turnOf = (x: number) => backs.poseAt(at(x)).turn;
  const joined = { hips: then.hipsAt(JOINS), next: then.hipsAt(JOINS + 0.02), at: JOINS * go };
  const heights = moving({
    poses: [
      ...lean.map(([x, y]) => [at(x), { toolY: y }] as const),
      [JOINS, { toolY: joined.hips.y }],
      [JOINS + 0.02, { toolY: joined.next.y }],
    ],
    holds: [['N', 0, 1]],
  });
  const hipsAt = (x: number): Point => ({
    x,
    y: x >= joined.at ? then.hipsAt(at(x)).y : heights.poseAt(at(x)).toolY,
  });
  /** How each foot lies while it is down: on its sole as it comes, on its toes as it leaves. */
  const rolls = (x: number, from: number, to: number, a: number, b: number) =>
    lerp(a, b, smoothstep(from, to, x));
  const nearFoot = (x: number): Leg | null => {
    if (x <= front) return legTo(hipsAt(x), turnOf(x), FRONT, rolls(x, 30, front, PAD, 163));
    const { down, off } = second;
    return x >= down && x <= off
      ? legTo(hipsAt(x), turnOf(x), second.x, rolls(x, down + 30, off, 112, 168))
      : null;
  };
  const farFoot = (x: number): Leg | null => {
    if (x <= rear) return legTo(hipsAt(x), turnOf(x), REAR, rolls(x, 5, rear, PAD, 158));
    const { down, off } = first;
    return x >= down && x <= off
      ? legTo(hipsAt(x), turnOf(x), first.x, rolls(x, down + 30, off, 118, 168))
      : null;
  };
  const key = (x: number, more: Partial<Pose3>): [number, Partial<Pose3>] => [at(x), more];
  const swings = (
    put: (q: Leg) => Partial<Pose3>,
    foot: (x: number) => Leg | null,
    all: readonly (readonly [x: number, forward: number, knee: number, ankle: number])[],
    ...down: readonly number[]
  ) => [
    ...down.map((x) => key(x, put(foot(x) as Leg))),
    ...all.map(([x, forward, knee, ankle]) => key(x, put(swung(turnOf(x), forward, knee, ankle)))),
  ];
  const legs = ['hipN', 'kneeN', 'ankleN', 'hipF', 'kneeF', 'ankleF'] as const;
  const arms = ['armN', 'elbowN', 'armF', 'elbowF'] as const;
  const only = (p: Pose3, names: readonly (keyof Pose3)[]): Partial<Pose3> =>
    Object.fromEntries(names.map((j) => [j, p[j]]));
  const told = moving({
    poses: [
      ...swings(
        near,
        nearFoot,
        [
          [205, -38, 34, 46],
          [250, -26, 84, 52],
          [300, 4, 112, 66],
          [345, 42, 112, 78],
          [392, 74, 96, 84],
          [450, 70, 66, 86],
        ],
        ...[front, second.down, second.off],
      ),
      ...swings(
        other,
        farFoot,
        [
          [75, -14, 78, 70],
          [110, 28, 104, 82],
          [160, 74, 104, 90],
          [205, 72, 84, 90],
          [450, -32, 46, 46],
          [508, -16, 104, 56],
          [550, 16, 122, 70],
          [590, 58, 112, 80],
          [630, 82, 78, 86],
        ],
        ...[rear, first.down, first.off],
      ),
      key(0, only({ ...UPRIGHT, ...stances.inTheBlocks }, arms)),
      // The arm beside the leg that comes through goes back, the other one forward, both with bent elbows.
      key(40, { armN: 84, elbowN: 42, armF: 44, elbowF: 40 }),
      key(95, { armN: 104, elbowN: 78, armF: -12, elbowF: 66 }),
      key(160, { armN: 112, elbowN: 82, armF: -52, elbowF: 64 }),
      key(250, { armN: 62, elbowN: 92, armF: -14, elbowF: 88 }),
      key(325, { armN: 0, elbowN: 88, armF: 58, elbowF: 100 }),
      key(392, { armN: -48, elbowN: 72, armF: 96, elbowF: 94 }),
      key(508, { armN: -6, elbowN: 90, armF: 44, elbowF: 98 }),
      key(570, { armN: 36, elbowN: 84, armF: -2, elbowF: 88 }),
      key(630, only(as(0.33), arms)),
      // And from there as over every hurdle.
      ...[JOINS, JOINS + 0.03, JOINS + 0.06].map(
        (p) => [p, only(as(p), [...legs, ...arms])] as [number, Partial<Pose3>],
      ),
    ].sort((a, b) => a[0] - b[0]),
    holds: [['N', 0, 1]],
  });
  const steps = 240;
  const all = Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps;
    const x = p * go;
    const hips = hipsAt(x);
    if (p >= JOINS) return { p, hips, pose: as(p) };
    const [n, f] = [nearFoot(x), farFoot(x)];
    const pose = {
      ...only(told.poseAt(p), [...legs, ...arms]),
      ...back(backs.poseAt(p)),
      ...(n ? near(n) : {}),
      ...(f ? other(f) : {}),
    };
    return { p, hips, pose };
  });
  return {
    sets: true,
    poses: all.map(({ p, pose }) => [p, pose] as const),
    path: all.map(({ hips }) => hips),
    holds: [
      ['H', 0, at(hands)],
      ['N', 0, at(front)],
      ['F', 0, at(rear)],
      ['F', at(first.down), at(first.off)],
      ['N', at(second.down), at(second.off)],
      ...overHurdle.holds.filter(([, from]) => from > JOINS),
    ],
  };
})();
