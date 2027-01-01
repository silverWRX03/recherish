/**
 * The start of a race: down on their marks, up at "set", and the first six steps out of the blocks. Where the hips and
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
import { sprint } from './field.ts';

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

/** What the foot that is down goes back under the body at full speed, and for how much of a stride. */
const UNDER = { far: 229, for: 0.22 };
/**
 * A stride on the way to full speed, the far foot first: as `sprint`, but each step only so long, and the body still leans
 * forward, by as much as it says at the beginning and at the end.
 */
function building(step: number, from: number, to: number): Movement {
  const full = moving(sprint, true);
  // The foot is down for longer where the step is shorter.
  const down = (UNDER.far / step) * 0.5;
  const late = (q: number) =>
    q <= UNDER.for
      ? (q * down) / UNDER.for
      : down + ((q - UNDER.for) * (0.5 - down)) / (0.5 - UNDER.for);
  const half = [0, 0.045, 0.1, 0.16, UNDER.for, 0.36];
  const keys = [...half, ...half.map((q) => q + 0.5), 1];
  const rise = 18 * ((0.5 - down) / (0.5 - UNDER.for)) ** 2;
  return {
    poses: keys.map((q) => {
      const p = q >= 0.5 ? 0.5 + late(q - 0.5) : late(q);
      const { turn, bend, head, ...limbs } = full.poseAt((q + 0.5) % 1);
      const lean = lerp(from, to, p);
      const { hipN, hipF } = limbs;
      // The legs go as they would without it.
      const legs = { hipN: hipN + lean, hipF: hipF + lean };
      return [p, { ...limbs, ...legs, turn: turn + lean, bend, head: head - lean * 0.45 }] as const;
    }),
    holds: [
      ['F', 0, down],
      ['N', 0.5, 0.5 + down],
    ],
    flies: [
      { go: step - UNDER.far, rise },
      { go: step - UNDER.far, rise },
    ],
  };
}
/** The third and the fourth step of a race: they come up, and the steps get longer. */
export const firstStrides = building(360, 14, 6);
/** The fifth and the sixth, and they are upright, as one has to be before the first hurdle. */
export const nextStrides = building(405, 6, 0);
/** Two steps more on the way to a hurdle, or past where there is none. */
export const raceStrides = building(485, 0, 0);

/**
 * Out of the blocks: both legs push, the rear foot leaves first and comes through low, the body rises only from step to
 * step. Two steps, and then on with the third as in `firstStrides`.
 */
export const outOfTheBlocks: Movement = (() => {
  const then = moving(firstStrides);
  /** Here the third step comes down. */
  const go = 755;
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
    [205, -190, 46, 7, -17],
    [first.down, -193, 43, 7, -17],
    [320, -191, 40, 7, -17],
    [first.off, -195, 37, 6, -16],
    [450, -205, 34, 6, -16],
    [second.down, -207, 31, 5, -15],
    [570, -204, 28, 5, -15],
    [second.off, -211, 25, 4, -14],
  ];
  const at = (x: number) => x / go;
  const poses: [number, Partial<Pose3>][] = lean.map(([x, , turn, bend, head]) => [
    at(x),
    { turn, bend, head },
  ]);
  const third = then.poseAt(0);
  const back = ({ turn, bend, head }: Pose3) => ({ turn, bend, head });
  const backs = moving({
    poses: [...poses, [1, back(third)]],
    holds: [['N', 0, 1]],
  });
  const turnOf = (x: number) => backs.poseAt(at(x)).turn;
  const heights = moving({
    poses: [
      ...lean.map(([x, y]) => [at(x), { toolY: y }] as const),
      [1, { toolY: then.hipsAt(0).y }],
    ],
    holds: [['N', 0, 1]],
  });
  const hipsAt = (x: number): Point => ({ x, y: heights.poseAt(at(x)).toolY });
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
          [692, -24, 58, 36],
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
          [692, 68, 44, 88],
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
      key(640, { armN: 62, elbowN: 94, armF: -50, elbowF: 80 }),
      key(go, only(third, [...legs, ...arms])),
    ].sort((a, b) => a[0] - b[0]),
    holds: [['N', 0, 1]],
  });
  const steps = 240;
  const all = Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps;
    const x = p * go;
    const hips = hipsAt(x);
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
    ],
  };
})();
