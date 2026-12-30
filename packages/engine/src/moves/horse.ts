/**
 * How a horse goes. It isn't said joint by joint: a gait is where its back is all the way, when each hoof is down and
 * where, and how a leg is brought forward again. The rest of every leg follows from that (`horse.ts`), so that what is
 * on the ground carries the horse over it. The footfalls are those that are measured in horses:
 *
 * - canter, three beats: the outer hind; the inner hind and the outer fore together, a quarter of a stride later; the
 *   inner fore, at half of it; and then a moment in the air.
 * - gallop, four beats: the pair of the canter comes apart, hind before fore. The air is a third of the stride, and it
 *   is gathered in it, all four legs under it; stretched it is on the ground.
 */
import { type Movement, type Moving, moving, type Point, through } from '../body.ts';
import {
  HOOVES,
  HORSE,
  HORSE_HIGH,
  type Hoof,
  type Horse,
  type HorsePose,
  horseOf,
  legPose,
  printOf,
  reachWith,
} from '../horse.ts';
import { smoothstep } from '../math.ts';

/** The back, the neck and the hair at one moment, and where the middle of the barrel is. */
type Back = Point & Partial<HorsePose>;
/** A leg's four joints, from the top. */
type Leg = readonly [number, number, number, number];
/** How a leg goes through the air: its joints at shares of the way. */
type Swing = readonly (readonly [at: number, joints: Leg])[];
/** A hoof is down from `on` until `off`, in its print at `x`. */
interface Step {
  on: number;
  off: number;
  x: number;
  /** While it is down it is drawn along the ground so far. */
  glides?: number;
  /** How far over its toe it goes before it leaves, how far on its heel it comes down, and how far it is tipped all along. */
  rolls?: number;
  heel?: number;
  tipped?: number;
  /** How the leg is brought to its next step, if not as it always is in this gait. */
  brings?: Swing;
}
interface Score {
  go: number;
  takes?: number;
  over?: boolean;
  sets?: boolean;
  stops?: boolean;
  back: (p: number) => Back;
  steps: Record<Hoof, readonly Step[]>;
  fore: Swing;
  hind: Swing;
  /** The gait it comes from or goes on in, at the moment when the first hoof of a stride comes down. */
  before?: Gait;
  after?: Gait;
}
interface Gait {
  score: Score;
  movement: Movement<Horse>;
  legAt(by: Hoof, p: number): number[];
}

/** A hoof that lies flat points so. */
const FLAT = 142;
const LEG = {
  fore: ['arm', 'elbow', 'knee', 'foreHoof'],
  hind: ['hip', 'stifle', 'hock', 'hindHoof'],
} as const;
const endOf = (by: Hoof) => (by.startsWith('fore') ? 'fore' : 'hind');
const jointsOf = (by: Hoof) => LEG[endOf(by)].map((j) => `${j}${by.slice(-1)}` as keyof HorsePose);

/** So finely a movement is told. */
const TOLD = 72;
/** Of the gait before and after so much is looked at, so that a leg goes on as it went. */
const JOINS = [0, 0.03, 0.06] as const;

/** Works a gait out: every leg from where its hoof is, or from how it is brought forward. */
function played(score: Score): Gait {
  const { go, over = false, back, steps, before, after } = score;
  const at = (p: number): Back => {
    if (!over || (p >= 0 && p <= 1)) return back(p);
    const n = Math.floor(p);
    const b = back(p - n);
    return { ...b, x: b.x + n * go };
  };
  const poseOf = (p: number): HorsePose => {
    const { x: _, y: __, ...said } = at(p);
    return { ...HORSE.upright, ...said };
  };
  /** The joints of a leg that stands in its print. */
  const down = (by: Hoof, s: Step, rounds: number, p: number): number[] => {
    const u = (p - s.on - rounds) / Math.max(s.off - s.on, 1e-6);
    const pose = poseOf(p);
    const b = horseOf(pose, at(p));
    const { rolls = 48, heel = 9, tipped = 0, glides = 0 } = s;
    const deg =
      FLAT + tipped - heel * (1 - smoothstep(0, 0.16, u)) + rolls * smoothstep(0.7, 1.04, u);
    b[`${endOf(by)}Hoof${by.slice(-1) as 'N' | 'F'}`].deg = deg;
    const sole = printOf(deg);
    reachWith(b, by, { x: s.x + rounds * go + glides * u - sole.x, y: -sole.y });
    const now = legPose(b, by, pose);
    return jointsOf(by).map((j) => now[j] as number);
  };
  const tracks = Object.fromEntries(
    HOOVES.map((by) => {
      const told: [number, readonly number[]][] = [];
      const all = (over ? [-1, 0, 1] : [0]).flatMap((n) => steps[by].map((s) => ({ s, n })));
      const swings = (from: number, to: number, swing: Swing) => {
        for (const [u, leg] of swing) {
          const p = from + (to - from) * u;
          if (to - from > 1e-6 && (over || (p > 0 && p < 1))) told.push([p, leg]);
        }
      };
      const first = all[0]?.s as Step;
      if (before && first.on > 0) {
        const share = before.score.go / go;
        const was = before.score.steps[by].at(-1) as Step;
        for (const p of [...JOINS].reverse()) told.push([-p * share, before.legAt(by, 1 - p)]);
        swings((was.off - 1) * share, first.on, score[endOf(by)]);
      }
      for (const [i, { s, n }] of all.entries()) {
        const long = s.off - s.on;
        const many = Math.max(4, Math.ceil(long * TOLD));
        for (let k = 0; k <= many; k++) {
          const p = s.on + n + (long * k) / many;
          told.push([p, down(by, s, n, p)]);
        }
        const next = all[i + 1];
        const swing = s.brings ?? score[endOf(by)];
        if (next) swings(s.off + n, next.s.on + next.n, swing);
        else if (after && s.off < 1) {
          const share = after.score.go / go;
          swings(s.off, 1 + (after.score.steps[by][0] as Step).on * share, swing);
          for (const p of JOINS) told.push([1 + p * share, after.legAt(by, p)]);
        }
      }
      const ats = told.map(([p]) => p);
      return [
        by,
        [0, 1, 2, 3].map((j) =>
          through(
            ats,
            told.map(([, v]) => v[j] as number),
          ),
        ),
      ];
    }),
  ) as Record<Hoof, ((p: number) => number)[]>;
  const legAt = (by: Hoof, p: number) => tracks[by].map((j) => j(p));
  const poses = Array.from({ length: TOLD + 1 }, (_, i) => {
    const p = i / TOLD;
    const pose = poseOf(p);
    for (const by of HOOVES) {
      const leg = legAt(by, p);
      jointsOf(by).forEach((j, k) => {
        pose[j] = leg[k] as number;
      });
    }
    return [p, pose] as const;
  });
  const path = Array.from({ length: TOLD * 2 + 1 }, (_, i) => {
    const { x, y } = at(i / (TOLD * 2));
    return { x, y };
  });
  const { takes, sets, stops } = score;
  return {
    score,
    legAt,
    movement: {
      poses,
      path,
      holds: HOOVES.flatMap((by) =>
        steps[by].map(({ on, off, glides }) => [by, on, off, glides ?? 0] as const),
      ),
      ...(takes ? { takes } : {}),
      ...(sets ? { sets } : {}),
      ...(stops ? { stops } : {}),
    },
  };
}

/** Up and down with the stride: at its most at `at`. */
const wave = (p: number, at: number, much: number) => much * Math.cos((p - at) * Math.PI * 2);
/** Once up, and down again. */
const bump = (p: number, from: number, up: number, down: number, to: number) =>
  smoothstep(from, up, p) - smoothstep(down, to, p);

/** Hair goes after whatever it grows on: every lock and every piece a little later than the one before. */
const hair = (p: number, mane: number, tail: number, much: number) => ({
  maneA: mane + wave(p, 0.05, much),
  maneB: mane - 2 + wave(p, 0.11, much * 1.1),
  maneC: mane - 5 + wave(p, 0.17, much * 1.2),
  maneD: mane - 9 + wave(p, 0.23, much * 1.2),
  tailA: tail + wave(p, 0.1, much * 0.8),
  tailB: -10 + wave(p, 0.26, much * 1.3),
  tailC: -4 + wave(p, 0.44, much * 2),
});

/** Where a hoof is put for a step from `on` until `off`: so far before its shoulder or its hip, at the middle of it. */
const under = (go: number, by: Hoof, on: number, off: number, ahead: number): Step => ({
  on,
  off,
  x: (go * (on + off)) / 2 + (by.startsWith('fore') ? 80 : -95) + ahead,
});

const REACHES: Swing = [
  [0.16, [-32, 30, 40, -14]],
  [0.42, [-12, 62, 104, -30]],
  [0.68, [8, 62, 64, 2]],
  [0.88, [22, 28, 10, 30]],
];
const STEPS_UNDER: Swing = [
  [0.1, [-20, 44, 36, -22]],
  [0.25, [-6, 78, 72, -28]],
  [0.48, [36, 106, 90, -14]],
  [0.74, [58, 84, 58, 14]],
  [0.92, [52, 54, 32, 36]],
];

const CANTER = 640;
const canterBack = (p: number): Back => ({
  x: p * CANTER,
  y: -HORSE_HIGH + 9 - wave(p, 0.9, 8),
  turn: -1 - wave(p, 0.06, 6),
  bend: 1 + wave(p, 0.94, 7),
  neck: 47 - wave(p, 0.02, 6),
  head: 84 + wave(p, 0.1, 4),
  ear: 4,
  ...hair(p, 34, 52, 9),
});
const canter = played({
  go: CANTER,
  over: true,
  back: canterBack,
  steps: {
    hindF: [under(CANTER, 'hindF', 0, 0.32, -16)],
    hindN: [under(CANTER, 'hindN', 0.24, 0.56, -14)],
    foreF: [under(CANTER, 'foreF', 0.25, 0.56, -14)],
    foreN: [under(CANTER, 'foreN', 0.49, 0.79, -14)],
  },
  fore: REACHES,
  hind: STEPS_UNDER,
});

const GALLOP = 1200;
const gallop = played({
  go: GALLOP,
  over: true,
  back: (p) => ({
    x: p * GALLOP,
    y: -HORSE_HIGH + 14 - wave(p, 0.86, 8),
    turn: -wave(p, 0.1, 5),
    bend: 3 + wave(p, 0.9, 10),
    neck: 58 - wave(p, 0.04, 6),
    head: 70 + wave(p, 0.12, 5),
    ear: -22,
    ...hair(p, 58, 72, 9),
  }),
  steps: {
    hindF: [under(GALLOP, 'hindF', 0, 0.195, -18)],
    hindN: [under(GALLOP, 'hindN', 0.12, 0.315, -16)],
    foreF: [under(GALLOP, 'foreF', 0.325, 0.515, -16)],
    foreN: [under(GALLOP, 'foreN', 0.48, 0.67, -16)],
  },
  fore: REACHES,
  hind: STEPS_UNDER,
});

/** Where its hooves are as it stands: a little apart, so that every leg is seen. */
const STOOD: Record<Hoof, number> = { hindF: -106, hindN: -80, foreF: 70, foreN: 91 };
const HAIR = {
  maneA: 14,
  maneB: 10,
  maneC: 8,
  maneD: 6,
  tailA: 22,
  tailB: -16,
  tailC: -6,
} as const;
const RESTS: Back = {
  x: 0,
  y: -HORSE_HIGH,
  turn: 0,
  bend: 0,
  neck: 42,
  head: 96,
  ear: 0,
  ...HAIR,
};

/** The back through moments that are said one by one; what isn't said at one is on its way from the one before to the next. */
function backs(
  go: number,
  ...said: readonly [x: number, back: Partial<Back>][]
): (p: number) => Back {
  const names = Object.keys(RESTS) as (keyof Back)[];
  const ways = names.map((j) => {
    const own = said.filter(([, b]) => b[j] !== undefined);
    return through(
      own.map(([x]) => x),
      own.map(([, b]) => b[j] as number),
    );
  });
  const over = go || 1;
  return (p) =>
    Object.fromEntries(
      names.map((j, i) => [j, (ways[i] as (x: number) => number)(p * over)]),
    ) as unknown as Back;
}
const told = (go: number, steps: Record<Hoof, readonly Step[]>): Record<Hoof, readonly Step[]> =>
  Object.fromEntries(
    HOOVES.map((by) => [by, steps[by].map((s) => ({ ...s, on: s.on / go, off: s.off / go }))]),
  ) as unknown as Record<Hoof, readonly Step[]>;

/** From standing: it sits down on its hind legs, the forehand comes up, and they push it into the canter. */
const SETS = 290;
const setOff = played({
  go: SETS,
  sets: true,
  back: backs(
    SETS,
    [0, RESTS],
    [40, { x: 34, y: -HORSE_HIGH + 7, turn: -4, bend: 5, neck: 36, head: 98 }],
    [
      125,
      { x: 122, y: -HORSE_HIGH + 4, turn: -13, bend: 0, neck: 39, head: 90, tailA: 34, tailB: -20 },
    ],
    [205, { x: 205, turn: -12, y: -HORSE_HIGH - 2, bend: 3 }],
    [SETS, { ...canterBack(0), x: SETS }],
  ),
  steps: told(SETS, {
    foreN: [{ on: 0, off: 38, x: STOOD.foreN, heel: 0, rolls: 30 }],
    foreF: [{ on: 0, off: 66, x: STOOD.foreF, heel: 0, rolls: 34 }],
    hindN: [{ on: 0, off: 140, x: STOOD.hindN, heel: 0 }],
    hindF: [{ on: 0, off: 122, x: STOOD.hindF, heel: 0 }],
  }),
  fore: REACHES,
  hind: STEPS_UNDER,
  after: canter,
});

/** Out of the canter: hind legs far under it, the fore legs against the ground, and one step more until it stands square. */
const HALTS = 340;
/** The last steps before it stands: picked up, and set down short. */
const SETS_DOWN: Swing = [
  [0.24, [-15, 62, 76, 0]],
  [0.6, [-5, 64, 66, 14]],
  [0.86, [-2, 32, 22, 30]],
];
const halt = played({
  go: HALTS,
  stops: true,
  back: backs(
    HALTS,
    [0, canterBack(0)],
    [80, { x: 80, turn: -9, y: -HORSE_HIGH + 13, bend: 9, neck: 38, head: 98 }],
    [
      170,
      { x: 172, turn: -3, y: -HORSE_HIGH + 9, bend: 4, neck: 44, head: 98, tailA: 34, maneA: 26 },
    ],
    [250, { x: 254, turn: 1.5, y: -HORSE_HIGH + 4, bend: 0, neck: 49, head: 92, tailB: -6 }],
    [HALTS, { ...RESTS, x: HALTS }],
  ),
  steps: told(HALTS, {
    hindF: [
      { on: 0, off: 130, x: -8 },
      { on: 222, off: HALTS, x: HALTS + STOOD.hindF, rolls: 0 },
    ],
    hindN: [
      { on: 62, off: 196, x: 42 },
      { on: 288, off: HALTS, x: HALTS + STOOD.hindN, rolls: 0 },
    ],
    foreF: [
      { on: 78, off: 226, x: 232, brings: SETS_DOWN },
      { on: 296, off: HALTS, x: HALTS + STOOD.foreF, rolls: 0 },
    ],
    foreN: [
      { on: 140, off: 262, x: 300, brings: SETS_DOWN },
      { on: 326, off: HALTS, x: HALTS + STOOD.foreN, rolls: 0 },
    ],
  }),
  fore: REACHES,
  hind: STEPS_UNDER,
  before: canter,
});

/**
 * Over a fence: a short stride with the neck low, the fore legs off the ground first, both hind legs together after them.
 * In the air the back is round and the neck goes forward and down, the knees are up and the hind legs folded behind;
 * it comes down on one fore leg, then the other, and canters on.
 */
const JUMP = 1400;
const OFF = 652;
const LANDS = 1150;
/** Where the middle of the fence is, from where the jump begins. */
export const HORSE_FENCE = (OFF + LANDS) / 2;
const flies = [0, 0.12, 0.26, 0.4, 0.5, 0.6, 0.74, 0.88, 1].map((u): [number, Partial<Back>] => [
  OFF + (LANDS - OFF) * u,
  { y: -HORSE_HIGH - 30 * (1 - u) + 4 * u - 4 * 74 * u * (1 - u) },
]);
const FOLDED: Swing = [
  [0.1, [-26, 48, 60, -16]],
  [0.28, [4, 78, 118, -36]],
  [0.55, [14, 80, 122, -40]],
  [0.78, [14, 62, 62, -4]],
  [0.93, [22, 26, 8, 30]],
];
const TRAILS: Swing = [
  [0.1, [-36, 26, 16, -26]],
  [0.27, [-34, 56, 54, -34]],
  [0.46, [-22, 92, 92, -42]],
  [0.66, [14, 96, 88, -24]],
  [0.86, [50, 74, 50, 16]],
];
const jump = played({
  go: JUMP,
  back: backs(
    JUMP,
    [0, canterBack(0)],
    [150, { x: 150, y: -HORSE_HIGH + 14, turn: 2, bend: 0, neck: 55, head: 76, ear: 14 }],
    [300, { x: 300, y: -HORSE_HIGH + 10, turn: -1, bend: -1, neck: 50, head: 80 }],
    [430, { x: 430, y: -HORSE_HIGH + 6, turn: -11, bend: 8, neck: 38, head: 92 }],
    [
      560,
      { x: 560, y: -HORSE_HIGH - 8, turn: -23, bend: 3, neck: 44, head: 84, tailA: 40, tailB: -16 },
    ],
    ...flies,
    [
      OFF,
      {
        x: OFF,
        turn: -26,
        bend: 0,
        neck: 53,
        head: 76,
        maneA: 40,
        maneB: 38,
        maneC: 34,
        maneD: 30,
      },
    ],
    [775, { turn: -15, bend: 11, neck: 66, head: 70 }],
    [905, { x: 905, turn: 0, bend: 18, neck: 74, head: 64, tailA: 66, tailB: -4, tailC: 6 }],
    [1030, { turn: 13, bend: 13, neck: 64, head: 72, maneA: 58, maneB: 60, maneC: 58, maneD: 52 }],
    [LANDS, { x: LANDS, turn: 17, bend: 4, neck: 50, head: 82, tailA: 84, tailB: 4, tailC: 12 }],
    [
      1260,
      { x: 1260, y: -HORSE_HIGH + 12, turn: 8, bend: -1, neck: 43, head: 88, maneA: 24, maneB: 20 },
    ],
    [JUMP, { ...canterBack(0), x: JUMP }],
  ),
  steps: told(JUMP, {
    hindF: [
      { on: 0, off: 185, x: -14 },
      { on: 424, off: 640, x: 428, brings: TRAILS },
    ],
    hindN: [
      { on: 96, off: 280, x: 80 },
      { on: 446, off: OFF, x: 452, brings: TRAILS },
    ],
    foreF: [
      { on: 132, off: 318, x: 282, brings: FOLDED },
      { on: LANDS, off: 1286, x: 1282 },
    ],
    foreN: [
      { on: 240, off: 408, x: 382, brings: FOLDED },
      { on: 1200, off: 1352, x: 1346 },
    ],
  }),
  fore: REACHES,
  hind: STEPS_UNDER,
  before: canter,
  after: canter,
});

/** Only a few steps: it walks them, each hoof twice, a hind one before the fore one on its side. */
const WALKS = 320;
const WALK_FORE: Swing = [
  [0.25, [-20, 30, 34, -14]],
  [0.55, [0, 42, 46, 0]],
  [0.84, [16, 24, 10, 26]],
];
const WALK_HIND: Swing = [
  [0.25, [6, 60, 46, 2]],
  [0.55, [30, 74, 52, 8]],
  [0.84, [40, 56, 33, 32]],
];
const steps2 = (at: number, by: Hoof): readonly Step[] => {
  const [a, b] = [at, at + 144];
  // It comes down before it, and at last where it stands.
  return [
    { on: 0, off: a - 32, x: STOOD[by], heel: 0, rolls: 34 },
    { on: a + 32, off: b - 32, x: STOOD[by] + a + 74, rolls: 40 },
    { on: b + 32, off: WALKS, x: STOOD[by] + WALKS, rolls: 0 },
  ];
};
const walks = played({
  go: WALKS,
  sets: true,
  stops: true,
  back: backs(
    WALKS,
    [0, RESTS],
    [36, { neck: 54, head: 88, turn: 0.8, tailA: 25, tailB: -20 }],
    [72, { neck: 48, head: 92, turn: -0.6, y: -HORSE_HIGH + 4, bend: 1.5 }],
    [108, { neck: 55, head: 87, turn: 0.8, tailA: 30, tailC: 6 }],
    [144, { neck: 48, head: 92, turn: -0.6, bend: -0.5 }],
    [180, { neck: 55, head: 87, turn: 0.8, y: -HORSE_HIGH + 4, tailB: -10 }],
    [216, { neck: 48, head: 92, turn: -0.6, bend: 1.5 }],
    [252, { neck: 53, head: 88, turn: 0.6, tailA: 27, tailC: -12 }],
    [WALKS, { ...RESTS, x: WALKS }],
  ),
  steps: told(WALKS, {
    hindN: steps2(35, 'hindN'),
    foreN: steps2(70, 'foreN'),
    hindF: steps2(105, 'hindF'),
    foreF: steps2(140, 'foreF'),
  }),
  fore: WALK_FORE,
  hind: WALK_HIND,
});

/** Nothing is asked of it: it breathes, an ear goes to whatever it hears, a hind leg rests, a hoof paws the ground. */
const WAITS = 13;
const LIFTS: Swing = [
  [0.3, [-4, 48, 74, -12]],
  [0.7, [14, 40, 44, 8]],
];
const STEPS_BACK: Swing = [[0.5, [24, 66, 48, 20]]];
const stood = { heel: 0, rolls: 0 } as const;
const waits = played({
  go: 0,
  over: true,
  takes: WAITS,
  back: (p) => {
    const breath = Math.sin(p * Math.PI * 2 * 3);
    // A story opens on about the first third of it, so that is where most of it happens.
    const rests = bump(p, 0.34, 0.41, 0.6, 0.67);
    const paws = bump(p, 0.12, 0.17, 0.25, 0.31) + bump(p, 0.7, 0.75, 0.88, 0.95);
    const looks = bump(p, 0.29, 0.35, 0.39, 0.46);
    const flicks =
      bump(p, 0.02, 0.027, 0.032, 0.045) +
      bump(p, 0.055, 0.062, 0.067, 0.08) +
      bump(p, 0.5, 0.507, 0.512, 0.525);
    const swish = bump(p, 0.03, 0.09, 0.15, 0.23) * Math.sin((p - 0.03) * 78);
    const late = bump(p, 0.045, 0.11, 0.17, 0.25) * Math.sin((p - 0.045) * 78);
    return {
      ...RESTS,
      x: rests * -7 - paws * 5,
      y: -HORSE_HIGH + breath * 0.7 + rests * 3,
      turn: rests * -1.3 - paws * 0.8,
      bend: breath * 0.7 + paws * 2,
      neck: 42 - breath * 0.9 + looks * 15 + rests * 6 + paws * 11,
      head: 96 + breath * 0.6 - looks * 4 + rests * 3 - paws * 2,
      ear: 6 - flicks * 58 - rests * 34 + looks * 10,
      maneA: 14 - looks * 4 + breath * 0.8,
      tailA: 22 + swish * 13,
      tailB: -16 + late * 20,
      tailC: -6 + late * 26,
    };
  },
  steps: {
    hindF: [{ on: 0, off: 1, x: STOOD.hindF, ...stood }],
    hindN: [
      { on: 0, off: 0.36, x: STOOD.hindN, ...stood, brings: STEPS_BACK },
      { on: 0.41, off: 0.62, x: STOOD.hindN + 16, ...stood, tipped: 34, brings: STEPS_BACK },
      { on: 0.665, off: 1, x: STOOD.hindN, ...stood },
    ],
    foreF: [{ on: 0, off: 1, x: STOOD.foreF, ...stood }],
    foreN: [
      { on: 0, off: 0.135, x: STOOD.foreN, heel: 0, rolls: 0 },
      { on: 0.195, off: 0.225, x: STOOD.foreN + 34, glides: -40, heel: 0, rolls: 24 },
      { on: 0.28, off: 0.7, x: STOOD.foreN, heel: 0, rolls: 0 },
      { on: 0.755, off: 0.785, x: STOOD.foreN + 34, glides: -40, heel: 0, rolls: 24 },
      { on: 0.835, off: 0.865, x: STOOD.foreN + 34, glides: -40, heel: 0, rolls: 24 },
      { on: 0.915, off: 1, x: STOOD.foreN, ...stood },
    ],
  },
  fore: LIFTS,
  hind: STEPS_BACK,
});

/** It has arrived, and is pleased with itself: the head goes up and down twice, the mane after it, and a hoof stamps. */
const tosses = played({
  go: 0,
  takes: 2.8,
  back: backs(
    1,
    [0, RESTS],
    [0.13, { neck: 29, head: 76, ear: -16, turn: -1.5 }],
    [0.17, { maneA: 2, maneB: -4, maneC: -8, maneD: -12 }],
    [0.29, { neck: 53, head: 106, ear: 8 }],
    [0.34, { maneA: 40, maneB: 44, maneC: 46, maneD: 44, tailA: 40, tailB: -30, tailC: -20 }],
    [0.44, { neck: 27, head: 74, ear: -16, turn: -1.8 }],
    [0.49, { maneA: 2, maneB: -6, maneC: -10, maneD: -14 }],
    [0.56, { tailA: 14, tailB: 6, tailC: 22 }],
    [0.61, { neck: 50, head: 104, ear: 10 }],
    [0.67, { maneA: 34, maneB: 36, maneC: 36, maneD: 32 }],
    [0.78, { neck: 38, head: 93, tailA: 28, tailB: -26, tailC: -18 }],
    [1, { ...RESTS }],
  ),
  steps: {
    hindF: [{ on: 0, off: 1, x: STOOD.hindF, ...stood }],
    hindN: [{ on: 0, off: 1, x: STOOD.hindN, ...stood }],
    foreF: [{ on: 0, off: 1, x: STOOD.foreF, ...stood }],
    foreN: [
      { on: 0, off: 0.36, x: STOOD.foreN, ...stood },
      { on: 0.58, off: 1, x: STOOD.foreN, ...stood },
    ],
  },
  fore: LIFTS,
  hind: STEPS_BACK,
});

/** What a horse can do, by the names a sheet asks for it. */
export const HORSE_MOVES: Readonly<Record<string, Movement<Horse>>> = {
  canter: canter.movement,
  gallop: gallop.movement,
  'sets-off': setOff.movement,
  halt: halt.movement,
  'walks-on': walks.movement,
  'jumps-a-fence': jump.movement,
  'waits-in-the-field': waits.movement,
  'tosses-its-head': tosses.movement,
};
const OVER: ReadonlySet<string> = new Set(['canter', 'gallop', 'waits-in-the-field']);

/** How it stands when it stands square. */
export const HORSE_STANDS: HorsePose = {
  ...HORSE.upright,
  ...(Object.fromEntries(
    HOOVES.flatMap((by) => tosses.legAt(by, 0).map((v, i) => [jointsOf(by)[i], v])),
  ) as Partial<HorsePose>),
  ...HAIR,
};

/** How a horse can stand, by name. */
export const HORSE_STANCES: Readonly<Record<string, HorsePose>> = { square: HORSE_STANDS };

const known = new Map<string, Moving<Horse>>();
/** One of them, worked out once. */
export function horseDoes(name: string): Moving<Horse> {
  const was = known.get(name);
  if (was) return was;
  const m = HORSE_MOVES[name];
  if (!m) throw new Error(`no horse can ${name}`);
  const now = moving(m, OVER.has(name), HORSE);
  known.set(name, now);
  return now;
}
