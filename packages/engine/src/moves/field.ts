/** What runners and players on a field do, and a band on the march. */
import { BONES, bodyOf, type Movement, moving, type Pose3, standing, UPRIGHT } from '../body.ts';

type Back = readonly [turn: number, bend: number, head: number];
type Leg = readonly [hip: number, knee: number, ankle: number];
type Arm = readonly [arm: number, elbow: number];
type At = Movement['poses'][number];

/** A pose in one line, as a coach would look at it: the back, the near and the far leg, the near and the far arm. */
const pose = (
  [turn, bend, head]: Back,
  [hipN, kneeN, ankleN]: Leg,
  [hipF, kneeF, ankleF]: Leg,
  [armN, elbowN]: Arm,
  [armF, elbowF]: Arm,
): Partial<Pose3> => ({
  ...{ turn, bend, head },
  ...{ hipN, kneeN, ankleN, hipF, kneeF, ankleF },
  ...{ armN, elbowN, armF, elbowF },
});
/** The same with the other leg and the other arm. */
const other = (p: Partial<Pose3>): Partial<Pose3> =>
  Object.fromEntries(
    Object.entries(p).map(([j, v]) => [
      j.replace(/[NF]$/, (side) => (side === 'N' ? 'F' : 'N')),
      v,
    ]),
  );
/** The first half of a stride, up to 0.5, gives the second: then the other leg does the same. */
const bothSides = (half: readonly At[]): At[] => [
  ...half,
  ...half.map(([at, p]): At => [at + 0.5, other(p)]),
  [1, (half[0] as At)[1]],
];

/** How somebody runs: half a stride from the near foot coming down to the far one, how long a foot is down, the flight. */
interface Gait {
  half: readonly At[];
  down: number;
  go: number;
  rise: number;
}
/** So many strides of it. What `more` says about a joint is done meanwhile, instead of what the gait does with it. */
const strides = (n: number, { half, down, go, rise }: Gait, more: readonly At[] = []): Movement => {
  const said = new Set(more.flatMap(([, p]) => Object.keys(p)));
  const own = bothSides(half).map(
    ([at, p]): At => [at, Object.fromEntries(Object.entries(p).filter(([j]) => !said.has(j)))],
  );
  const each = Array.from({ length: n }, (_, i) => i);
  return {
    poses: [
      ...each.flatMap((i) => own.slice(i ? 1 : 0).map(([at, p]): At => [(i + at) / n, p])),
      ...more,
    ],
    holds: each.flatMap((i) => [
      ['N', i / n, (i + down) / n] as const,
      ['F', (i + 0.5) / n, (i + 0.5 + down) / n] as const,
    ]),
    flies: each.flatMap(() => [
      { go, rise },
      { go, rise },
    ]),
  };
};

/** The ball lies along the near forearm, with its front end in the hand. */
const tucked = (p: Partial<Pose3>): Partial<Pose3> =>
  p.armN === undefined || p.elbowN === undefined ? p : { ...p, tool: p.armN + p.elbowN - 180 };

/** Where the flags are clipped to the belt: up from the hips' joint, and on from their middle. */
const CLIP = [60, -3] as const;
/** The flags on the belt of somebody whose hips are so high up, `trail` degrees back from hanging down. */
const clipped = (hips: number, turn: number, trail: number): Partial<Pose3> => {
  const a = (turn * Math.PI) / 180;
  const [up, on] = CLIP;
  return {
    ballX: Math.sin(a) * up + Math.cos(a) * on,
    ballY: -hips + Math.cos(a) * up - Math.sin(a) * on,
    ballTurn: trail,
    ballHeld: 1,
  };
};
/** Somebody who stands there with their flags hanging. */
const flagged = (p: Partial<Pose3>): Partial<Pose3> => {
  const all = { ...UPRIGHT, ...p };
  return { ...p, ...clipped(standing(all), all.turn, 7) };
};
/** The flags stay on the belt through all of a movement, and fly as `trail` says. */
const withFlags = (m: Movement, over: boolean, trail: (p: number) => number): Movement => {
  const all = moving(m, over);
  const n = Math.max(24, Math.round(all.go / 36));
  const flags = Array.from({ length: n + 1 }, (_, i): At => {
    const p = i / n;
    return [p, clipped(all.hipsAt(p).y, all.poseAt(p).turn, trail(p))];
  });
  return { ...m, poses: [...m.poses, ...flags] };
};

/** The middle of the ball, from where the hand holds it, as its drawing has it. */
const BALL_AT = [-10, 30] as const;
/** The ball's middle from the hand, when it points along `deg`. */
const ballFrom = (deg: number) => {
  const a = ((deg - 180) * Math.PI) / 180;
  const [x, y] = BALL_AT;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
};
/**
 * The ball leaves the near hand at `from` and is in it again at `to`: meanwhile it flies as high as `high`, and falls as
 * far as `back` behind on the way. A long one goes nose first. The hands go on as they are told.
 */
const thrown = (
  m: Movement,
  over: boolean,
  {
    from,
    to,
    high,
    nose,
    back = 0,
  }: { from: number; to: number; high: number; nose: boolean; back?: number },
): Movement => {
  const all = moving(m, over);
  const handAt = (p: number) =>
    bodyOf({ ...all.poseAt(p), toolX: 0, toolY: 0 }, all.hipsAt(p)).tool;
  const [a, b] = [handAt(from), handAt(to)];
  const [ma, mb] = [ballFrom(a.deg), ballFrom(b.deg)];
  const [x0, y0] = [a.x + ma.x, a.y + ma.y];
  const [x1, y1] = [b.x + mb.x, b.y + mb.y];
  const n = 24;
  const flies = Array.from({ length: n + 1 }, (_, i): At => {
    const u = i / n;
    const p = from + (to - from) * u;
    const hand = handAt(p);
    // It leaves as it was held, and is caught as it comes.
    const own = Math.min(1, u / 0.12, (1 - u) / 0.12);
    const along = (Math.atan2(x1 - x0 + 160, -(y1 - y0 - 4 * high * (1 - 2 * u))) * 180) / Math.PI;
    const held = a.deg + (b.deg - a.deg) * u;
    const deg = nose ? held + (along - held) * own : held;
    const mid = ballFrom(deg);
    const { turn, bend } = all.poseAt(p);
    return [
      p,
      {
        tool: turn + bend + 180 - deg,
        toolX: x0 + (x1 - x0) * u - 4 * back * u * (1 - u) - mid.x - hand.x,
        toolY: y0 + (y1 - y0) * u - 4 * high * u * (1 - u) - mid.y - hand.y,
      },
    ];
  });
  const inHand = { toolX: 0, toolY: 0 };
  const poses = m.poses.map(
    ([at, { tool, ...p }]): At =>
      tool === undefined || (at >= from && at <= to) ? [at, p] : [at, { ...p, tool }],
  );
  return {
    ...m,
    poses: [...poses, [0, inHand] as At, ...flies, [1, inHand] as At].sort((q, r) => q[0] - r[0]),
  };
};

export const over = [
  'stride',
  'surge',
  'checkWatch',
  'runWave',
  'warmUp',
  'sprint',
  'overHurdle',
  'onYourMarks',
  'flagballRun',
  'flagballPass',
  'flagballToss',
  'stickRun',
  'stickJink',
  'stickPush',
  'stickKeepUps',
  'rollStep',
  'markTime',
];

const DISTANCE: Gait = {
  half: [
    [0, pose([6, 4, -4], [33, 13, 80], [-6, 98, 48], [-46, 82], [26, 98])],
    [0.05, pose([6, 4, -4], [28, 30, 98], [8, 113, 60], [-41, 82], [20, 97])],
    [0.12, pose([6, 4, -4], [13, 37, 118], [30, 113, 74], [-26, 84], [4, 92])],
    [0.2, pose([7, 4, -5], [-9, 26, 103], [51, 99, 82], [0, 90], [-22, 86])],
    [0.28, pose([7, 4, -5], [-27, 11, 60], [60, 80, 84], [17, 96], [-39, 83])],
    [0.39, pose([6, 4, -4], [-21, 48, 42], [52, 40, 86], [27, 99], [-48, 82])],
  ],
  down: 0.28,
  go: 208,
  rise: 9,
};
/** A distance runner: light and level, the foot under the body, the heel up behind, the arms at a right angle. */
export const stride = strides(1, DISTANCE);

const OPEN: Gait = {
  half: [
    [0, pose([10, 4, -8], [40, 18, 80], [-8, 104, 44], [-58, 80], [36, 102])],
    [0.05, pose([10, 4, -8], [33, 32, 98], [8, 120, 58], [-52, 80], [29, 100])],
    [0.12, pose([10, 4, -8], [16, 37, 121], [36, 119, 74], [-32, 84], [8, 94])],
    [0.19, pose([11, 4, -9], [-6, 26, 107], [62, 102, 82], [2, 92], [-26, 86])],
    [0.26, pose([11, 4, -9], [-25, 10, 57], [74, 86, 86], [24, 99], [-48, 82])],
    [0.38, pose([10, 4, -8], [-25, 52, 36], [64, 44, 88], [37, 103], [-60, 80])],
  ],
  down: 0.26,
  go: 268,
  rise: 16,
};
/** They open up: more lean, the knees higher, a longer push and more air. */
export const surge = strides(1, OPEN);

/** The far wrist comes up for a look at the time, over two strides. */
export const checkWatch = strides(2, DISTANCE, [
  [0, { armF: 26, elbowF: 98, head: -4 }],
  [0.1, { armF: 0, elbowF: 90, head: -2 }],
  [0.3, { armF: 46, elbowF: 104, head: 15 }],
  [0.42, { armF: 52, elbowF: 108, head: 20 }],
  [0.6, { armF: 49, elbowF: 106, head: 19 }],
  [0.72, { armF: 36, elbowF: 98, head: 4 }],
  [0.86, { armF: -34, elbowF: 84, head: -5 }],
  [0.95, { armF: -14, elbowF: 88 }],
  [1, { armF: 26, elbowF: 98, head: -4 }],
]);

/** A wave to somebody beside the way, over two strides. */
export const runWave = strides(2, DISTANCE, [
  [0, { armN: -46, elbowN: 82, head: -4 }],
  [0.12, { armN: 10, elbowN: 88, head: -6 }],
  [0.27, { armN: 132, elbowN: 46, head: -10 }],
  [0.37, { armN: 146, elbowN: 8 }],
  [0.47, { armN: 140, elbowN: 48 }],
  [0.57, { armN: 147, elbowN: 8 }],
  [0.67, { armN: 136, elbowN: 46, head: -10 }],
  [0.8, { armN: 40, elbowN: 84, head: -6 }],
  [0.92, { armN: -34, elbowN: 82 }],
  [1, { armN: -46, elbowN: 82, head: -4 }],
]);

/** On the balls of both feet, up and down, with loose hands; then a deep breath. */
export const warmUp: Movement = (() => {
  const low = pose([4, 5, -5], [20, 30, 100], [2, 26, 113], [-6, 30], [2, 36]);
  const up = pose([3, 1, -4], [10, 6, 56], [-7, 3, 50], [9, 44], [17, 48]);
  const lands = pose([3, 3, -4], [13, 13, 76], [-4, 10, 74], [2, 34], [10, 38]);
  const still = pose([3, 3, -3], [9, 9, 93], [-9, 5, 107], [2, 24], [10, 30]);
  const [n, long] = [4, 0.17];
  const each = Array.from({ length: n }, (_, i) => i * long);
  return {
    takes: 3.2,
    poses: [
      [0, still],
      ...each.flatMap((at): At[] => [
        [at + 0.05, low],
        [at + 0.09, up],
        [at + 0.13, { ankleN: 40, ankleF: 36 }],
        [at + long, lands],
      ]),
      [n * long + 0.045, low],
      [n * long + 0.12, still],
      [0.88, { ...still, bend: -4, head: -7, armN: -5, armF: 3 }],
      [1, still],
    ],
    holds: [
      ...['N', 'F'].flatMap((by) =>
        [...each, n * long].map((at, i) => [by as 'N' | 'F', at, i === n ? 1 : at + 0.09] as const),
      ),
    ].sort((a, b) => a[1] - b[1]),
    flies: each.map(() => ({ go: -3.2, rise: 26 })),
  };
})();

/** Flat out: on the balls of the feet, high knees, the hands from the hip to the chin. */
export const sprint = strides(1, {
  half: [
    [0, pose([8, 3, -6], [32, 14, 72], [-4, 110, 48], [-58, 80], [40, 104])],
    [0.045, pose([8, 3, -6], [24, 28, 92], [14, 124, 60], [-50, 80], [32, 102])],
    [0.1, pose([8, 3, -6], [8, 32, 106], [44, 122, 76], [-28, 84], [8, 94])],
    [0.16, pose([9, 3, -7], [-11, 22, 98], [68, 104, 84], [8, 94], [-28, 86])],
    [0.22, pose([9, 3, -7], [-26, 10, 58], [80, 84, 88], [32, 102], [-52, 82])],
    [0.36, pose([8, 3, -6], [-24, 58, 36], [68, 44, 88], [42, 106], [-62, 80])],
  ],
  down: 0.22,
  go: 300,
  rise: 18,
});

/**
 * One hurdle and the way to the next: a step, the take-off well before it, over it at exactly half the way with the lead
 * leg straight, the body down and the trail leg round behind it, down close after it, and the next two steps.
 */
export const overHurdle: Movement = {
  poses: [
    [0, pose([8, 3, -6], [30, 14, 74], [3, 110, 50], [-46, 80], [30, 100])],
    [0.055, pose([8, 3, -6], [12, 30, 106], [38, 120, 72], [-24, 85], [6, 94])],
    [0.11, pose([9, 3, -7], [-24, 11, 62], [72, 84, 85], [36, 102], [-44, 84])],
    [0.16, pose([8, 3, -7], [-19, 52, 42], [58, 48, 86], [42, 104], [-54, 80])],
    [0.215, pose([8, 3, -8], [6, 112, 55], [26, 12, 76], [24, 98], [-44, 82])],
    [0.27, pose([10, 4, -10], [62, 122, 80], [6, 22, 104], [-4, 86], [2, 74])],
    [0.326, pose([17, 6, -14], [102, 74, 86], [-18, 6, 58], [-34, 80], [72, 42])],
    [0.4, pose([27, 10, -22], [118, 24, 88], [-20, 38, 48], [-50, 80], [112, 14])],
    [0.45, pose([31, 12, -27], [112, 8, 86], [14, 108, 80], [-50, 80], [116, 10])],
    [0.5, pose([31, 12, -27], [100, 4, 80], [70, 132, 100], [-42, 82], [108, 14])],
    [0.55, pose([25, 9, -20], [72, 2, 68], [106, 122, 96], [-10, 88], [58, 42])],
    [0.605, pose([14, 5, -11], [22, 5, 66], [102, 104, 88], [32, 96], [-26, 80])],
    [0.655, pose([12, 4, -9], [0, 12, 96], [90, 94, 86], [42, 102], [-48, 82])],
    [0.71, pose([11, 4, -9], [-24, 8, 58], [73, 64, 86], [36, 100], [-48, 82])],
    [0.755, pose([10, 3, -8], [-16, 58, 42], [54, 32, 86], [30, 99], [-44, 82])],
    [0.797, pose([9, 3, -7], [2, 108, 50], [33, 14, 73], [24, 98], [-36, 84])],
    [0.852, pose([9, 3, -7], [40, 120, 70], [12, 30, 106], [0, 92], [-12, 86])],
    [0.907, pose([9, 3, -7], [73, 84, 84], [-22, 12, 62], [-44, 84], [36, 100])],
    [0.955, pose([8, 3, -6], [56, 48, 86], [-19, 52, 42], [-56, 80], [42, 104])],
    [1, pose([8, 3, -6], [30, 14, 74], [3, 110, 50], [-46, 80], [30, 100])],
  ].map(([at, p]): At => [at as number, other(p as Partial<Pose3>)]),
  holds: [
    ['F', 0, 0.11],
    ['N', 0.215, 0.326],
    ['F', 0.605, 0.71],
    ['N', 0.797, 0.907],
  ],
  flies: [
    { go: 204, rise: 14 },
    { go: 504, rise: 74 },
    { go: 138, rise: 12 },
    { go: 152, rise: 12 },
  ],
};

/** Down on one knee behind the line, a look along the lane, and quiet again. */
export const onYourMarks: Movement = (() => {
  const down = pose([62, 14, 14], [127, 126, 112], [63, 100, 104], [76, 3], [82, 3]);
  return {
    takes: 5,
    poses: [
      [0, down],
      [0.22, { ...down, turn: 63, bend: 11, head: -14 }],
      [0.42, { ...down, turn: 64, bend: 10, head: -20 }],
      [0.6, { ...down, turn: 61, bend: 17, head: 18 }],
      [0.8, { ...down, turn: 63, bend: 13, head: 12 }],
      [1, down],
    ],
    holds: [
      ['H', 0, 1],
      ['N', 0, 1],
      ['F', 0, 1],
    ],
  };
})();

/** The flags stream behind, and beat twice in every stride. */
const streams = (n: number) => (p: number) =>
  66 + 9 * Math.sin(p * n * 4 * Math.PI + 0.7) + 4 * Math.sin(p * n * 2 * Math.PI);
/** The near arm keeps the ball close, the other one swings. */
export const flagballRun = withFlags(
  strides(1, OPEN, [
    [0, tucked({ armN: -12, elbowN: 98 })],
    [0.3, tucked({ armN: 2, elbowN: 102 })],
    [0.5, tucked({ armN: 4, elbowN: 102 })],
    [0.8, tucked({ armN: -10, elbowN: 98 })],
    [1, tucked({ armN: -12, elbowN: 98 })],
  ]),
  true,
  streams(1),
);

/** 1 at a place on the way, and nothing far from it. */
const about = (p: number, at: number, wide: number) => Math.exp(-(((p - at) / wide) ** 2));
const tuckedAll = (poses: readonly At[]): At[] => poses.map(([at, p]) => [at, tucked(p)]);

/** A cut: the near foot is planted far in front, they sit down over it, and are off again, low. */
export const flagballCut = withFlags(
  {
    poses: tuckedAll([
      [0, pose([10, 4, -8], [42, 18, 80], [-6, 104, 44], [-12, 98], [36, 102])],
      [0.08, pose([-3, 7, 2], [47, 48, 94], [18, 102, 60], [-4, 104], [54, 70])],
      [0.17, pose([0, 14, -4], [36, 74, 124], [48, 106, 76], [2, 110], [66, 40])],
      [0.25, pose([13, 9, -12], [6, 54, 119], [64, 96, 80], [2, 106], [34, 62])],
      [0.32, pose([20, 4, -16], [-18, 12, 58], [73, 74, 84], [-4, 100], [-18, 84])],
      [0.4, pose([20, 4, -16], [-14, 50, 42], [62, 44, 86], [-8, 98], [-44, 84])],
      [0.48, pose([18, 5, -14], [4, 100, 50], [44, 26, 84], [-10, 98], [-54, 82])],
      [0.56, pose([17, 6, -13], [30, 116, 64], [32, 48, 116], [-6, 100], [-34, 84])],
      [0.66, pose([16, 5, -12], [56, 106, 80], [9, 42, 118], [-4, 100], [0, 92])],
      [0.77, pose([15, 4, -12], [76, 86, 86], [-21, 10, 58], [-2, 100], [28, 100])],
      [0.89, pose([12, 4, -10], [62, 42, 88], [-22, 54, 38], [-8, 98], [38, 104])],
      [1, pose([10, 4, -8], [40, 18, 80], [-8, 104, 44], [-12, 98], [36, 102])],
    ]),
    holds: [
      ['N', 0, 0.32],
      ['F', 0.48, 0.77],
    ],
    flies: [
      { go: 125, rise: 10 },
      { go: 240, rise: 16 },
    ],
  },
  false,
  (p) => 62 - 44 * about(p, 0.16, 0.1) + 20 * about(p, 0.36, 0.1),
);

/** Right round, low and close, so that whoever reaches for the flags gets nothing. */
export const flagballSpin = withFlags(
  {
    poses: [
      ...tuckedAll([
        [0, pose([10, 4, -8], [40, 18, 80], [-8, 104, 44], [-12, 98], [36, 102])],
        [0.1, pose([10, 6, -8], [27, 44, 112], [18, 112, 60], [-8, 102], [34, 106])],
        [0.2, pose([8, 8, -6], [6, 44, 118], [40, 100, 76], [-2, 108], [38, 112])],
        [0.28, pose([6, 8, -4], [-14, 18, 66], [40, 80, 84], [0, 110], [40, 114])],
        [0.35, pose([5, 9, -2], [6, 64, 60], [8, 50, 88], [0, 110], [40, 114])],
        [0.44, pose([4, 10, 0], [26, 84, 66], [-12, 26, 108], [0, 110], [40, 114])],
        [0.55, pose([4, 10, -2], [34, 94, 76], [6, 50, 120], [0, 110], [38, 112])],
        [0.64, pose([8, 7, -6], [48, 96, 82], [6, 44, 118], [-4, 106], [34, 108])],
        [0.7, pose([12, 5, -10], [62, 90, 84], [-16, 14, 62], [-6, 102], [30, 104])],
        [0.85, pose([12, 4, -10], [62, 46, 88], [-22, 56, 40], [-8, 98], [38, 104])],
        [1, pose([10, 4, -8], [40, 18, 80], [-8, 104, 44], [-12, 98], [36, 102])],
      ]),
      [0, { spin: 0 }],
      [0.1, { spin: 0.02 }],
      [0.28, { spin: 0.2 }],
      [0.44, { spin: 0.46 }],
      [0.55, { spin: 0.66 }],
      [0.7, { spin: 0.93 }],
      [0.8, { spin: 1 }],
      [1, { spin: 1 }],
    ],
    holds: [
      ['N', 0, 0.28],
      ['F', 0.44, 0.7],
    ],
    flies: [
      { go: 190, rise: 12 },
      { go: 260, rise: 16 },
    ],
  },
  false,
  (p) => 66 + 34 * Math.sin(Math.min(1, Math.max(0, (p - 0.12) / 0.7)) * Math.PI * 2),
);

/** A long pass to nobody but themselves: up it goes, they look after it, and take it out of the air. */
export const flagballPass = withFlags(
  thrown(
    strides(3, OPEN, [
      [0, { ...tucked({ armN: -12, elbowN: 98 }), armF: 36, elbowF: 102, head: -8 }],
      [0.05, { ...tucked({ armN: 20, elbowN: 104 }), armF: 24, elbowF: 104 }],
      [0.09, { armN: 96, elbowN: 118, tool: 20, armF: 70, elbowF: 70, head: -14 }],
      [0.13, { armN: 148, elbowN: 112, tool: 96, armF: 96, elbowF: 30, head: -20 }],
      [0.17, { armN: 158, elbowN: 70, tool: 122, armF: 60, elbowF: 60 }],
      [0.2, { armN: 140, elbowN: 14, tool: 140, armF: 10, elbowF: 84, head: -28 }],
      [0.26, { armN: 64, elbowN: 26, armF: -40, elbowF: 84, head: -32 }],
      [0.34, { armN: -20, elbowN: 82, armF: 8, elbowF: 94 }],
      [0.39, { armN: -36, elbowN: 82, armF: 34, elbowF: 100, head: -34 }],
      [0.46, { armN: 14, elbowN: 92, armF: -24, elbowF: 88, head: -30 }],
      [0.53, { armN: 92, elbowN: 52, armF: 84, elbowF: 58, head: -28 }],
      [0.6, { armN: 134, elbowN: 22, tool: 60, armF: 138, elbowF: 24, head: -24 }],
      [0.66, { armN: 118, elbowN: 48, tool: 30, armF: 122, elbowF: 50, head: -14 }],
      [0.74, { armN: 40, elbowN: 98, tool: -42, armF: 52, elbowF: 100, head: 2 }],
      [0.85, { ...tucked({ armN: -4, elbowN: 104 }), armF: 30, elbowF: 108, head: 0 }],
      [0.94, { ...tucked({ armN: -10, elbowN: 100 }), armF: 34, elbowF: 104, head: -7 }],
      [1, { ...tucked({ armN: -12, elbowN: 98 }), armF: 36, elbowF: 102, head: -8 }],
    ]),
    true,
    { from: 0.19, to: 0.6, high: 230, nose: true, back: 70 },
  ),
  true,
  streams(3),
);

/** Waiting: the ball goes up from one hand and comes down into it. */
export const flagballToss = (() => {
  const still = pose([4, 5, -5], [16, 14, 92], [-10, 10, 114], [-4, 100], [16, 60]);
  const low = pose([5, 7, -6], [22, 26, 98], [-2, 24, 119], [10, 70], [12, 56]);
  const m = withFlags(
    {
      takes: 3.4,
      poses: [
        [0, tucked(still)],
        [0.14, { ...still, armN: 24, elbowN: 80, tool: 78, head: 2 }],
        [0.24, { ...low, tool: 76 }],
        [0.31, { ...still, armN: 52, elbowN: 74, tool: 104, head: -14, turn: 2, bend: 1 }],
        [0.4, { armN: 40, elbowN: 76, head: -30 }],
        [0.5, { armN: 46, elbowN: 74, head: -24 }],
        [0.56, { ...still, armN: 44, elbowN: 74, tool: 98, head: -10 }],
        [0.63, { ...low, armN: 14, elbowN: 72, tool: 74, head: 4 }],
        [0.74, { ...still, armN: 20, elbowN: 90, tool: 30, head: 4 }],
        [0.86, tucked(still)],
        [1, tucked(still)],
      ],
      holds: [
        ['N', 0, 1],
        ['F', 0, 1],
      ],
    },
    true,
    (p) => 7 + 5 * Math.sin(p * 4 * Math.PI),
  );
  return thrown(m, true, { from: 0.315, to: 0.555, high: 170, nose: false });
})();

const RAD = Math.PI / 180;
/** The head of a field hockey stick, where it lies on the ground, from the near hand that holds it further up. */
const HEAD = [25, 226] as const;
/** So far down from its top the near hand holds it: the far hand is up there. */
const TOP = -84;
/** From the head of the stick to the middle of a ball that lies at it, and how high that is. */
const AT_STICK = 47;
const BALL_UP = 18;

/** The same place, seen from the hand, when the stick points `ahead` degrees forward from hanging. */
const turnedBy = ([x, y]: readonly [number, number], ahead: number) => ({
  x: x * Math.cos(ahead * RAD) + y * Math.sin(ahead * RAD),
  y: y * Math.cos(ahead * RAD) - x * Math.sin(ahead * RAD),
});
/**
 * One moment of what they do with the stick: `toolX` and `toolY` are where the near hand is, on from the hips and up from
 * the ground, and `tool` how far forward from hanging the stick points. `played` works out the arms.
 */
type Play = Partial<Pose3>;
/** The head of the stick is there, so far ahead and off the ground. */
const headAt = (x: number, up: number, ahead: number): Play => {
  const d = turnedBy(HEAD, ahead);
  return { toolX: x - d.x, toolY: up + 10 + d.y, tool: ahead };
};
const handAt = (x: number, up: number, ahead: number): Play => ({
  toolX: x,
  toolY: up,
  tool: ahead,
});
/** The ball rolls or flies there, by itself. */
const ballAt = (x: number, up = 0): Play => ({ ballX: x, ballY: BALL_UP + up, ballHeld: 0 });
/** It is off the stick, but so near that it goes wherever they go. */
const ballBy = (x: number, up = 0): Play => ({ ...ballAt(x, up), ballHeld: 1 });
/** The ball is at the head of the stick, and goes along with it. */
const onStick = (x: number, up: number, ahead: number): Play => ({
  ...headAt(x, up, ahead),
  ballX: x + AT_STICK,
  ballY: BALL_UP + up,
  ballHeld: 1,
});

/** How a limb of two bones gets so far on and down: how far forward its first bone points, and how bent it is. */
const reach = (
  x: number,
  down: number,
  upper: number,
  lower: number,
): [ahead: number, bent: number] => {
  const far = Math.min(Math.hypot(x, down), (upper + lower) * 0.9995);
  const corner = (a: number, b: number, c: number) =>
    Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - c * c) / (2 * a * b)))) / RAD;
  return [Math.atan2(x, down) / RAD - corner(upper, far, lower), 180 - corner(upper, lower, far)];
};
/** The arms of somebody whose hips are so high up, with the stick where `play` has it. */
const armsTo = (p: Pose3, hips: number, play: Pose3): Partial<Pose3> => {
  const back = p.turn + p.bend;
  const x =
    play.toolX - Math.sin(p.turn * RAD) * BONES.hips - Math.sin(back * RAD) * (BONES.chest - 12);
  const y =
    hips +
    Math.cos(p.turn * RAD) * BONES.hips +
    Math.cos(back * RAD) * (BONES.chest - 12) -
    play.toolY;
  const [ahead, elbowN] = reach(x, y, BONES.arm, BONES.forearm + BONES.hand * 0.5);
  return {
    armN: back + ahead,
    elbowN,
    tool: back + play.tool,
    grip: play.grip,
    gripAt: TOP,
    ballX: play.ballX,
    ballY: play.ballY,
    ballTurn: play.ballTurn,
    ballHeld: play.ballHeld,
  };
};
/** The arms and the ball do as `plays` says, while the rest goes on as it is. */
const played = (
  m: Movement,
  over: boolean,
  plays: readonly (readonly [at: number, play: Play])[],
): Movement => {
  const all = moving(m, over);
  const told = moving(
    {
      poses: plays.map(([at, q], i) => [at, i ? q : { grip: 1, ballTurn: 0, ...q }]),
      holds: [['N', 0, 1]],
    },
    over,
  );
  const n = Math.max(32, Math.round(all.go / 36));
  const arms = Array.from({ length: n + 1 }, (_, i): At => {
    const p = i / n;
    return [p, armsTo(all.poseAt(p), -all.hipsAt(p).y, told.poseAt(p))];
  });
  return { ...m, poses: [...m.poses, ...arms] };
};
const plays = (p: Partial<Pose3>, play: Play): Partial<Pose3> => {
  const all = { ...UPRIGHT, ...p };
  return { ...p, ...armsTo(all, -standing(all), { ...UPRIGHT, grip: 1, ...play }) };
};

/** Low over the stick, eyes on the ball. */
const LOW: Gait = {
  half: OPEN.half.map(([at, p]): At => {
    const { armN: _n, elbowN: _e, armF: _f, elbowF: _g, ...legs } = { ...UPRIGHT, ...p };
    return [
      at,
      {
        turn: legs.turn + 24,
        bend: legs.bend + 13,
        head: legs.head - 30,
        hipN: legs.hipN + 30,
        kneeN: legs.kneeN + 12,
        ankleN: legs.ankleN + 6,
        hipF: legs.hipF + 30,
        kneeF: legs.kneeF + 12,
        ankleF: legs.ankleF + 6,
      },
    ];
  }),
  down: OPEN.down,
  go: 236,
  rise: 12,
};
/** The ball rolls as they go: that is so many whole turns. */
const rolls = (turns: number): Play => ({ ballTurn: 360 * turns });

/** The ball runs a little ahead at every touch, and the stick is there again. */
export const stickRun = played(strides(1, LOW), true, [
  [0, onStick(263, 0, 42)],
  [0.14, { ...headAt(279, 2, 45), ...ballBy(337) }],
  [0.3, { ...headAt(257, 12, 42), ...ballBy(341) }],
  [0.5, { ...headAt(253, 6, 41), ...ballBy(323) }],
  [0.72, { ...headAt(251, 0, 40), ...ballBy(303) }],
  [0.88, onStick(257, 0, 41)],
  [1, { ...onStick(263, 0, 42), ...rolls(2) }],
]);

/** The ball is scooped up over somebody's stick, and theirs goes over after it. */
export const stickJink = played(strides(2, LOW, []), true, [
  [0, onStick(263, 0, 42)],
  [0.1, onStick(239, 0, 35)],
  [0.18, onStick(246, 0, 36)],
  [0.26, { ...headAt(271, 26, 43), ...ballBy(329, 40) }],
  [0.34, { ...headAt(292, 66, 57), ...ballBy(347, 98) }],
  [0.43, { ...headAt(286, 78, 60), ...ballBy(361, 124) }],
  [0.52, { ...headAt(280, 64, 57), ...ballBy(367, 98) }],
  [0.61, { ...headAt(267, 34, 47), ...ballBy(363, 28) }],
  [0.655, { ...headAt(263, 22, 45), ...ballBy(357, 0) }],
  [0.71, { ...headAt(259, 10, 43), ...ballBy(347, 13) }],
  [0.77, { ...headAt(257, 4, 42), ...ballBy(331, 0) }],
  [0.88, onStick(257, 0, 41)],
  [1, { ...onStick(263, 0, 42), ...rolls(3) }],
]);

/** A push into the open and after it: the ball is drawn back, sent on its way, run down and taken along. */
export const stickPush = played(strides(3, LOW, []), true, [
  [0, onStick(263, 0, 42)],
  [0.07, onStick(210, 0, 32)],
  [0.13, onStick(186, 0, 27)],
  [0.18, onStick(224, 0, 34)],
  [0.225, onStick(287, 2, 47)],
  [0.25, { ...headAt(318, 12, 62), ...ballAt(420) }],
  [0.3, { ...headAt(316, 54, 74), ...ballAt(590) }],
  [0.38, { ...headAt(290, 74, 70), ...ballAt(746) }],
  [0.48, { ...headAt(270, 62, 60), ...ballAt(800) }],
  [0.58, { ...headAt(276, 66, 62), ...ballAt(742) }],
  [0.68, { ...headAt(274, 56, 59), ...ballAt(612) }],
  [0.78, { ...headAt(292, 24, 56), ...ballAt(462) }],
  [0.86, { ...headAt(285, 4, 48), ...ballAt(356) }],
  [0.91, onStick(271, 0, 44)],
  [1, { ...onStick(263, 0, 42), ...rolls(6) }],
]);

/** Where the ball lies in the net, as the picture of the goal has it, for somebody who has come to rest before it. */
const NET = [324, -49] as const;
/** The last thing they do: they draw the stick back on the run, hit, and the ball is in before they are there. */
export const stickShot = (() => {
  const m = strides(2, LOW, []);
  const all = moving(m);
  const inNet = (p: number) => ballAt(all.go + NET[0] - all.hipsAt(p).x, NET[1]);
  return played(m, false, [
    [0, onStick(263, 0, 42)],
    [0.06, { ...handAt(118, 212, 20), ...ballAt(306) }],
    [0.13, { ...handAt(56, 236, -50), ...ballAt(296) }],
    [0.19, { ...handAt(18, 236, -104), ...ballAt(286) }],
    [0.235, { ...handAt(26, 234, -92), ...ballAt(280) }],
    [0.275, { ...handAt(92, 234, -12), ...ballAt(274) }],
    [0.295, { ...handAt(124, 210, 25), ...ballAt(274) }],
    [0.32, { ...handAt(150, 202, 66), ...ballAt(420) }],
    [0.36, { ...handAt(164, 232, 112) }],
    [0.42, { ...handAt(150, 286, 146), ...ballAt(1010) }],
    [0.5, inNet(0.5)],
    [0.54, { ...handAt(134, 292, 150), ...inNet(0.54) }],
    [0.7, { ...handAt(140, 262, 124), ...inNet(0.7) }],
    [0.85, { ...handAt(134, 240, 100), ...inNet(0.85) }],
    [1, { ...handAt(134, 236, 96), ...inNet(1), ...rolls(6) }],
  ]);
})();

/** Waiting: the ball is kept up on the stick, now higher and now lower. */
export const stickKeepUps = (() => {
  const still = pose([13, 13, -4], [42, 36, 97], [-1, 16, 120], [0, 0], [0, 0]);
  const low = pose([15, 14, -2], [48, 46, 103], [2, 21, 124], [0, 0], [0, 0]);
  const legs = (p: Partial<Pose3>, head: number): Partial<Pose3> => {
    const { armN: _n, elbowN: _e, armF: _f, elbowF: _g, ...rest } = p;
    return { ...rest, head };
  };
  /** The stick lies almost level, with its head by the ball. */
  const hold = (up: number, ahead: number) => handAt(96, up, ahead);
  const lies = 246;
  const [first, second, third] = [128, 70, 96];
  const flies = (from: number, to: number, high: number) =>
    [0.25, 0.5, 0.75].map((u): readonly [number, Play] => [
      from + (to - from) * u,
      { ballX: 262, ballY: lies + 4 * high * u * (1 - u) },
    ]);
  return played(
    {
      takes: 2.7,
      poses: [
        [0, legs(low, 4)],
        [0.2, legs(still, -14)],
        [0.4, legs(low, 4)],
        [0.54, legs(still, -4)],
        [0.68, legs(low, 4)],
        [0.84, legs(still, -8)],
        [1, legs(low, 4)],
      ],
      holds: [
        ['N', 0, 1],
        ['F', 0, 1],
      ],
    },
    true,
    [
      [0, { ...hold(206, 86), ballX: 262, ballY: lies, ballHeld: 1 }],
      [0.05, hold(216, 94)],
      ...flies(0, 0.4, first).slice(0, 1),
      [0.2, { ...hold(208, 86), ballX: 262, ballY: lies + first }],
      ...flies(0, 0.4, first).slice(2),
      [0.36, hold(206, 84)],
      [0.4, { ...hold(206, 86), ballX: 262, ballY: lies }],
      [0.45, hold(213, 92)],
      ...flies(0.4, 0.68, second),
      [0.64, hold(206, 84)],
      [0.68, { ...hold(206, 86), ballX: 262, ballY: lies }],
      [0.73, hold(214, 93)],
      ...flies(0.68, 1, third),
      [0.96, hold(206, 84)],
      [1, { ...hold(206, 86), ballX: 262, ballY: lies, ballTurn: 360, ballHeld: 1 }],
    ],
  );
})();

/** From the hand on the valves of a trumpet to its mouthpiece, and from the neck to the lips, as they are drawn. */
const [MOUTHPIECE, LIPS] = [
  [15.5, -62],
  [35, -55],
] as const;
/** The horn at the lips, pointing `ahead` degrees forward from hanging: 90 is level. Both hands are on it. */
const blowing = (p: Partial<Pose3>, hips: number, ahead: number): Partial<Pose3> => {
  const all = { ...UPRIGHT, ...p };
  const back = all.turn + all.bend;
  const face = (back + all.head) * RAD;
  const horn = turnedBy(MOUTHPIECE, ahead);
  const x =
    Math.sin(all.turn * RAD) * BONES.hips +
    Math.sin(back * RAD) * BONES.chest +
    LIPS[0] * Math.cos(face) -
    LIPS[1] * Math.sin(face);
  const up =
    hips +
    Math.cos(all.turn * RAD) * BONES.hips +
    Math.cos(back * RAD) * BONES.chest -
    LIPS[0] * Math.sin(face) -
    LIPS[1] * Math.cos(face);
  const { armN, elbowN, tool } = armsTo(all, hips, {
    ...UPRIGHT,
    ...handAt(x - horn.x, up + horn.y, ahead),
  });
  return { ...p, armN, elbowN, tool, grip: 1, gripAt: 6 } as Partial<Pose3>;
};

/** So far one roll step goes: eight of them to five yards, for somebody this tall. */
const STEP = 178;
/** So far before the hips a heel comes down. */
const AHEAD = 80;
/** From the ankle to the ball of the foot, and the ankle off the ground when the foot is flat. */
const [TO_BALL, SOLE] = [BONES.foot * 0.72, 11];
/** A foot, by its ankle: how far before the hips, how high off the ground, and how far its toes point down. */
type Foot = readonly [x: number, up: number, toes: number];
/** A leg to that foot, for hips so high up. */
const legTo = ([x, up, toes]: Foot, hips: number, turn: number) => {
  const [thigh, bent] = reach(x, hips - SOLE - up, BONES.thigh, BONES.shin);
  // A knee bends the other way than an elbow.
  const [hip, knee] = [2 * (Math.atan2(x, hips - SOLE - up) / RAD) - thigh, bent];
  return [turn + hip, knee, 90 + knee - hip - toes] as const;
};
/**
 * The near foot through a roll step, from its heel coming down, toes up and leg straight: it rolls out flat, stays while
 * the body goes over it, rolls up on to its ball, and is carried low and close to the next heel.
 */
const rollsAt = (p: number): Foot => {
  const heel = AHEAD - 2 * STEP * p;
  if (p <= 0.1) return [heel, 0, -30 * (1 - p / 0.1) ** 1.5];
  if (p <= 0.32) return [heel, 0, 0];
  if (p <= 0.6) {
    const up = ((p - 0.32) / 0.28) ** 1.7 * 50;
    return [heel + TO_BALL * (1 - Math.cos(up * RAD)), TO_BALL * Math.sin(up * RAD), up];
  }
  const from = rollsAt(0.6);
  const u = (p - 0.6) / 0.4;
  const smooth = u * u * (3 - 2 * u);
  // It leaves and comes as fast as the ground goes by, near enough.
  const x = from[0] + (AHEAD - from[0]) * smooth - 26 * Math.sin(u * Math.PI * 2) * (1 - u);
  return [
    x,
    from[1] * (1 - u) ** 2 + 9 * Math.sin(u * Math.PI),
    from[2] * (1 - u) ** 1.5 - 30 * u ** 2.2,
  ];
};
/** The horn is up, a little over level, and nothing above the belt moves. */
export const rollStep: Movement = {
  poses: Array.from({ length: 41 }, (_, i): At => {
    const p = i / 40;
    const hips = 219.5 - 6.5 * Math.cos(p * 4 * Math.PI);
    const [turn, bend, head] = [-1, 0, 0];
    const [hipN, kneeN, ankleN] = legTo(rollsAt(p), hips, turn);
    const [hipF, kneeF, ankleF] = legTo(rollsAt((p + 0.5) % 1), hips, turn);
    return [p, blowing({ turn, bend, head, hipN, kneeN, ankleN, hipF, kneeF, ankleF }, hips, 97)];
  }),
  holds: [
    ['F', 0, 0.11],
    ['N', 0.1, 0.61],
    ['F', 0.6, 1],
  ],
};

/** Stepping in place, the knee up to the belt and the toes down, and a flash of the horn on five and six. */
export const markTime: Movement = (() => {
  const straight = [0, 0, 90] as const;
  const high = [84, 96, 36] as const;
  const stands = 227;
  /** How far the horn is up by the count, and the body goes with it. */
  const horn = (count: number) => {
    const [up, down] = [(count - 3.75) / 0.5, (6.25 - count) / 0.6].map((u) =>
      Math.min(1, Math.max(0, u)),
    ) as [number, number];
    const much = Math.min(up * up * (3 - 2 * up), down * down * (3 - 2 * down));
    return { turn: -1 - 2 * much, bend: -5 * much, head: -9 * much, ahead: 97 + 33 * much };
  };
  const counts = 8;
  const each = 4;
  return {
    takes: 4.16,
    poses: Array.from({ length: counts * each + 1 }, (_, i): At => {
      const count = i / each;
      const { turn, bend, head, ahead } = horn(count);
      // Up for the first part of the count, and down on the next.
      const lifted = Math.sin(Math.PI * (count % 1)) ** 1.4;
      const legs = [straight, straight].map((leg, side) =>
        leg.map((v, j) =>
          Math.floor(count) % 2 === side && i < counts * each
            ? v + ((high[j] as number) - v) * lifted
            : v,
        ),
      ) as [[number, number, number], [number, number, number]];
      const [[hipF, kneeF, ankleF], [hipN, kneeN, ankleN]] = legs;
      return [
        count / counts,
        blowing(
          {
            turn,
            bend,
            head,
            hipN: hipN + turn,
            kneeN,
            ankleN,
            hipF: hipF + turn,
            kneeF,
            ankleF,
          },
          stands,
          ahead,
        ),
      ];
    }),
    holds: Array.from(
      { length: counts },
      (_, i) => [i % 2 ? 'F' : 'N', i / counts, (i + 1) / counts] as const,
    ),
  };
})();

export const stances = {
  /** At the start: easy, one foot a little in front. */
  raceReady: {
    ...pose([3, 3, -3], [9, 9, 93], [-9, 5, 107], [2, 24], [10, 30]),
  },
  /** Over the line with both arms up. */
  raceWon: {
    ...pose([-3, -9, -10], [8, 3, 86], [-7, 3, 97], [142, 14], [212, 26]),
  },
  /** In the blocks at "set": the hips up, the arms straight, the weight on the hands. */
  inTheBlocks: {
    ...pose([82, 26, 0], [118, 80, 88], [70, 46, 98], [105, 2], [111, 2]),
  },
  /** The ball under the near arm, one foot ahead, the flags hanging. */
  flagballReady: flagged(
    tucked(pose([4, 5, -5], [16, 14, 92], [-10, 10, 114], [-4, 100], [16, 60])),
  ),
  /** The ball up in the near hand, the other arm up too. */
  flagballWon: flagged({
    ...pose([-3, -9, -10], [8, 3, 86], [-7, 3, 97], [152, 18], [206, 30]),
    tool: 160,
  }),
  /** Low over the stick, the ball at it. */
  stickReady: plays(pose([30, 16, -38], [62, 50, 108], [18, 26, 126], [0, 0], [0, 0]), {
    ...onStick(266, 0, 42),
  }),
  /** The stick up in the near hand, the other fist up too, and the ball in the net. */
  stickWon: {
    ...pose([-3, -9, -10], [8, 3, 86], [-7, 3, 97], [122, 32], [206, 30]),
    tool: 150,
    ballX: NET[0],
    ballY: BALL_UP + NET[1],
  },
  /** At attention, the horn up. */
  hornUp: blowing(pose([-1, 0, 0], [-1, 0, 90], [-1, 0, 90], [0, 0], [0, 0]), 227, 97),
  /** The last note: they lean back, and the bell is up over everybody. */
  hornFlash: blowing(pose([-4, -8, -12], [-1, 0, 87], [-7, 0, 93], [0, 0], [0, 0]), 227, 134),
};
