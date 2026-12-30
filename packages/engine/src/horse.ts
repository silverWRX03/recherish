/**
 * A horse with joints: the other kind of body (`body.ts`). It goes right, seen from the side, with the ground at 0. Its
 * place is the middle of its barrel, where its back bends: croup and shoulders are a piece each. A leg folds as a
 * horse's does, stifle and hock always together, the knee only backwards; a hoof stands on its whole sole, comes down
 * on the heel and leaves over the toe.
 *
 * Its measures are those of a horse of 1.60 m at the withers, which are 290 units high here.
 */
import {
  along,
  type BodyOf,
  type Bone,
  type Build,
  type Kind,
  type Point,
  type PoseOf,
} from './body.ts';
import { clamp } from './math.ts';

export const HORSE_BONES = {
  neck: 150,
  head: 112,
  arm: 95,
  forearm: 76,
  foreCannon: 48,
  thigh: 68,
  gaskin: 74,
  hindCannon: 62,
  tailA: 46,
  tailB: 54,
  tailC: 66,
} as const;
/** How high it stands from the ground to the tips of its ears. */
export const HORSE_TALL = 410;
/** From its place, as it stands: where the neck, the legs and the tail begin, and how high that place is. */
const AT = {
  neck: [92, -48],
  shoulder: [80, -35],
  hip: [-95, -11],
  tail: [-141, -46],
  high: 215,
} as const;
/** How far up the neck each lock of the mane grows, and how far off its middle. */
const MANE = { A: [20, 31], B: [57, 27], C: [94, 22], D: [130, 17] } as const;
/** How a hoof points as it stands flat, and the sole under it from the joint above: heel, middle and toe. */
const FLAT = 142;
const SOLE = { heel: 12, middle: 27, toe: 43, deep: 36 } as const;

const FORE = ['arm', 'forearm', 'foreCannon', 'foreHoof'] as const;
const HIND = ['thigh', 'gaskin', 'hindCannon', 'hindHoof'] as const;
type Side = 'N' | 'F';
export type Hoof = `${'fore' | 'hind'}${Side}`;
export const HOOVES: readonly Hoof[] = ['hindF', 'hindN', 'foreF', 'foreN'];

/**
 * `turn` tips all of it nose down; `bend` rounds the back, half of it before and half behind. `neck` is how far it leans
 * forward from straight up, `head` how far the nose comes round from there, `ear` lays the ears forward. Hair hangs at 0
 * and flies straight back at 90. A leg hangs at 0 and goes forward; every joint below folds as it does in a horse, and
 * the hooves point forward from the leg.
 */
export const HORSE_JOINTS = [
  'turn',
  'bend',
  'neck',
  'head',
  'ear',
  'spin',
  'maneA',
  'maneB',
  'maneC',
  'maneD',
  'tailA',
  'tailB',
  'tailC',
  'armN',
  'elbowN',
  'kneeN',
  'foreHoofN',
  'armF',
  'elbowF',
  'kneeF',
  'foreHoofF',
  'hipN',
  'stifleN',
  'hockN',
  'hindHoofN',
  'hipF',
  'stifleF',
  'hockF',
  'hindHoofF',
] as const;
export interface Horse extends Kind {
  joint: (typeof HORSE_JOINTS)[number];
  bone:
    | 'croup'
    | 'chest'
    | 'neck'
    | 'head'
    | 'ear'
    | `mane${'A' | 'B' | 'C' | 'D'}`
    | `tail${'A' | 'B' | 'C'}`
    | `${(typeof FORE)[number] | (typeof HIND)[number]}${Side}`;
  foot: Hoof;
}
export type HorsePose = PoseOf<Horse>;
export type HorseBody = BodyOf<Horse>;

const RAD = Math.PI / 180;
const turned = ([x, y]: readonly [number, number], deg: number, at: Point): Point => {
  const [sin, cos] = [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  return { x: at.x + x * cos - y * sin, y: at.y + x * sin + y * cos };
};

/** Loosely standing, before its hooves are put where they stand. */
const LOOSE: HorsePose = {
  turn: 0,
  bend: 0,
  neck: 42,
  head: 96,
  ear: 0,
  spin: 0,
  maneA: 14,
  maneB: 10,
  maneC: 8,
  maneD: 6,
  tailA: 30,
  tailB: -20,
  tailC: -8,
  armN: -10,
  elbowN: 12,
  kneeN: 0,
  foreHoofN: 36,
  armF: -10,
  elbowF: 12,
  kneeF: 0,
  foreHoofF: 36,
  hipN: 20,
  stifleN: 53,
  hockN: 33,
  hindHoofN: 38,
  hipF: 20,
  stifleF: 53,
  hockF: 33,
  hindHoofF: 38,
};

const B = HORSE_BONES;
/** Every part of it, with the middle of its barrel at (0, 0). */
export function horseOf(p: HorsePose, at: Point = { x: 0, y: 0 }): HorseBody {
  const [fore, hind] = [p.turn + p.bend / 2, p.turn - p.bend / 2];
  const neck = { ...turned(AT.neck, fore, at), deg: fore + p.neck };
  const poll = along(neck, B.neck, neck.deg);
  const head = { ...poll, deg: neck.deg + p.head };
  const lock = ([up, off]: readonly [number, number], lifts: number): Bone => ({
    ...along(along(neck, up, neck.deg), off, neck.deg - 90),
    deg: 180 + lifts,
  });
  const tailA = { ...turned(AT.tail, hind, at), deg: 180 + hind + p.tailA };
  const tailB = { ...along(tailA, B.tailA, tailA.deg), deg: tailA.deg + p.tailB };
  const tailC = { ...along(tailB, B.tailB, tailB.deg), deg: tailB.deg + p.tailC };
  const leg = (from: Point, lengths: readonly number[], degs: readonly number[]) => {
    let deg = 180;
    let on = from;
    return degs.map((d, i) => {
      deg += d;
      const bone = { x: on.x, y: on.y, deg };
      on = along(bone, lengths[i] ?? 0, deg);
      return bone;
    }) as [Bone, Bone, Bone, Bone];
  };
  const foreleg = (a: number, elbow: number, knee: number, hoof: number) =>
    leg(
      turned(AT.shoulder, fore, at),
      [B.arm, B.forearm, B.foreCannon],
      [fore - a, -elbow, knee, -hoof],
    );
  const hindleg = (h: number, stifle: number, hock: number, hoof: number) =>
    leg(
      turned(AT.hip, hind, at),
      [B.thigh, B.gaskin, B.hindCannon],
      [hind - h, stifle, -hock, -hoof],
    );
  const [armN, forearmN, foreCannonN, foreHoofN] = foreleg(p.armN, p.elbowN, p.kneeN, p.foreHoofN);
  const [armF, forearmF, foreCannonF, foreHoofF] = foreleg(p.armF, p.elbowF, p.kneeF, p.foreHoofF);
  const [thighN, gaskinN, hindCannonN, hindHoofN] = hindleg(
    p.hipN,
    p.stifleN,
    p.hockN,
    p.hindHoofN,
  );
  const [thighF, gaskinF, hindCannonF, hindHoofF] = hindleg(
    p.hipF,
    p.stifleF,
    p.hockF,
    p.hindHoofF,
  );
  return {
    croup: { ...at, deg: hind },
    chest: { ...at, deg: fore },
    neck,
    head,
    ear: { ...along(poll, 9, neck.deg), deg: head.deg - 126 + p.ear },
    maneA: lock(MANE.A, p.maneA),
    maneB: lock(MANE.B, p.maneB),
    maneC: lock(MANE.C, p.maneC),
    maneD: lock(MANE.D, p.maneD),
    tailA,
    tailB,
    tailC,
    armN,
    forearmN,
    foreCannonN,
    foreHoofN,
    armF,
    forearmF,
    foreCannonF,
    foreHoofF,
    thighN,
    gaskinN,
    hindCannonN,
    hindHoofN,
    thighF,
    gaskinF,
    hindCannonF,
    hindHoofF,
  };
}

/** The four bones of a leg, from the top. */
const legOf = (b: HorseBody, by: Hoof): [Bone, Bone, Bone, Bone] => {
  const side = by.slice(-1) as Side;
  return (by.startsWith('fore') ? FORE : HIND).map((name) => b[`${name}${side}`]) as [
    Bone,
    Bone,
    Bone,
    Bone,
  ];
};
const LENGTHS = {
  fore: [B.arm, B.forearm, B.foreCannon],
  hind: [B.thigh, B.gaskin, B.hindCannon],
} as const;
const endOf = (by: Hoof) => (by.startsWith('fore') ? 'fore' : 'hind');

/**
 * Where the middle of a sole is on the ground, from the joint above a hoof that points `deg`: the print it leaves. Over
 * its toe or on its heel it stands in the same print.
 */
export function printOf(deg: number): Point {
  const o = { x: 0, y: 0 };
  const toe = turned([SOLE.toe, SOLE.deep], deg - FLAT, o);
  const heel = turned([SOLE.heel, SOLE.deep], deg - FLAT, o);
  return toe.y >= heel.y
    ? { x: toe.x - (SOLE.toe - SOLE.middle), y: toe.y }
    : { x: heel.x + (SOLE.middle - SOLE.heel), y: heel.y };
}

/** Where a hoof touches ground that goes `down` by so many degrees. */
export function hoofOn(b: HorseBody, by: Hoof, down = 0): Point {
  const hoof = legOf(b, by)[3];
  const { x, y } = printOf(hoof.deg - down);
  return turned([x, y], down, hoof);
}

/**
 * How far its joints are folded, `more` than they were. In a hind leg one can't without the other; a fore leg that
 * carries is a post up to the elbow, and its knee gives way only when the elbow can't give any more.
 */
const folded = (end: 'fore' | 'hind', mid: number, low: number, more: number) =>
  end === 'hind'
    ? { mid: clamp(mid + more, 6, 150), low: clamp(low + more * 0.92, 3, 150) }
    : {
        mid: clamp(mid + more * 0.8, 1, 105),
        low: clamp(low + (more > 0 ? Math.max(0, more - 60) * 1.4 : more), 0, 140),
      };

/** Folds or stretches a leg until the joint above its hoof is at `to`, or as near as it reaches; the hoof keeps lying as it lay. */
export function reachWith(b: HorseBody, by: Hoof, to: Point): void {
  const [top, middle, lower, hoof] = legOf(b, by);
  const end = endOf(by);
  const [l1, l2, l3] = LENGTHS[end];
  const way = end === 'fore' ? 1 : -1;
  // How far each joint is folded now: the elbow forwards and the knee back, the stifle back and the hock forwards.
  const [mid, low] = [(top.deg - middle.deg) * way, (lower.deg - middle.deg) * way];
  const tipOf = (more: number) => {
    const f = folded(end, mid, low, more);
    const [d2, d3] = [-f.mid * way, -f.mid * way + f.low * way];
    const x = Math.sin(d2 * RAD) * l2 + Math.sin(d3 * RAD) * l3;
    const y = l1 + Math.cos(d2 * RAD) * l2 + Math.cos(d3 * RAD) * l3;
    return { long: Math.hypot(x, y), off: Math.atan2(x, y) / RAD, d2, d3 };
  };
  const far = Math.hypot(to.x - top.x, to.y - top.y);
  let [less, more] = [-150, 150];
  for (let i = 0; i < 26; i++) {
    const half = (less + more) / 2;
    if (tipOf(half).long > far) less = half;
    else more = half;
  }
  const { off, d2, d3 } = tipOf((less + more) / 2);
  const aim = Math.atan2(to.x - top.x, top.y - to.y) / RAD;
  const was = top.deg;
  top.deg = was + (((((aim - off - was + 180) % 360) + 360) % 360) - 180);
  Object.assign(middle, along(top, l1, top.deg), { deg: top.deg + d2 });
  Object.assign(lower, along(middle, l2, middle.deg), { deg: top.deg + d3 });
  Object.assign(hoof, along(lower, l3, lower.deg));
}

/** The joints of a leg that was moved, as its pose would say them. */
export function legPose(b: HorseBody, by: Hoof, p: Pick<HorsePose, 'turn' | 'bend'>) {
  const side = by.slice(-1) as Side;
  const [top, middle, lower, hoof] = legOf(b, by);
  if (endOf(by) === 'fore')
    return {
      [`arm${side}`]: p.turn + p.bend / 2 + 180 - top.deg,
      [`elbow${side}`]: top.deg - middle.deg,
      [`knee${side}`]: lower.deg - middle.deg,
      [`foreHoof${side}`]: lower.deg - hoof.deg,
    } as Partial<HorsePose>;
  return {
    [`hip${side}`]: p.turn - p.bend / 2 + 180 - top.deg,
    [`stifle${side}`]: middle.deg - top.deg,
    [`hock${side}`]: middle.deg - lower.deg,
    [`hindHoof${side}`]: lower.deg - hoof.deg,
  } as Partial<HorsePose>;
}

/** So much of a lean its neck makes good: it goes uphill with its neck stretched out, and holds it up going down. */
const NECK_HOLDS = 0.5;

export const HORSE: Build<Horse> = {
  joints: HORSE_JOINTS,
  upright: LOOSE,
  goesTo: (_, from) => from,
  bodyOf: horseOf,
  touch: (b, by) => hoofOn(b, by),
  plant(b, by, to, much = 1, down = 0) {
    if (much <= 0) return;
    const hoof = legOf(b, by)[3];
    hoof.deg += down * much;
    const now = hoofOn(b, by, down * much);
    reachWith(b, by, {
      x: hoof.x + (to.x - now.x) * much,
      y: hoof.y + (to.y - now.y) * much,
    });
  },
  middleOf: ({ chest, croup }) => ({ x: (chest.x + croup.x) / 2, y: (chest.y + croup.y) / 2 }),
  standing: (p) => {
    const b = horseOf(p);
    return -Math.max(...HOOVES.map((by) => hoofOn(b, by).y));
  },
  against(p, deg) {
    p.neck -= deg * NECK_HOLDS;
    p.head -= deg * NECK_HOLDS * 0.2;
  },
  astride: 92,
  feet: HOOVES,
};
/** How high its place is as it stands. */
export const HORSE_HIGH = AT.high;
