/**
 * What skaters, wrestlers, swimmers and a color guard do. On the ice and on the mat it is easier to say where a skate or a
 * hand is than how bent a knee is, so that is what is said here, and `posed` works out the joints.
 */
import { BONES, type Movement, type Pose3 } from '../body.ts';

const RAD = Math.PI / 180;
/** From a foot's bone to the ground, and from its ankle to the ball of it. */
const [SOLE, BALL] = [11, BONES.foot * 0.72];
/** From the wrist to what is held. */
const PALM = BONES.hand * 0.5;
/** So far a hand gets from its shoulder. */
const REACH = BONES.arm + BONES.forearm + PALM - 4;

/** A foot: how far before the hips its ankle is, how high it is off the ground, and how far down its toes point. */
type Foot = readonly [x: number, up: number, toe: number];
/** Something in the air: how far before the hips, and how high above the ground. */
type Place = readonly [x: number, y: number];

interface Told {
  /** How high the hips are above the ground. */
  low: number;
  turn: number;
  bend: number;
  /** Where the face looks: 0 straight ahead, more is down. */
  looks: number;
  N: Foot;
  F: Foot;
  handN?: Place;
  handF?: Place;
  /** Which way what is held points: 0 down, 90 ahead, less than 0 behind. */
  tool?: number;
  /** How far down it the hand has slid from its end. */
  slid?: number;
  /** Something loose, by its middle. */
  puck?: Place;
  /** It goes with the stick, or lies on the ice by itself. */
  held?: boolean;
}

/** Two bones that reach from (0, 0) to `x` ahead and `y` down: how far the first one is ahead of straight down, and how bent. */
function reach(x: number, y: number, l1: number, l2: number, knee: boolean): [number, number] {
  const d = Math.min(Math.max(Math.hypot(x, y), Math.abs(l1 - l2) + 1), (l1 + l2) * 0.9995);
  const angle = (a: number, b: number, c: number) =>
    Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - c * c) / (2 * a * b)))) / RAD;
  const ahead = Math.atan2(x, y) / RAD;
  const off = angle(l1, d, l2);
  return [ahead + (knee ? off : -off), 180 - angle(l1, l2, d)];
}

/** A leg that reaches its foot from hips so high: how far ahead the thigh is, and how far knee and ankle are bent. */
function legTo(low: number, [x, up, toe]: Foot): readonly [number, number, number] {
  const ankle = up + SOLE + Math.max(0, Math.sin(toe * RAD)) * BALL;
  const [thigh, knee] = reach(x, low - ankle, BONES.thigh, BONES.shin, true);
  return [thigh, knee, 90 + knee - thigh - toe];
}

/** Where the shoulders are, the hips being `low` above the ground. */
const shoulderOf = ({ low, turn, bend }: Told): Place => [
  Math.sin(turn * RAD) * BONES.hips + Math.sin((turn + bend) * RAD) * (BONES.chest - 12),
  low + Math.cos(turn * RAD) * BONES.hips + Math.cos((turn + bend) * RAD) * (BONES.chest - 12),
];

/** The joints of somebody whose feet and hands are there. */
function posed(told: Told, more: Partial<Pose3> = {}): Partial<Pose3> {
  const { low, turn, bend, looks, handN, handF, tool, slid = 0, puck, held } = told;
  const back = turn + bend;
  const shoulder = shoulderOf(told);
  const arm = ([x, y]: Place) => {
    const [upper, elbow] = reach(
      x - shoulder[0],
      shoulder[1] - y,
      BONES.arm,
      BONES.forearm + PALM,
      false,
    );
    return [back + upper + (upper < -150 ? 360 : 0), elbow] as const;
  };
  const [n, f] = [legTo(low, told.N), legTo(low, told.F)];
  const [an, af] = [handN && arm(handN), handF && arm(handF)];
  return {
    turn,
    bend,
    head: looks - back,
    hipN: turn + n[0],
    kneeN: n[1],
    ankleN: n[2],
    hipF: turn + f[0],
    kneeF: f[1],
    ankleF: f[2],
    ...(an ? { armN: an[0], elbowN: an[1] } : {}),
    ...(af ? { armF: af[0], elbowF: af[1] } : {}),
    ...(tool === undefined
      ? {}
      : {
          tool: back + tool,
          toolX: -Math.sin(tool * RAD) * slid,
          toolY: -Math.cos(tool * RAD) * slid,
        }),
    ...(puck ? { ballX: puck[0], ballY: puck[1], ballHeld: held ? 1 : 0 } : {}),
    ...more,
  };
}

type Key = readonly [share: number, told: Told];
type Keys = readonly Key[];
/**
 * One moment of a movement: when it is, how the body is (how high the hips are, `turn`, `bend`, and where the face
 * looks), the near foot, the far foot, and what the hands do.
 */
const at = (
  share: number,
  [low, turn, bend, looks]: readonly [number, number, number, number],
  N: Foot,
  F: Foot,
  hands: Partial<Told> = {},
): Key => [share, { low, turn, bend, looks, N, F, ...hands }];
type Poses = Movement['poses'];
/** An arm goes on from where it was, the short way round. */
const near = (deg: number, was: number) => deg - Math.round((deg - was) / 360) * 360;
const keyed = (keys: Keys, as: (told: Told) => Partial<Pose3> = posed): Poses => {
  let was: Partial<Pose3> = {};
  return keys.map(([share, told]) => {
    const now = as(told);
    for (const j of ['armN', 'armF'] as const)
      if (now[j] !== undefined && was[j] !== undefined) now[j] = near(now[j], was[j]);
    was = { ...was, ...now };
    return [share, now];
  });
};
/** Half of a movement, and the same again with the other leg. */
const bothWays = (half: Keys, as: (told: Told) => Partial<Pose3>): Poses =>
  keyed(
    [
      ...half,
      ...half.map(([share, t]): Key => [share + 0.5, { ...t, N: t.F, F: t.N }]),
      [1, (half[0] as Key)[1]],
    ],
    as,
  );

export const over = [
  'skate',
  'skateCross',
  'matShuffle',
  'frontCrawl',
  'butterfly',
  'dolphin',
  'breaststroke',
  'backstroke',
  'tread',
  'flagRun',
  'dropSpin',
  'peggySpin',
];

/** On blades, in boots that hardly let an ankle bend: `heeled` sees to it. */
export const skated = [
  'skate',
  'skateCross',
  'skateGlide',
  'wristShot',
  'slapShot',
  'stickHandle',
  'skater',
  'scored',
];

// On the ice. The near hand has the end of the stick, the far one is a third of the way down.

/** From the hand down to the ice along the stick, and from there on to the puck before its blade. */
const [STICK, BLADE] = [300, 82];
/** Hands there, the blade on the ice, and the puck at it. */
const stick = (x: number, y: number) => {
  const tool = Math.acos(Math.min(1, y / STICK)) / RAD;
  const puck = [x + Math.sin(tool * RAD) * STICK + BLADE, 8] as const;
  return { handN: [x, y], tool, puck, held: true } as const;
};
/** The stick on its way, and the puck lying or flying by itself. The hand slides down it so that it clears the ice. */
const free = (puck: Place) => ({ puck, held: false });
const swing = (handN: Place, tool: number, puck: Place, slid = 0) => ({
  handN,
  tool,
  slid,
  ...free(puck),
});
/** The same with the puck at the blade. */
const drag = (handN: Place, tool: number, puck: Place, slid: number) => ({
  ...swing(handN, tool, puck, slid),
  held: true,
});
/** A shin leans so far over a skate that carries it, where 90 is upright, and less far over one in the air. */
const BOOT = { on: 120, off: 108 };
/** Any further, and the heel comes up: it is a stiff boot. */
function heeled(low: number, [x, up, toe]: Foot): Foot {
  let t = toe;
  while (t < 80 && legTo(low, [x, up, t])[2] > (up > 0 ? BOOT.off : BOOT.on)) t += 1;
  return [x, up, t];
}
/** The lower hand is a third of the way down the stick, and slides up as far as it must when the blade is far away. */
function lower(told: Told): number {
  const { handN: [x, y] = [0, 0], tool = 0, slid = 0 } = told;
  const from = shoulderOf(told);
  let down = tool > 58 ? 94 : 110;
  const off = () =>
    Math.hypot(
      x + Math.sin(tool * RAD) * down - from[0],
      y - Math.cos(tool * RAD) * down - from[1],
    );
  while (down > 50 && off() > REACH) down -= 2;
  return down + slid;
}
const skating = (told: Told) =>
  posed(
    { ...told, N: heeled(told.low, told.N), F: heeled(told.low, told.F) },
    { grip: 1, gripAt: lower(told) },
  );

/**
 * One push with the near leg: it goes out behind till it is straight, and comes back low over the ice, right under the
 * hips. A skate glides under the body and a little before it, where a shin may lean and the blade still lies flat.
 */
const PUSH: Keys = [
  at(0, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
  at(0.08, [170, 34, 13, 9], [-162, 0, 50], [36, 0, 0], stick(150, 234)),
  at(0.13, [168, 34, 13, 9], [-178, 8, 58], [36, 0, 0], stick(152, 231)),
  at(0.2, [163, 34, 15, 9], [-140, 14, 50], [35, 0, 0], stick(153, 227)),
  at(0.28, [161, 33, 15, 10], [-78, 13, 0], [34, 0, 0], stick(150, 229)),
  at(0.35, [161, 32, 16, 11], [-16, 11, 0], [30, 0, 0], stick(147, 232)),
  at(0.43, [163, 32, 15, 11], [28, 6, 0], [10, 0, 0], stick(144, 237)),
];

/** Long strides: one skate glides under the body while the other pushes out behind, and they change over. */
export const skate: Movement = {
  poses: bothWays(PUSH, skating),
  holds: [
    ['N', 0, 0.08, 32],
    ['F', 0, 0.43, 695],
    ['F', 0.43, 0.58, 79],
    ['N', 0.5, 0.93, 695],
    ['N', 0.93, 1, 47],
  ],
};

/** Round a corner: the near skate is lifted over the far one and set down before it, and the far one pushes under. */
export const skateCross: Movement = {
  poses: keyed(
    [
      at(0, [158, 34, 14, 6], [74, 0, 0], [-46, 0, 0], stick(154, 230)),
      at(0.1, [157, 36, 13, 6], [68, 0, 0], [-142, 0, 42], stick(162, 224)),
      at(0.18, [159, 37, 13, 5], [60, 0, 0], [-168, 9, 56], stick(164, 222)),
      at(0.3, [156, 36, 14, 5], [46, 0, 0], [-92, 14, 0], stick(162, 224)),
      at(0.42, [156, 34, 15, 6], [20, 0, 0], [-2, 10, 0], stick(156, 228)),
      at(0.5, [159, 33, 15, 7], [-46, 0, 0], [36, 0, 0], stick(152, 232)),
      at(0.6, [162, 33, 14, 7], [-148, 0, 44], [38, 0, 0], stick(149, 235)),
      at(0.68, [162, 32, 14, 7], [-150, 20, 54], [37, 0, 0], stick(148, 237)),
      at(0.79, [160, 32, 15, 7], [-44, 44, 20], [33, 0, 0], stick(148, 236)),
      at(0.9, [158, 33, 15, 6], [56, 34, 0], [16, 0, 0], stick(150, 233)),
      at(1, [158, 34, 14, 6], [74, 0, 0], [-46, 0, 0], stick(154, 230)),
    ],
    skating,
  ),
  holds: [
    ['N', 0, 0.42, 505],
    ['N', 0.42, 0.6, 72],
    ['F', 0.5, 0.9, 512],
    ['F', 0.9, 1, 71],
    ['F', 0, 0.1, 37],
  ],
};

/** A breath between strides: both skates on the ice side by side, and the puck to and fro. */
export const skateGlide: Movement = {
  poses: keyed(
    [
      at(0, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
      at(0.09, [167, 32, 14, 10], [-136, 4, 46], [37, 0, 0], stick(132, 246)),
      at(0.18, [166, 32, 15, 11], [-104, 12, 20], [38, 0, 0], stick(140, 241)),
      at(0.28, [166, 32, 16, 13], [-34, 11, 0], [40, 0, 0], stick(168, 216)),
      at(0.38, [168, 31, 17, 14], [16, 3, 0], [44, 0, 0], stick(134, 242)),
      at(0.44, [168, 31, 17, 14], [26, 0, 0], [46, 0, 0], stick(122, 248)),
      at(0.57, [167, 33, 16, 13], [28, 0, 0], [48, 0, 0], stick(170, 212)),
      at(0.7, [168, 31, 16, 10], [27, 0, 0], [46, 0, 0], stick(124, 248)),
      at(0.88, [168, 32, 15, 8], [12, 0, 0], [39, 0, 0], stick(158, 226)),
      at(1, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
    ],
    skating,
  ),
  holds: [
    ['F', 0, 1, 1302],
    ['N', 0, 0.08, 36],
    ['N', 0.44, 0.88, 559],
    ['N', 0.88, 1, 84],
  ],
};

/** The puck is drawn back beside the skate behind, swept over the ice and let go, and he skates after it. */
export const wristShot: Movement = {
  poses: keyed(
    [
      at(0, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
      at(0.05, [167, 32, 15, 11], [-14, 12, 0], [33, 0, 0], drag([134, 246], 27, [306, 8], 15)),
      at(0.1, [166, 30, 16, 12], [42, 7, 0], [31, 0, 0], drag([124, 252], 24, [258, 8], 30)),
      at(0.2, [164, 26, 17, 12], [80, 0, 0], [28, 0, 0], drag([86, 240], 20, [222, 8], 60)),
      at(0.28, [159, 27, 18, 8], [82, 0, 0], [26, 0, 0], drag([84, 240], 20, [216, 8], 60)),
      at(0.37, [160, 35, 14, 4], [64, 0, 0], [-50, 0, 0], drag([148, 246], 30, [330, 10], 28)),
      at(0.43, [164, 41, 9, 0], [48, 0, 0], [-146, 0, 46], swing([170, 222], 64, [530, 40])),
      at(0.5, [172, 42, 5, -4], [38, 0, 0], [-172, 14, 58], swing([176, 232], 96, [730, 76])),
      at(0.58, [172, 39, 7, -3], [37, 0, 0], [-130, 22, 50], swing([172, 234], 92, [850, 42])),
      at(0.67, [167, 35, 12, 4], [36, 0, 0], [-34, 14, 0], swing([156, 236], 62, [830, 8])),
      at(0.77, [165, 33, 14, 6], [34, 0, 0], [36, 0, 0], { ...stick(148, 234), ...free([730, 8]) }),
      at(0.88, [168, 34, 13, 7], [22, 0, 0], [36, 0, 0], { ...stick(154, 230), ...free([556, 8]) }),
      at(0.94, [168, 34, 13, 8], [-10, 0, 0], [36, 0, 0], { ...stick(152, 232), puck: [446, 8] }),
      at(1, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
    ],
    skating,
  ),
  holds: [
    ['N', 0.16, 0.9, 1660],
    ['N', 0.9, 1, 158],
    ['F', 0, 0.28, 641],
    ['F', 0.28, 0.42, 167],
    ['F', 0.77, 1, 533],
  ],
};

/** A slap shot: the stick goes up behind, comes down through the ice with the weight on it, and high after the puck. */
export const slapShot: Movement = {
  poses: keyed(
    [
      at(0, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
      at(0.035, [168, 30, 14, 11], [-24, 12, 0], [34, 0, 0], swing([140, 250], 32, [356, 8], 16)),
      at(0.07, [170, 27, 13, 13], [18, 9, 0], [33, 0, 0], swing([132, 262], 24, [330, 8], 35)),
      at(0.12, [175, 20, 11, 14], [62, 0, 0], [32, 0, 0], swing([110, 282], -4, [308, 8], 65)),
      at(0.17, [177, 16, 10, 14], [78, 0, 0], [31, 0, 0], swing([72, 272], -44, [288, 8], 65)),
      at(0.25, [176, 13, 9, 14], [86, 5, 0], [30, 0, 0], swing([36, 250], -108, [256, 8], 30)),
      at(0.31, [174, 15, 11, 15], [84, 0, 0], [30, 0, 0], swing([40, 248], -114, [236, 8], 30)),
      at(0.36, [169, 20, 14, 16], [80, 0, 0], [28, 0, 0], swing([48, 264], -62, [222, 8], 60)),
      at(0.4, [166, 27, 16, 16], [74, 0, 0], [6, 0, 0], swing([148, 280], -14, [222, 8], 66)),
      at(0.435, [160, 36, 18, 14], [66, 0, 0], [-60, 0, 0], swing([156, 228], 28, [306, 10], 45)),
      at(0.48, [161, 43, 10, 6], [52, 0, 0], [-144, 0, 48], swing([178, 208], 74, [620, 56])),
      at(0.55, [172, 40, 2, -5], [40, 0, 0], [-172, 18, 60], swing([174, 232], 116, [950, 90])),
      at(0.62, [175, 36, 2, -5], [38, 0, 0], [-130, 26, 50], swing([166, 238], 118, [1040, 44])),
      at(0.7, [168, 34, 10, 2], [37, 0, 0], [-34, 15, 0], swing([152, 238], 76, [990, 8])),
      at(0.79, [165, 33, 14, 6], [35, 0, 0], [36, 0, 0], { ...stick(148, 234), ...free([840, 8]) }),
      at(0.89, [168, 34, 13, 7], [22, 0, 0], [36, 0, 0], { ...stick(154, 230), ...free([622, 8]) }),
      at(0.94, [168, 34, 13, 8], [-10, 0, 0], [36, 0, 0], { ...stick(152, 232), puck: [494, 8] }),
      at(1, [167, 33, 14, 10], [-60, 0, 0], [35, 0, 0], stick(146, 238)),
    ],
    skating,
  ),
  holds: [
    ['N', 0.12, 0.9, 1962],
    ['N', 0.9, 1, 179],
    ['F', 0, 0.36, 919],
    ['F', 0.36, 0.48, 137],
    ['F', 0.79, 1, 539],
  ],
};

const READY: Told = {
  low: 184,
  turn: 30,
  bend: 14,
  looks: 6,
  N: [52, 0, 0],
  F: [24, 0, 0],
  ...stick(140, 240),
};
/** Waiting on his skates: the weight goes from one to the other, and the puck to and fro before him. */
export const stickHandle: Movement = {
  poses: keyed(
    [
      [0, READY],
      [0.14, { ...READY, low: 180, turn: 31, looks: 12, ...stick(118, 252) }],
      [0.28, { ...READY, low: 177, turn: 32, looks: 14, ...stick(160, 220) }],
      [0.42, { ...READY, low: 178, turn: 31, looks: 13, ...stick(116, 252) }],
      [0.56, { ...READY, low: 177, turn: 32, looks: 10, ...stick(158, 222) }],
      [0.7, { ...READY, low: 181, turn: 30, looks: 3, ...stick(134, 243) }],
      [0.86, { ...READY, low: 184, turn: 29, looks: 0, ...stick(138, 241) }],
      [1, READY],
    ],
    skating,
  ),
  holds: [
    ['N', 0, 1],
    ['F', 0, 1],
  ],
  takes: 3.6,
};

// On the mat. The far leg leads, the hands are always ready, and a knee touches down only on its way.

const hands = (handN: Place, handF: Place) => ({ handN, handF });
/** A wrestler's stance: one foot ahead, back flat, head up, the elbows in and the hands open. */
const STANCE: Told = {
  low: 174,
  turn: 38,
  bend: 14,
  looks: 2,
  N: [-96, 0, 16],
  F: [64, 0, 0],
  ...hands([204, 196], [226, 222]),
};

/** Step and drag: the foot ahead goes first and the one behind comes after, so that the feet never cross. */
export const matShuffle: Movement = {
  poses: keyed([
    at(0, [164, 38, 14, 2], [-150, 16, 36], [144, 0, 0], hands([204, 206], [222, 214])),
    at(0.13, [157, 39, 15, 2], [-134, 30, 38], [94, 0, 0], hands([208, 188], [224, 230])),
    at(0.28, [161, 39, 14, 2], [-90, 26, 22], [38, 0, 0], hands([210, 180], [226, 234])),
    at(0.44, [167, 38, 14, 2], [-58, 4, 8], [-20, 0, 4], hands([206, 194], [220, 222])),
    at(0.52, [168, 38, 14, 2], [-68, 0, 8], [-38, 8, 14], hands([202, 204], [214, 210])),
    at(0.66, [168, 37, 14, 2], [-118, 0, 18], [20, 32, 8], hands([198, 220], [210, 196])),
    at(0.8, [169, 38, 13, 2], [-176, 0, 36], [96, 32, 2], hands([200, 222], [214, 194])),
    at(0.9, [174, 38, 13, 2], [-172, 14, 42], [134, 18, 0], hands([202, 216], [218, 202])),
    at(1, [164, 38, 14, 2], [-150, 16, 36], [144, 0, 0], hands([204, 206], [222, 214])),
  ]),
  holds: [
    ['F', 0, 0.5],
    ['N', 0.46, 0.81],
  ],
  flies: [{ go: 104, rise: 8 }],
};

/** A shot at both legs: down a level, a long step in with that knee to the mat, and up and through with short steps. */
export const doubleLeg: Movement = {
  poses: keyed([
    at(0, [170, 38, 14, 2], [-112, 0, 18], [60, 0, 0], hands([204, 196], [224, 216])),
    at(0.07, [138, 42, 14, 0], [-122, 0, 24], [48, 0, 0], hands([206, 150], [228, 172])),
    at(0.13, [124, 41, 10, -2], [-184, 0, 42], [112, 16, 0], hands([238, 172], [256, 156])),
    at(0.17, [120, 38, 8, -4], [-196, 12, 50], [142, 0, 0], hands([250, 170], [262, 148])),
    at(0.27, [114, 34, 6, -5], [-126, 40, 62], [54, 0, 4], hands([246, 142], [252, 122])),
    at(0.36, [110, 33, 8, -5], [6, 34, 24], [-22, 0, 34], hands([222, 122], [228, 112])),
    at(0.44, [114, 36, 10, -5], [116, 0, 0], [-94, 0, 54], hands([200, 126], [206, 118])),
    at(0.52, [132, 42, 12, -4], [46, 0, 0], [-88, 26, 62], hands([196, 146], [204, 138])),
    at(0.58, [146, 43, 12, -4], [-14, 0, 6], [8, 34, 24], hands([194, 162], [204, 156])),
    at(0.64, [154, 42, 12, -4], [-84, 0, 26], [96, 0, 0], hands([192, 176], [202, 172])),
    at(0.72, [160, 38, 12, -4], [-54, 42, 44], [12, 0, 4], hands([188, 202], [198, 198])),
    at(0.8, [166, 31, 10, -6], [94, 0, 0], [-90, 0, 28], hands([178, 244], [186, 240])),
    at(0.9, [174, 28, 10, -4], [2, 0, 2], [-20, 34, 24], hands([184, 262], [194, 262])),
    at(1, [172, 37, 14, 2], [-106, 0, 18], [66, 2, 0], hands([204, 200], [224, 222])),
  ]),
  holds: [
    ['N', 0, 0.14],
    ['F', 0.165, 0.46],
    ['N', 0.44, 0.655],
    ['F', 0.64, 0.815],
    ['N', 0.8, 1],
  ],
  flies: [{ go: 18, rise: 0 }],
};

/**
 * Under an arm and out behind: the near hand lifts the arm, and the knees take the body down, not the waist. The back
 * stays straight and the eyes ahead, and up again on the other side.
 */
export const duckUnder: Movement = {
  poses: keyed([
    at(0, [170, 38, 14, 2], [-112, 0, 18], [60, 0, 0], hands([204, 196], [224, 216])),
    at(0.1, [142, 34, 13, 2], [-140, 0, 28], [70, 18, 0], hands([190, 270], [224, 200])),
    at(0.18, [102, 30, 12, 4], [-176, 4, 42], [124, 0, 0], hands([160, 320], [240, 172])),
    at(0.32, [112, 30, 12, 6], [-50, 34, 48], [40, 0, 0], hands([140, 356], [236, 168])),
    at(0.44, [112, 30, 12, 0], [62, 14, 4], [-46, 0, 14], hands([128, 346], [224, 162])),
    at(0.51, [122, 30, 12, -6], [124, 0, 0], [-104, 0, 34], hands([134, 326], [214, 166])),
    at(0.64, [146, 32, 11, -4], [34, 0, 0], [-60, 36, 44], hands([160, 262], [196, 182])),
    at(0.76, [164, 32, 10, -4], [-56, 0, 12], [66, 22, 0], hands([184, 226], [204, 206])),
    at(0.83, [168, 34, 11, -2], [-116, 0, 30], [118, 0, 0], hands([192, 212], [212, 214])),
    at(0.93, [168, 37, 13, 1], [-118, 22, 32], [58, 0, 0], hands([202, 200], [222, 218])),
    at(1, [170, 38, 14, 2], [-92, 6, 18], [12, 0, 0], hands([204, 196], [224, 216])),
  ]),
  holds: [
    ['N', 0, 0.17],
    ['F', 0.18, 0.52],
    ['N', 0.5, 0.84],
    ['F', 0.82, 1],
  ],
};

/** Over the shoulders and back up into his stance, as every practice begins. */
export const matRoll: Movement = {
  poses: [
    ...keyed([
      at(0, [170, 38, 14, 2], [-112, 0, 18], [60, 0, 0], hands([204, 196], [224, 216])),
      at(0.1, [150, 56, 26, 50], [-122, 0, 32], [30, 0, 8], hands([202, 70], [214, 70])),
      at(0.17, [180, 84, 40, 150], [-120, 0, 40], [-40, 0, 34], hands([160, 11], [170, 11])),
      at(0.24, [204, 112, 48, 212], [-94, 8, 56], [-66, 10, 58], hands([104, 11], [112, 11])),
    ]),
    [
      0.36,
      {
        turn: 176,
        bend: 62,
        head: 62,
        armN: 78,
        elbowN: 78,
        armF: 80,
        elbowF: 78,
        hipN: 112,
        kneeN: 62,
        ankleN: 40,
        hipF: 122,
        kneeF: 74,
        ankleF: 40,
      },
    ],
    [
      0.48,
      {
        turn: 238,
        bend: 60,
        head: 50,
        armN: 62,
        elbowN: 58,
        armF: 60,
        elbowF: 58,
        hipN: 122,
        kneeN: 112,
        ankleN: 60,
        hipF: 128,
        kneeF: 118,
        ankleF: 60,
      },
    ],
    [
      0.6,
      {
        turn: 312,
        bend: 52,
        head: 24,
        armN: 78,
        elbowN: 34,
        armF: 82,
        elbowF: 34,
        hipN: 122,
        kneeN: 124,
        ankleN: 88,
        hipF: 126,
        kneeF: 122,
        ankleF: 90,
      },
    ],
    ...keyed([
      at(0.7, [72, 6, 46, 26], [44, 0, 0], [56, 0, 0], hands([170, 130], [180, 140])),
      at(0.8, [112, 40, 32, 10], [-30, 0, 24], [18, 0, 0], hands([196, 150], [212, 160])),
      at(0.9, [150, 38, 18, 5], [-122, 0, 34], [44, 14, 0], hands([200, 182], [220, 198])),
      at(1, [170, 38, 14, 2], [-150, 0, 30], [104, 0, 0], hands([204, 196], [224, 216])),
    ]).map(([share, p]) => [share, { ...p, turn: (p.turn ?? 0) + 360 }] as const),
  ],
  holds: [
    ['N', 0, 0.18],
    ['H', 0.17, 0.3],
    ['F', 0.68, 0.79],
    ['N', 0.7, 1],
  ],
  flies: [{ go: 330, rise: -46 }],
};

/** Out from under a shot: the hips drop, the legs shoot back, the hands take the weight, and up again on quick feet. */
export const sprawl: Movement = {
  poses: keyed([
    at(0, [170, 38, 14, 2], [-112, 0, 18], [60, 0, 0], hands([204, 196], [224, 216])),
    at(0.08, [162, 46, 14, 10], [-120, 0, 28], [22, 16, 10], hands([220, 150], [240, 164])),
    at(0.2, [128, 62, 8, 18], [-180, 14, 52], [-160, 20, 50], hands([214, 11], [226, 11])),
    at(0.32, [62, 72, -16, 4], [-204, 0, 62], [-207, 0, 62], hands([170, 11], [184, 11])),
    at(0.44, [54, 68, -18, 0], [-206, 0, 64], [-209, 0, 64], hands([138, 11], [152, 11])),
    at(0.54, [98, 66, 8, 22], [-170, 0, 54], [-150, 22, 50], hands([128, 11], [142, 11])),
    at(0.6, [122, 63, 14, 25], [-156, 2, 44], [-40, 34, 20], hands([134, 14], [150, 14])),
    at(0.66, [138, 58, 16, 22], [-150, 6, 40], [34, 12, 0], hands([150, 40], [168, 44])),
    at(0.76, [152, 46, 16, 10], [-112, 20, 30], [22, 0, 0], hands([188, 140], [208, 156])),
    at(0.88, [166, 38, 14, 2], [-70, 0, 10], [-20, 6, 6], hands([202, 190], [222, 210])),
    at(1, [170, 38, 14, 2], [-124, 0, 22], [64, 0, 0], hands([204, 196], [224, 216])),
  ]),
  holds: [
    ['N', 0, 0.12],
    ['H', 0.2, 0.58],
    ['F', 0.66, 0.86],
    ['N', 0.85, 1],
  ],
  flies: [
    { go: 90, rise: 6 },
    { go: 60, rise: 6 },
  ],
};

/** Up from the bottom: from hands and knees a foot goes under, the back comes up straight, and he steps away and turns to face. */
export const standUp: Movement = {
  poses: keyed([
    at(0, [170, 38, 14, 2], [-112, 0, 18], [60, 0, 0], hands([204, 196], [224, 216])),
    at(0.12, [126, 60, 18, 26], [-150, 0, 56], [-40, 6, 40], hands([190, 30], [206, 30])),
    at(0.22, [122, 72, 10, 30], [-104, 0, 88], [-84, 10, 88], hands([176, 11], [190, 11])),
    at(0.29, [120, 70, 11, 28], [-112, 0, 88], [-14, 26, 30], hands([166, 11], [180, 30])),
    at(0.36, [120, 50, 10, 6], [-126, 0, 84], [44, 0, 0], hands([150, 70], [168, 110])),
    at(0.5, [150, 16, 6, -4], [-128, 0, 48], [40, 0, 0], hands([96, 210], [110, 214])),
    at(0.62, [196, 2, 0, -4], [-60, 32, 40], [-20, 0, 0], hands([88, 262], [96, 256])),
    at(0.74, [200, 4, 2, -2], [92, 0, 0], [-92, 0, 24], hands([110, 268], [96, 262])),
    at(0.86, [186, 24, 10, 0], [-10, 0, 0], [30, 24, 6], hands([170, 240], [188, 250])),
    at(1, [170, 38, 14, 2], [-112, 0, 18], [78, 0, 0], hands([204, 196], [224, 216])),
  ]),
  holds: [
    ['N', 0, 0.14],
    ['H', 0.17, 0.3],
    ['N', 0.22, 0.38],
    ['F', 0.36, 0.76],
    ['N', 0.72, 1],
  ],
};

/** On the spot: light on the feet, a hand out to the other's head, and down a level as if to shoot. */
export const matReady: Movement = {
  poses: keyed([
    [0, STANCE],
    [0.08, { ...STANCE, low: 168, ...hands([212, 208], [216, 208]) }],
    [0.16, { ...STANCE, low: 175, ...hands([200, 190], [232, 236]) }],
    [0.24, { ...STANCE, low: 170, turn: 36, ...hands([256, 304], [216, 202]) }],
    [0.3, { ...STANCE, low: 166, turn: 41, ...hands([234, 232], [214, 196]) }],
    [0.38, { ...STANCE, low: 174, ...hands([204, 196], [226, 222]) }],
    [0.46, { ...STANCE, low: 136, turn: 42, looks: 0, ...hands([212, 152], [234, 172]) }],
    [0.54, { ...STANCE, low: 170, ...hands([204, 200], [226, 218]) }],
    [0.68, { ...STANCE, low: 176, ...hands([200, 192], [230, 228]) }],
    [0.84, { ...STANCE, low: 170, ...hands([210, 206], [218, 212]) }],
    [1, STANCE],
  ]),
  holds: [
    ['N', 0, 1],
    ['F', 0, 1],
  ],
  takes: 5.2,
};

// In the water. A swimmer lies along the line, face down: an arm at 180 reaches ahead, at 90 it points down, at 0 it lies
// along the body, and below that it is over the back. So a stroke takes it once all the way round.

type Half = 'N' | 'F';
/** One arm through one stroke: when, the upper arm, and the forearm and hand, both by where they point. */
type Stroke = readonly (readonly [share: number, upper: number, lower: number])[];
const armIn = (side: Half, stroke: Stroke): Poses =>
  stroke.map(([share, upper, lower]) =>
    side === 'N'
      ? [share, { armN: upper, elbowN: lower - upper }]
      : [share, { armF: upper, elbowF: lower - upper }],
  );
/** The same arm half a stroke later. */
const later = (stroke: Stroke): Stroke => [
  ...stroke.filter(([p]) => p >= 0.5).map(([p, a, b]) => [p - 0.5, a + 360, b] as const),
  ...stroke.filter(([p]) => p > 0 && p <= 0.5).map(([p, a, b]) => [p + 0.5, a, b] as const),
];
/** Bubbles about the feet, by where they are from the hips. */
const foam = (ballX: number, ballY: number) => ({ ballX, ballY, ballHeld: 1 });
/** The water a near hand throws up from this share on, for so long, and how it falls back. */
const splash = (from: number, long: number, tool = 180): Poses => [
  [0, { toolLook: 0, tool }],
  ...(from > 0 ? [[from, { toolLook: 0 }] as const] : []),
  [from + long, { toolLook: 1 }],
  [from + long + 0.002, { toolLook: 0 }],
  [1, { toolLook: 0, tool }],
];
/**
 * Legs that beat up and down: `beats` in all, each `deep` from the hips, with the knees `bent` a little later and the feet
 * after them. The water they beat white stays about the feet.
 */
const kicks = (
  beats: number,
  deep: number,
  bent: number,
  sides: readonly [near: number, far: number],
): Poses =>
  Array.from({ length: beats * 8 + 1 }, (_, i) => {
    const wave = (off: number) => Math.sin(((i / 8 + off) * 360 + 180) * RAD);
    const leg = (off: number) => [
      deep * (0.42 + wave(off)),
      bent * (1.06 + 1.02 * wave(off + 0.27)),
      16 + 9 * wave(off + 0.1),
    ];
    const [[hipN, kneeN, ankleN], [hipF, kneeF, ankleF]] = [leg(sides[0]), leg(sides[1])] as [
      [number, number, number],
      [number, number, number],
    ];
    return [
      i / (beats * 8),
      { hipN, kneeN, ankleN, hipF, kneeF, ankleF, ...foam(-236, -24 * wave(sides[0] + 0.2)) },
    ];
  });
/**
 * In far ahead, the elbow stays high while the forearm turns down, the hand goes past the hip, and it comes back over the
 * water elbow first, the hand hanging from it.
 */
const CRAWL: Stroke = [
  [0, 172, 178],
  [0.08, 178, 180],
  [0.18, 170, 142],
  [0.28, 146, 98],
  [0.38, 104, 80],
  [0.47, 56, 62],
  [0.55, 18, 26],
  [0.61, -8, 6],
  [0.69, -42, 22],
  [0.77, -84, 72],
  [0.85, -126, 126],
  [0.93, -166, 164],
  [1, -188, 178],
];

/** Front crawl: one arm after the other, six kicks to a stroke, and a breath on the way. */
export const frontCrawl: Movement = {
  poses: [
    [0, { turn: 86, bend: 3, head: 4 }],
    [0.25, { turn: 88, bend: -1, head: 2 }],
    [0.5, { turn: 86, bend: 3, head: 0 }],
    [0.62, { turn: 87, bend: 0, head: -16 }],
    [0.76, { turn: 87, bend: -1, head: -20 }],
    [0.9, { turn: 86, bend: 2, head: 2 }],
    [1, { turn: 86, bend: 3, head: 4 }],
    ...armIn('N', CRAWL),
    ...armIn('F', later(CRAWL)),
    ...kicks(3, 13, 13, [0, 0.5]),
    ...splash(0, 0.17),
  ],
  holds: [],
  afloat: 860,
};

/**
 * On the back an arm comes straight up out of the water and goes in behind the head, the little finger first; then it is
 * drawn under the body with the elbow bent, down to the hip.
 */
const BACK: Stroke = [
  [0, 178, 180],
  [0.08, 192, 200],
  [0.18, 216, 262],
  [0.28, 248, 316],
  [0.37, 288, 346],
  [0.45, 326, 358],
  [0.53, 354, 362],
  [0.6, 380, 382],
  [0.7, 428, 429],
  [0.8, 474, 474],
  [0.9, 512, 513],
  [1, 538, 540],
];
/** The other arm is at the hip as this one goes in. */
const behind = (stroke: Stroke): Stroke => [
  [0, 340, 360] as const,
  ...stroke.filter(([p]) => p > 0.5).map(([p, a, b]) => [p - 0.5, a, b] as const),
  ...stroke
    .filter(([p]) => p > 0 && p < 0.5)
    .map(([p, a, b]) => [p + 0.5, a + 360, b + 360] as const),
  [1, 700, 720] as const,
];
/** Backstroke: the face stays above the water and looks up, one arm after the other, six kicks to a stroke. */
export const backstroke: Movement = {
  poses: [
    [0, { turn: -87, bend: 5, head: 9 }],
    [0.25, { turn: -85, bend: 2, head: 11 }],
    [0.5, { turn: -87, bend: 5, head: 9 }],
    [0.75, { turn: -85, bend: 2, head: 11 }],
    [1, { turn: -87, bend: 5, head: 9 }],
    ...armIn('N', BACK),
    ...armIn('F', behind(BACK)),
    ...kicks(3, 14, 12, [0, 0.5]).map(
      ([share, p]) => [share, { ...p, ballX: -(p.ballX ?? 0) }] as const,
    ),
    // What it throws up is thrown up on this side, too.
    ...splash(0, 0.15, 0),
  ],
  holds: [],
  backwards: true,
  afloat: 800,
};

/**
 * Both arms at once: in ahead, round under the body and out past the hips, and straight over the water. There they are
 * swung out low to both sides, and never up into the air: from the side they are only seen short.
 */
const FLY: Stroke = [
  [0, 168, 172],
  [0.1, 178, 174],
  [0.2, 164, 128],
  [0.3, 124, 88],
  [0.4, 70, 66],
  [0.48, 24, 28],
  [0.55, -10, -6],
  [0.64, -52, -50],
  [0.74, -106, -106],
  [0.86, -160, -160],
  [1, -192, -188],
];
const FLY_ASIDE: readonly (readonly [share: number, aside: number])[] = [
  [0, 0],
  [0.5, 0],
  [0.57, 40],
  [0.65, 70],
  [0.73, 82],
  [0.81, 70],
  [0.9, 42],
  [1, 0],
];
/** Butterfly: a wave goes through the whole body, and the legs beat down together twice, as the arms go in and out. */
export const butterfly: Movement = {
  poses: [
    [0, { turn: 82, bend: 14, head: 14 }],
    [0.14, { turn: 96, bend: -12, head: 2 }],
    [0.3, { turn: 90, bend: -8, head: -14 }],
    [0.46, { turn: 82, bend: -12, head: -34 }],
    [0.58, { turn: 86, bend: -16, head: -36 }],
    [0.74, { turn: 90, bend: -6, head: -8 }],
    [0.88, { turn: 84, bend: 10, head: 14 }],
    [1, { turn: 82, bend: 14, head: 14 }],
    ...armIn('N', FLY),
    ...armIn(
      'F',
      FLY.map(([p, a, b]) => [p, a - 5, b - 5] as const),
    ),
    ...FLY_ASIDE.map(([p, aside]) => [p, { asideN: aside, asideF: aside }] as const),
    ...kicks(2, 24, 17, [0.06, 0.03]),
    ...splash(0, 0.16),
  ],
  holds: [],
  afloat: 900,
};

/** Under water: hand on hand, the head between the arms, and nothing but the wave. */
export const dolphin: Movement = {
  poses: [
    [0, { turn: 84, bend: 8, head: 6, armN: 176, armF: 180, elbowN: 2, elbowF: 2 }],
    [0.25, { turn: 94, bend: -6, head: -2, armN: 184, armF: 187, elbowN: 2, elbowF: 2 }],
    [0.5, { turn: 97, bend: -9, head: -6, armN: 186, armF: 189, elbowN: 2, elbowF: 2 }],
    [0.75, { turn: 88, bend: 5, head: 4, armN: 178, armF: 182, elbowN: 2, elbowF: 2 }],
    [1, { turn: 84, bend: 8, head: 6, armN: 176, armF: 180, elbowN: 2, elbowF: 2 }],
    ...kicks(1, 25, 18, [0.1, 0.08]),
  ],
  holds: [],
  afloat: 460,
};

/** Both arms and both legs alike, the far ones a little ahead so that they are seen. */
const alike = (keys: Poses): Poses =>
  keys.map(([share, p]) => [
    share,
    {
      ...p,
      armF: (p.armN ?? 0) + 5,
      elbowF: p.elbowN ?? 0,
      hipF: (p.hipN ?? 0) + 4,
      kneeF: p.kneeN ?? 0,
      ankleF: p.ankleN ?? 0,
    },
  ]);

/** Breaststroke: hands out and in, up for air, the heels drawn up and the legs swept back, and a long glide. */
export const breaststroke: Movement = {
  poses: alike([
    [
      0,
      {
        turn: 88,
        bend: 2,
        head: 4,
        armN: 176,
        elbowN: 2,
        hipN: -2,
        kneeN: 4,
        ankleN: 14,
        ...foam(-236, 0),
      },
    ],
    [
      0.16,
      {
        turn: 86,
        bend: -2,
        head: -4,
        armN: 158,
        elbowN: 0,
        hipN: 0,
        kneeN: 6,
        ankleN: 14,
        ...foam(-236, 0),
      },
    ],
    [
      0.32,
      {
        turn: 78,
        bend: -12,
        head: -26,
        armN: 92,
        elbowN: 14,
        hipN: 6,
        kneeN: 28,
        ankleN: 30,
        ...foam(-228, -4),
      },
    ],
    [
      0.44,
      {
        turn: 72,
        bend: -14,
        head: -30,
        armN: 62,
        elbowN: 92,
        hipN: 26,
        kneeN: 92,
        ankleN: 76,
        ...foam(-196, -10),
      },
    ],
    [
      0.54,
      {
        turn: 78,
        bend: -4,
        head: -12,
        armN: 112,
        elbowN: 62,
        hipN: 46,
        kneeN: 122,
        ankleN: 92,
        ...foam(-170, -16),
      },
    ],
    [
      0.66,
      {
        turn: 88,
        bend: 6,
        head: 6,
        armN: 162,
        elbowN: 14,
        hipN: 26,
        kneeN: 56,
        ankleN: 64,
        ...foam(-214, -8),
      },
    ],
    [
      0.76,
      {
        turn: 92,
        bend: 2,
        head: 6,
        armN: 178,
        elbowN: 2,
        hipN: 0,
        kneeN: 6,
        ankleN: 20,
        ...foam(-240, 0),
      },
    ],
    [
      1,
      {
        turn: 88,
        bend: 2,
        head: 4,
        armN: 176,
        elbowN: 2,
        hipN: -2,
        kneeN: 4,
        ankleN: 14,
        ...foam(-236, 0),
      },
    ],
  ]),
  holds: [],
  afloat: 760,
};

/** Keeping up in the water: the hands go out and in, and the legs stir under it. */
export const tread: Movement = {
  poses: [
    [
      0,
      {
        turn: 4,
        bend: 4,
        head: -6,
        armN: 58,
        elbowN: 34,
        armF: 96,
        elbowF: 4,
        hipN: 62,
        kneeN: 78,
        ankleN: 40,
        hipF: 18,
        kneeF: 30,
        ankleF: 30,
        ...foam(20, -196),
      },
    ],
    [
      0.25,
      {
        turn: 6,
        bend: 2,
        head: -6,
        armN: 72,
        elbowN: 16,
        armF: 74,
        elbowF: 22,
        hipN: 44,
        kneeN: 32,
        ankleN: 30,
        hipF: 34,
        kneeF: 74,
        ankleF: 44,
        ...foam(-14, -196),
      },
    ],
    [
      0.5,
      {
        turn: 4,
        bend: 4,
        head: -6,
        armN: 90,
        elbowN: 6,
        armF: 54,
        elbowF: 40,
        hipN: 18,
        kneeN: 30,
        ankleN: 30,
        hipF: 62,
        kneeF: 78,
        ankleF: 40,
        ...foam(-20, -196),
      },
    ],
    [
      0.75,
      {
        turn: 6,
        bend: 2,
        head: -6,
        armN: 76,
        elbowN: 20,
        armF: 78,
        elbowF: 18,
        hipN: 34,
        kneeN: 74,
        ankleN: 44,
        hipF: 44,
        kneeF: 32,
        ankleF: 30,
        ...foam(14, -196),
      },
    ],
    [
      1,
      {
        turn: 4,
        bend: 4,
        head: -6,
        armN: 58,
        elbowN: 34,
        armF: 96,
        elbowF: 4,
        hipN: 62,
        kneeN: 78,
        ankleN: 40,
        hipF: 18,
        kneeF: 30,
        ankleF: 30,
        ...foam(20, -196),
      },
    ],
  ],
  holds: [],
  afloat: 0,
  takes: 2.6,
};

// With a flag. Its pole is as long as she is tall, and she has it by the middle, where the silk ends. What is thrown has to
// fly as things do, so here every movement is worked out moment by moment, and not only at the poses that are said.

interface Danced extends Told {
  handN: Place;
  /** How far the flag has turned from upright, silk up, the way a clock does; it goes on counting. */
  flag: number;
  /** How far down the pole her other hand has it, if it has. */
  other?: number;
}
type Step = readonly [share: number, told: Danced];
/** A throw: from when to when it is in the air, and how much higher than her hand it gets. */
interface Throw {
  from: number;
  to: number;
  high: number;
}

/** A number through all the moments that say it, smoothly. */
function smooth(all: readonly (readonly [number, number])[], p: number): number {
  const slope = (i: number) => {
    const [a, b] = [all[Math.max(i - 1, 0)], all[Math.min(i + 1, all.length - 1)]];
    return a && b && a !== all[i] && b !== all[i] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  };
  const i = Math.max(
    1,
    all.findIndex(([at]) => at >= p),
  );
  const [a, b] = [all[i - 1], all[i]] as [[number, number], [number, number]];
  const h = b[0] - a[0];
  const u = Math.min(1, Math.max(0, (p - a[0]) / h));
  const [u2, u3] = [u * u, u * u * u];
  return (
    (2 * u3 - 3 * u2 + 1) * a[1] +
    (u3 - 2 * u2 + u) * h * slope(i - 1) +
    (3 * u2 - 2 * u3) * b[1] +
    (u3 - u2) * h * slope(i)
  );
}

/** So many moments are worked out. */
const MOMENTS = 72;
/** How many drawings of the silk there are: one for every so many degrees that it turns. */
const SILKS = 18;
/** Arms go the short way round from one moment to the next. */
const unbroken = (poses: Poses): Poses => {
  let was: Partial<Pose3> = {};
  return poses.map(([share, pose]) => {
    const now = { ...pose };
    for (const j of ['armN', 'armF'] as const)
      if (now[j] !== undefined && was[j] !== undefined) now[j] = near(now[j], was[j]);
    was = now;
    return [share, now];
  });
};
/**
 * Everything between the steps, with the flag in her hands, or in the air by itself. The silk hangs and flies by how far
 * the flag has turned, and `ripples` so many times on the way besides.
 */
function danced(steps: readonly Step[], ripples = 0, thrown?: Throw): Poses {
  const say = (p: number, of: (told: Danced) => number) =>
    smooth(
      steps.map(([share, told]) => [share, of(told)] as const),
      p,
    );
  const told = (p: number): Danced => {
    const three = (of: (t: Danced) => Foot): Foot => [
      say(p, (t) => of(t)[0]),
      Math.max(
        0,
        say(p, (t) => of(t)[1]),
      ),
      say(p, (t) => of(t)[2]),
    ];
    const free = (t: Danced): Place => t.handF ?? [60, 300];
    return {
      low: say(p, (t) => t.low),
      turn: say(p, (t) => t.turn),
      bend: say(p, (t) => t.bend),
      looks: say(p, (t) => t.looks),
      N: three((t) => t.N),
      F: three((t) => t.F),
      handN: [say(p, (t) => t.handN[0]), say(p, (t) => t.handN[1])],
      handF: [say(p, (t) => free(t)[0]), say(p, (t) => free(t)[1])],
      flag: say(p, (t) => t.flag),
    };
  };
  const has = (t: Danced) => (t.other === undefined ? 0 : 1);
  const [up, down] = thrown ? [told(thrown.from).handN, told(thrown.to).handN] : [];
  const silk = (p: number) => {
    const turned = say(p, (t) => t.flag) + 24 * Math.sin(p * ripples * 360 * RAD);
    return ((Math.round((turned / 360) * SILKS) % SILKS) + SILKS) % SILKS;
  };
  // One drawing after the other, with nothing between: after the last comes the first again.
  const silks: [number, Partial<Pose3>][] = [];
  for (let i = 0; i <= 600; i++) {
    const [p, look] = [i / 600, silk(i / 600) / (SILKS - 1)];
    const was = silks.at(-1)?.[1].toolLook;
    if (was === look && i < 600) continue;
    if (was !== undefined) silks.push([p - 1e-5, { toolLook: was }]);
    silks.push([p, { toolLook: look }]);
  }
  const whole = Array.from({ length: MOMENTS + 1 }, (_, i) => {
    const p = i / MOMENTS;
    const now = told(p);
    let [x, y] = [0, 0];
    if (thrown && up && down && p > thrown.from && p < thrown.to) {
      const u = (p - thrown.from) / (thrown.to - thrown.from);
      x = up[0] + (down[0] - up[0]) * u - now.handN[0];
      y = up[1] + (down[1] - up[1]) * u + 4 * thrown.high * u * (1 - u) - now.handN[1];
    }
    return [
      p,
      posed(
        { ...now, tool: -now.flag },
        {
          toolX: x,
          toolY: -y,
          grip: Math.min(1, Math.max(0, say(p, has))),
          gripAt: say(p, (t) => t.other ?? 60),
        },
      ),
    ] as const;
  });
  return [...unbroken(whole), ...silks];
}
const step = (
  share: number,
  [low, turn, bend, looks]: readonly [number, number, number, number],
  N: Foot,
  F: Foot,
  [x, y, flag]: readonly [number, number, number],
  /** Where her other hand is: so far down the pole, or free in the air. */
  other: number | Place,
): Step => [
  share,
  {
    low,
    turn,
    bend,
    looks,
    N,
    F,
    handN: [x, y],
    flag,
    ...(typeof other === 'number' ? { other } : { handF: other }),
  },
];

/** Standing still with it. */
const held = (one: Step): Partial<Pose3> => ({
  ...danced([one, [1, one[1]]])[0]?.[1],
  toolLook: 0,
});

/** On light feet, toes first, the flag upright before her and the silk behind it. */
export const flagRun: Movement = {
  poses: danced(
    [
      step(0, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, -5], 104),
      step(0.12, [202, 7, 1, 2], [28, 0, 0], [-62, 74, 70], [96, 334, -1], 104),
      step(0.25, [207, 6, 0, 0], [-36, 0, 8], [24, 58, 48], [97, 342, 3], 104),
      step(0.38, [216, 4, -1, -2], [-100, 0, 36], [92, 34, 26], [98, 352, 0], 104),
      step(0.5, [210, 6, 0, 2], [-112, 26, 54], [84, 0, 6], [96, 342, -5], 104),
      step(0.62, [202, 7, 1, 2], [-62, 74, 70], [28, 0, 0], [96, 334, -1], 104),
      step(0.75, [207, 6, 0, 0], [24, 58, 48], [-36, 0, 8], [97, 342, 3], 104),
      step(0.88, [216, 4, -1, -2], [92, 34, 26], [-100, 0, 36], [98, 352, 0], 104),
      step(1, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, -5], 104),
    ],
    2,
  ),
  holds: [
    ['N', 0, 0.4],
    ['F', 0.5, 0.9],
  ],
  flies: [
    { go: 72, rise: 9 },
    { go: 72, rise: 9 },
  ],
};

/** A drop spin at every second step: the silk falls forward, sweeps under, and stands still a moment at the top. */
export const dropSpin: Movement = {
  poses: danced([
    step(0, [200, 3, 0, 0], [74, 0, 0], [-104, 6, 38], [98, 336, 0], 90),
    step(0.12, [192, 6, 2, 6], [28, 0, 0], [-72, 40, 56], [108, 326, 34], [104, 300]),
    step(0.26, [196, 7, 4, 12], [-30, 0, 4], [18, 38, 32], [118, 312, 118], [128, 318]),
    step(0.4, [206, 4, 1, 8], [-88, 0, 30], [74, 14, 6], [116, 316, 206], [112, 300]),
    step(0.5, [200, 3, 0, 2], [-104, 6, 38], [74, 0, 0], [108, 326, 268], [92, 306]),
    step(0.64, [196, 2, -2, -4], [-66, 40, 54], [22, 0, 0], [100, 338, 330], 88),
    step(0.78, [204, 2, -2, -4], [22, 38, 32], [-36, 0, 6], [97, 344, 356], 90),
    step(0.9, [208, 2, -1, -2], [70, 14, 6], [-86, 0, 28], [97, 342, 361], 90),
    step(1, [200, 3, 0, 0], [74, 0, 0], [-104, 6, 38], [98, 336, 360], 90),
  ]),
  holds: [
    ['N', 0, 0.46],
    ['F', 0.45, 0.96],
  ],
};

/** Peggy spins: hand over hand about the middle of the pole, as fast as it goes. */
export const peggySpin: Movement = {
  poses: danced([
    step(0, [196, 0, -2, -4], [72, 0, 0], [-100, 6, 36], [126, 336, 0], 18),
    step(0.12, [188, 1, -2, -2], [28, 0, 0], [-70, 34, 52], [132, 342, 84], [150, 348]),
    step(0.25, [190, 0, -3, -2], [-28, 0, 4], [14, 34, 30], [136, 334, 180], 18),
    step(0.38, [200, -1, -3, -4], [-82, 0, 28], [70, 14, 6], [130, 326, 274], [146, 330]),
    step(0.5, [196, 0, -2, -4], [-100, 6, 36], [72, 0, 0], [126, 336, 360], 18),
    step(0.62, [188, 1, -2, -2], [-70, 34, 52], [28, 0, 0], [132, 342, 444], [150, 348]),
    step(0.75, [190, 0, -3, -2], [14, 34, 30], [-28, 0, 4], [136, 334, 540], 18),
    step(0.88, [200, -1, -3, -4], [70, 14, 6], [-82, 0, 28], [130, 326, 634], [146, 330]),
    step(1, [196, 0, -2, -4], [72, 0, 0], [-100, 6, 36], [126, 336, 720], 18),
  ]),
  holds: [
    ['N', 0, 0.46],
    ['F', 0.45, 0.96],
  ],
};

/** Down with it, and up into the air: it turns over twice while she runs on under it, her eyes on it, and catches it. */
export const flagToss: Movement = {
  poses: danced(
    [
      step(0, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, -5], 104),
      step(0.06, [184, 12, 6, 0], [28, 0, 0], [-58, 40, 56], [92, 286, -12], 96),
      step(0.12, [168, 16, 8, -8], [-26, 0, 4], [64, 10, 4], [94, 262, -14], 92),
      step(0.17, [186, 8, 0, -22], [-84, 0, 28], [60, 0, 0], [98, 330, -6], 96),
      step(0.22, [222, 0, -6, -34], [-122, 6, 54], [-8, 0, 28], [80, 516, 24], [92, 470]),
      step(0.29, [212, 0, -8, -38], [-50, 60, 60], [-78, 0, 40], [126, 462, 116], [118, 440]),
      step(0.36, [202, 2, -8, -36], [80, 6, 4], [-104, 34, 58], [132, 330, 208], [140, 420]),
      step(0.44, [198, 3, -8, -36], [20, 0, 0], [-40, 60, 60], [44, 226, 313], [140, 430]),
      step(0.52, [212, 1, -9, -36], [-84, 0, 30], [76, 22, 14], [-52, 244, 418], [138, 440]),
      step(0.6, [202, 0, -8, -36], [-92, 44, 58], [70, 0, 0], [40, 224, 523], [130, 440]),
      step(0.68, [208, -1, -8, -36], [-34, 60, 60], [18, 0, 0], [132, 350, 628], [112, 460]),
      step(0.75, [222, -2, -7, -32], [18, 50, 44], [-34, 0, 26], [78, 520, 711], [98, 440]),
      step(0.81, [196, 4, 0, -14], [44, 34, 30], [-66, 0, 14], [92, 420, 720], [100, 330]),
      step(0.88, [190, 9, 4, -2], [78, 34, 24], [-104, 0, 36], [96, 326, 724], 90),
      step(0.94, [202, 7, 2, 0], [92, 14, 14], [-122, 14, 52], [97, 336, 721], 104),
      step(1, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, 715], 104),
    ],
    0,
    { from: 0.225, to: 0.75, high: 340 },
  ),
  holds: [
    ['N', 0, 0.185],
    ['F', 0.165, 0.32],
    ['N', 0.38, 0.55],
    ['F', 0.575, 0.905],
  ],
  flies: [
    { go: 90, rise: 8 },
    { go: 40, rise: 5 },
    { go: 80, rise: 6 },
  ],
};

/** A leap with the flag over her head, legs wide, the silk after her. */
export const flagLeap: Movement = {
  poses: danced(
    [
      step(0, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, -5], 104),
      step(0.12, [190, 9, 3, 2], [22, 0, 0], [-60, 60, 66], [94, 318, -10], 100),
      step(0.24, [214, 3, -4, -6], [-66, 0, 20], [70, 80, 20], [84, 440, -6], [120, 350]),
      step(0.32, [226, 0, -8, -10], [-112, 0, 46], [140, 110, 14], [66, 530, 0], [150, 390]),
      step(0.5, [226, 2, -12, -10], [-182, 150, 66], [182, 146, 16], [48, 548, 8], [156, 420]),
      step(0.66, [224, 4, -8, -6], [-168, 116, 66], [116, 30, 12], [70, 510, 6], [146, 390]),
      step(0.73, [206, 6, 0, 0], [-130, 90, 64], [72, 0, 4], [88, 420, 2], [128, 350]),
      step(0.82, [190, 9, 4, 2], [-50, 74, 66], [6, 0, 0], [95, 326, -4], 98),
      step(0.92, [204, 7, 1, 2], [70, 40, 30], [-92, 0, 30], [97, 338, -5], 104),
      step(1, [210, 6, 0, 2], [84, 0, 6], [-112, 26, 54], [96, 342, -5], 104),
    ],
    2,
  ),
  holds: [
    ['N', 0, 0.33],
    ['F', 0.725, 0.94],
  ],
  flies: [
    { go: 360, rise: 74 },
    { go: 56, rise: 6 },
  ],
};

/** Waiting: the weight goes from foot to foot, the silk ripples, and once it goes round. */
export const flagSway: Movement = {
  poses: danced(
    [
      step(0, [226, 1, 0, -2], [6, 0, 0], [-34, 12, 40], [96, 344, 0], 104),
      step(0.14, [218, 3, 1, 0], [10, 0, 0], [-30, 12, 40], [98, 334, 4], 104),
      step(0.3, [226, 0, -2, -4], [2, 0, 0], [-38, 12, 40], [94, 350, -4], 104),
      step(0.42, [214, 4, 2, 6], [10, 0, 0], [-30, 12, 40], [108, 328, 36], [104, 300]),
      step(0.52, [210, 6, 3, 14], [14, 0, 0], [-26, 12, 40], [118, 312, 130], [128, 318]),
      step(0.62, [218, 3, 1, 8], [8, 0, 0], [-32, 12, 40], [114, 318, 236], [112, 300]),
      step(0.72, [228, 0, -3, -6], [2, 0, 0], [-38, 12, 40], [98, 344, 326], 62),
      step(0.82, [230, 0, -3, -6], [2, 0, 0], [-38, 12, 40], [95, 350, 357], 104),
      step(1, [226, 1, 0, -2], [6, 0, 0], [-34, 12, 40], [96, 344, 360], 104),
    ],
    3,
  ),
  holds: [
    ['N', 0, 1],
    ['F', 0, 1],
  ],
  takes: 5.4,
};

/** One of the others in the guard, on a knee: she breathes, and lets the flag swing slowly out and back. */
export const flagKneels: Movement = {
  poses: danced(
    [
      step(0, [118, -2, -4, -10], [84, 0, 0], [-88, 24, 74], [120, 300, 8], [-60, 160]),
      step(0.22, [116, 0, -1, -6], [84, 0, 0], [-88, 24, 74], [128, 292, 24], [-52, 156]),
      step(0.5, [118, -2, -5, -12], [84, 0, 0], [-88, 24, 74], [118, 306, 4], [-62, 164]),
      step(0.76, [120, -4, -7, -14], [84, 0, 0], [-88, 24, 74], [108, 314, -14], [-70, 168]),
      step(1, [118, -2, -4, -10], [84, 0, 0], [-88, 24, 74], [120, 300, 8], [-60, 160]),
    ],
    2,
  ),
  holds: [['N', 0, 1]],
  takes: 6.4,
};

export const stances = {
  /** With the flag at her side of the stage, ready. */
  flagReady: held(step(0, [226, 1, 0, -2], [6, 0, 0], [-34, 12, 40], [96, 344, 0], 104)),
  /** Caught, and up as high as she reaches. */
  flagAloft: held(
    step(0, [196, -4, -10, -26], [92, 0, 0], [-120, 0, 34], [74, 540, 0], [-116, 330]),
  ),
  /** One of the others in the guard: on a knee, her flag held out. */
  flagKneeling: held(
    step(0, [118, -2, -4, -10], [84, 0, 0], [-88, 24, 74], [120, 300, 8], [-60, 160]),
  ),
  /** Upright in the water, waiting. */
  inTheWater: {
    turn: 5,
    bend: 3,
    head: -6,
    armN: 64,
    elbowN: 28,
    armF: 86,
    elbowF: 12,
    hipN: 48,
    kneeN: 60,
    ankleN: 36,
    hipF: 26,
    kneeF: 44,
    ankleF: 34,
    tool: 180,
    ...foam(0, -196),
  },
  /** A hand on the wall, and the other one up: that was the last lap. */
  touchesWall: {
    turn: 2,
    bend: 2,
    head: -10,
    armN: 24,
    elbowN: 60,
    armF: 170,
    elbowF: 12,
    hipN: 34,
    kneeN: 40,
    ankleN: 34,
    hipF: 14,
    kneeF: 34,
    ankleF: 30,
    tool: 180,
    ...foam(0, -204),
  },
  /** A wrestler, ready. */
  wrestler: posed(STANCE),
  /** The match is won: the near arm goes up. */
  handRaised: {
    turn: -2,
    bend: -4,
    head: -2,
    armN: 172,
    elbowN: 6,
    armF: 4,
    elbowF: 10,
    hipN: -4,
    hipF: 6,
    kneeF: 4,
  },
  /** A hockey player with the puck: knees deep, stick on the ice. */
  skater: skating(READY),
  /** He scored: tall on his skates, the stick up in one hand and a fist in the other. The puck is in the net. */
  scored: posed(
    {
      low: 208,
      turn: -3,
      bend: -8,
      looks: -16,
      N: [40, 0, 0],
      F: [-38, 0, 0],
      handN: [92, 512],
      handF: [-46, 524],
      tool: 158,
      puck: [-34, 16],
      held: true,
    },
    { gripAt: 110 },
  ),
};
