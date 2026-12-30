/**
 * The people in a keepsake, cut into the pieces their joints hold together (Decided #57): an upper arm, a forearm, a hand.
 * A sheet says only what somebody wears; the pieces are made here, once, so that everybody is of one hand, and moves with
 * the same body (`packages/engine/src/body.ts`). Each piece is a drawing like any other in a sheet: it takes the
 * family's colors, and can be cut from card, modelled in clay, painted in watercolor or turned from wood.
 *
 * A piece hangs from its joint at (0, 0): limbs go down from there, the hips, the chest and the head up. The face is to
 * the right.
 */
import { BONES, type Body, type Bone, type HorseBody } from '@recherish/engine';
import type { FavoritePicture } from './favorite.ts';
import { locksOf, type Worn } from './hair.ts';
import { n, type Pt, pt, ring, roomFor, soft } from './path.ts';
import { type Spot, turnedPath } from './turned.ts';

type Shape = FavoritePicture['shapes'][number];
export type Figure = 'female' | 'male';

/** Cloth on a limb: which color, and from where to where along it, in shares of its length. */
export interface Cloth {
  color: string;
  /** On the far side: a little darker. */
  far: string;
  from?: number;
  to: number;
  /** How much wider than the limb, in the body's units. */
  loose?: number;
  /** A band at its end, or a stripe down its side. */
  band?: string;
  stripe?: string;
  figure?: Figure;
}
/** Something of its own on one piece, such as a number or a helmet; `under` it instead of over it. */
export type Own = Shape & { under?: boolean };

export interface Wears {
  skin: string;
  skinFar: string;
  /** What covers the chest and the hips: in one, or a shirt and shorts. */
  chest: { color: string; edge: string };
  hips: { color: string; edge: string };
  arm?: readonly Cloth[];
  forearm?: readonly Cloth[];
  thigh?: readonly Cloth[];
  shin?: readonly Cloth[];
  /** Bare feet without; else the shoe and its sole. */
  shoe?: { color: string; far: string; sole: string; boot?: number };
  glove?: { color: string; far: string };
  /**
   * More on a piece, by its name: `chest`, `hips`, `head`, `arm`, ... Near and far side alike, but for `armN` and such.
   * `skirt` hangs before the hips and `tails` behind them, drawn as on the hips: they swing as somebody moves.
   */
  own?: Readonly<Record<string, readonly Own[]>>;
  /** Nothing of the hair but what hangs out is seen, as under a helmet. */
  covered?: boolean;
  /** Whose body it is in a sheet that draws only one, such as men's gymnastics; female, unless it says so. */
  figure?: Figure;
}

export const PIECES = [
  'armF',
  'forearmF',
  'handF',
  'thighF',
  'shinF',
  'footF',
  'thighN',
  'shinN',
  'footN',
  'tails',
  'hips',
  'skirt',
  'chest',
  'hair2',
  'hair1',
  'head',
  'armN',
  'forearmN',
  'handN',
] as const;
export type Piece = (typeof PIECES)[number];
/** What a body has only when it wears it: cloth that hangs from the hips, before or behind them, and long hair. */
const LOOSE = ['tails', 'skirt', 'hair1', 'hair2'] as const;
const isLoose = (p: string): p is (typeof LOOSE)[number] => LOOSE.some((q) => q === p);
/** What a piece is called among a sheet's pictures: whoever draws the line has a `body`, anybody else their own name. */
export const pieceName = (p: Piece, who = 'body'): string =>
  `${who}-${p.replace(/[NF]$/, (side) => `-${side.toLowerCase()}`)}`;

/** How wide a limb is to its back and to its front, at shares of its length. */
type Widths = readonly (readonly [at: number, back: number, front: number])[];
const LIMBS: Record<'arm' | 'forearm' | 'thigh' | 'shin', Record<Figure, Widths>> = {
  arm: {
    female: [
      [0, 14.5, 14.5],
      [0.4, 13.5, 13.5],
      [1, 11, 11],
    ],
    male: [
      [0, 18, 18],
      [0.36, 17, 18],
      [1, 13, 13],
    ],
  },
  forearm: {
    female: [
      [0, 11, 11],
      [0.28, 12.5, 11.5],
      [1, 7.5, 7.5],
    ],
    male: [
      [0, 13, 13],
      [0.28, 15.5, 14],
      [1, 9, 9],
    ],
  },
  thigh: {
    female: [
      [0, 25, 22],
      [0.3, 25, 25],
      [0.65, 20, 20],
      [1, 15.5, 15.5],
    ],
    male: [
      [0, 27, 24],
      [0.3, 27, 28],
      [0.65, 22.5, 23],
      [1, 17.5, 17.5],
    ],
  },
  shin: {
    female: [
      [0, 15.5, 15.5],
      [0.3, 20, 13],
      [0.62, 13, 10.5],
      [1, 9, 9],
    ],
    male: [
      [0, 17.5, 17.5],
      [0.3, 23, 14.5],
      [0.62, 15, 12],
      [1, 10.5, 10.5],
    ],
  },
};

const wideAt = (w: Widths, at: number, side: 1 | 2): number => {
  const i = Math.max(
    1,
    w.findIndex((q) => q[0] >= at),
  );
  const [a, b] = [w[i - 1] as Widths[number], w[i] as Widths[number]];
  const u = Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])));
  const s = u * u * (3 - 2 * u);
  return a[side] + (b[side] - a[side]) * s;
};

/** A limb, or cloth on it, from share `a` to share `b` of its length: round at a joint, cut straight at a hem. */
function sleeve(
  w: Widths,
  long: number,
  a: number,
  b: number,
  more: number,
  cutA: boolean,
  cutB: boolean,
): string {
  const steps = 7;
  const down = Array.from({ length: steps + 1 }, (_, i) => a + ((b - a) * i) / steps);
  const front = down.map((t): Pt => [wideAt(w, t, 2) + more, t * long]);
  const back = down.map((t): Pt => [-wideAt(w, t, 1) - more, t * long]).reverse();
  const curve = (p: readonly Pt[]) =>
    p
      .slice(1)
      .map((c, i) => {
        const b0 = p[i] as Pt;
        const a0 = p[Math.max(i - 1, 0)] as Pt;
        const d0 = p[Math.min(i + 2, p.length - 1)] as Pt;
        return `C${pt([b0[0] + (c[0] - a0[0]) / 6, b0[1] + (c[1] - a0[1]) / 6])} ${pt([c[0] - (d0[0] - b0[0]) / 6, c[1] - (d0[1] - b0[1]) / 6])} ${pt(c)}`;
      })
      .join(' ');
  const cap = (from: Pt, to: Pt, cut: boolean) => {
    const r = Math.abs(to[0] - from[0]) / 2;
    return cut ? `L${pt(to)}` : `A${n(r)},${n(r)} 0 0 1 ${pt(to)}`;
  };
  return `M${pt(front[0] as Pt)} ${curve(front)} ${cap(front.at(-1) as Pt, back[0] as Pt, cutB)} ${curve(back)} ${cap(back.at(-1) as Pt, front[0] as Pt, cutA)} Z`;
}

const HIPS: Record<Figure, readonly Pt[]> = {
  female: [
    [-18, -76],
    [-21, -52],
    [-30, -22],
    [-27, 2],
    [-13, 17],
    [2, 19],
    [14, 6],
    [23, -18],
    [21, -48],
    [18, -76],
  ],
  male: [
    [-22, -76],
    [-24, -50],
    [-29, -22],
    [-26, 4],
    [-12, 19],
    [6, 20],
    [18, 8],
    [25, -16],
    [25, -48],
    [23, -76],
  ],
};
const CHEST: Record<Figure, readonly Pt[]> = {
  female: [
    [-18, 10],
    [-19, -18],
    [-24, -54],
    [-25, -84],
    [-15, -108],
    [4, -114],
    [17, -104],
    [25, -80],
    [25, -58],
    [20, -24],
    [18, 10],
    [0, 15],
  ],
  male: [
    [-21, 10],
    [-23, -18],
    [-30, -54],
    [-31, -84],
    [-19, -110],
    [4, -115],
    [21, -106],
    [31, -82],
    [30, -56],
    [25, -22],
    [22, 10],
    [0, 15],
  ],
};
export const HEAD_AT: Pt = [5, -(BONES.neck + BONES.head * 0.86)];
const HEAD_R = 35;

/** The head from the side, with a nose and a chin and nothing else: nobody is anybody. */
const PROFILE = (() => {
  const [x, y] = HEAD_AT;
  const r = HEAD_R;
  return soft(
    [
      [x - r * 0.5, y + r * 0.87],
      [x - r * 0.95, y + r * 0.36],
      [x - r * 0.98, y - r * 0.26],
      [x - r * 0.56, y - r * 0.84],
      [x + r * 0.1, y - r],
      [x + r * 0.72, y - r * 0.7],
      [x + r * 0.95, y - r * 0.18],
      [x + r * 1.13, y + r * 0.17],
      [x + r * 0.95, y + r * 0.34],
      [x + r * 0.86, y + r * 0.72],
      [x + r * 0.5, y + r * 0.99],
      [x, y + r * 0.96],
    ],
    0.5,
  );
})();

const BARE_FOOT = soft([
  [11, -6],
  [2, -13],
  [-11, -12],
  [-14, -2],
  [-10.5, 14],
  [-11, 36],
  [-10, 50],
  [-4, 53],
  [1, 46],
  [4, 26],
  [10, 8],
]);
const SHOE = soft([
  [13, -10],
  [0, -17],
  [-13, -16],
  [-17, -4],
  [-16, 18],
  [-16, 44],
  [-14, 57],
  [-5, 60],
  [2, 52],
  [6, 32],
  [13, 12],
]);
/** From the wrist to the fingertips, the thumb before them. */
const HAND = soft([
  [6.8, -5],
  [0, -8],
  [-6.8, -5],
  [-8.6, 5],
  [-9.4, 14],
  [-8.4, 24],
  [-4.6, 29.5],
  [0.6, 30.5],
  [4.4, 27],
  [6.2, 20],
  [7.4, 15.5],
  [11, 20],
  [14.6, 20.5],
  [15.2, 16],
  [12, 8.5],
  [8.6, 2],
]);
/** Between the fingers: a groove, as dark as the hand of whoever it is lets it be. */
const FINGERS = 'M-5,28 L-4.6,16.5 M-1,29.5 L-0.9,15.5 M2.9,27.5 L2.8,16.5';
const FIST = soft([
  [10, -6],
  [0, -9],
  [-10, -6],
  [-13, 6],
  [-10, 18],
  [0, 22],
  [10, 18],
  [13.5, 6],
]);
const KNUCKLES = 'M-5.5,20 L-5,11 M0,21.5 L0,11.5 M5.5,20 L5,11';
const GROOVE = { stroke: '#1c0f0a', width: 1.5, opacity: 0.42 } as const;

/**
 * A limb of an artist's wooden figure: turned, so it is thickest at its middle, with a ball at its joint. Cloth on it is
 * as wide as on anybody.
 */
const turned = (w: Widths): Widths =>
  [0.06, 0.16, 0.34, 0.6, 0.86, 1].map((at, i) => {
    const k = [0.56, 0.84, 1.04, 1.04, 0.8, 0.5][i] as number;
    return [at, wideAt(w, at, 1) * k, wideAt(w, at, 2) * k] as const;
  });

/**
 * The pieces of somebody, dressed. Both figures are in each drawing, as in all sheets. Of `wood` they are for Real only,
 * where they are followed by light (`scripts/real`).
 */
export function piecesOf(
  w: Wears,
  both = true,
  wood = false,
  who = 'body',
): Record<string, FavoritePicture> {
  const figures: readonly Figure[] = both ? ['female', 'male'] : [w.figure ?? 'female'];
  const each = (draw: (f: Figure) => Omit<Shape, 'figure'>): Shape[] => {
    if (!both) return [draw(figures[0] as Figure) as Shape];
    return figures.map((figure) => ({ ...draw(figure), figure }) as Shape);
  };
  const own = (piece: Piece, base: string, under: boolean): Shape[] =>
    [...(w.own?.[base] ?? []), ...(base === piece ? [] : (w.own?.[piece] ?? []))]
      .filter((s) => (s.under ?? false) === under)
      .map(({ under: _, ...s }) => s);
  const limb = (
    piece: Piece,
    base: 'arm' | 'forearm' | 'thigh' | 'shin',
    far: boolean,
  ): Shape[] => {
    const long = BONES[base];
    const widths = LIMBS[base];
    return [
      ...(wood
        ? each((f) => ({
            d: ring([0, 0], (widths[f][0] as Widths[number])[1] * 0.98),
            fill: far ? w.skinFar : w.skin,
          }))
        : []),
      ...each((f) => ({
        d: sleeve(wood ? turned(widths[f]) : widths[f], long, wood ? 0.06 : 0, 1, 0, false, false),
        fill: far ? w.skinFar : w.skin,
      })),
      ...(w[base] ?? []).flatMap((c) => {
        const from = c.from ?? 0;
        const color = far ? c.far : c.color;
        const loose = c.loose ?? 2;
        const only = (s: Shape[]) => (c.figure ? s.filter((q) => q.figure === c.figure) : s);
        return only([
          ...each((f) => ({
            d: sleeve(widths[f], long, from, c.to, loose, from > 0, c.to < 1),
            fill: color,
          })),
          ...(c.stripe
            ? [
                {
                  d: `M0,${n(from * long)} L0,${n(c.to * long)}`,
                  stroke: c.stripe,
                  width: 6,
                } as Shape,
              ]
            : []),
          ...(c.band
            ? each((f) => ({
                d: sleeve(widths[f], long, c.to - 7 / long, c.to, loose + 0.4, true, true),
                fill: c.band as string,
              }))
            : []),
        ]);
      }),
    ];
  };
  const drawn: Record<Exclude<Piece, (typeof LOOSE)[number]>, () => Shape[]> = {
    armF: () => limb('armF', 'arm', true),
    armN: () => limb('armN', 'arm', false),
    forearmF: () => limb('forearmF', 'forearm', true),
    forearmN: () => limb('forearmN', 'forearm', false),
    thighF: () => limb('thighF', 'thigh', true),
    thighN: () => limb('thighN', 'thigh', false),
    shinF: () => limb('shinF', 'shin', true),
    shinN: () => limb('shinN', 'shin', false),
    handF: () => hand(w.glove?.far ?? w.skinFar),
    handN: () => hand(w.glove?.color ?? w.skin),
    footF: () => foot(true),
    footN: () => foot(false),
    hips: () =>
      each((f) => ({ d: soft(HIPS[f]), fill: w.hips.color, stroke: w.hips.edge, width: 3 })),
    chest: () =>
      each((f) => ({ d: soft(CHEST[f]), fill: w.chest.color, stroke: w.chest.edge, width: 3 })),
    head: () => [
      { d: `M0,6 L${pt([3, -(BONES.neck + 4)])}`, stroke: w.skin, width: 25 } as Shape,
      { d: PROFILE, fill: w.skin, hair: 'over' } as Shape,
    ],
  };
  const hand = (fill: string): Shape[] => [
    { d: w.glove ? FIST : HAND, fill } as Shape,
    { d: w.glove ? KNUCKLES : FINGERS, ...GROOVE } as Shape,
  ];
  const foot = (far: boolean): Shape[] => {
    if (!w.shoe) return [{ d: BARE_FOOT, fill: far ? w.skinFar : w.skin } as Shape];
    return [
      { d: SHOE, fill: far ? w.shoe.far : w.shoe.color } as Shape,
      { d: 'M-17,-6 L-17,54', stroke: w.shoe.sole, width: 6 } as Shape,
    ];
  };
  return Object.fromEntries(
    PIECES.flatMap((p) => {
      if (isLoose(p)) {
        const shapes = own(p, p, false);
        return shapes.length
          ? [[pieceName(p, who), { box: roomFor(shapes), blends: {}, shapes }]]
          : [];
      }
      const base = /[NF]$/.test(p) ? p.slice(0, -1) : p;
      const shapes = [...own(p, base, true), ...drawn[p](), ...own(p, base, false)];
      const picture: FavoritePicture = {
        // A drum or a plume reaches beyond the piece it is on.
        box: roomFor(shapes, BOXES[base] as FavoritePicture['box']),
        blends: {},
        shapes,
        ...(p === 'head'
          ? {
              head: {
                at: [...HEAD_AT] as [number, number],
                size: HEAD_R,
                crown: [-0.32, -0.95] as [number, number],
                seen: w.covered ? ('covered' as const) : ('side' as const),
                flow: [-0.63, 0.78] as [number, number],
              },
            }
          : {}),
      };
      return [[pieceName(p, who), picture]];
    }),
  );
}

const BOXES: Record<string, readonly [number, number, number, number]> = {
  arm: [-40, -30, 80, 150],
  forearm: [-34, -26, 68, 130],
  hand: [-26, -20, 52, 60],
  thigh: [-48, -40, 96, 190],
  shin: [-42, -32, 84, 170],
  foot: [-32, -34, 64, 110],
  hips: [-64, -96, 128, 150],
  chest: [-64, -140, 128, 176],
  head: [-110, -150, 200, 180],
};

/**
 * How far a piece reaches from its joint, and how wide it is: where a brush would go along it. It goes down from there
 * without `deg`, or that way.
 */
export type Reach = readonly [long: number, wide: number, deg?: number];
const REACH: Readonly<Record<string, Reach>> = {
  arm: [BONES.arm, 11],
  forearm: [BONES.forearm, 8],
  thigh: [BONES.thigh, 17],
  shin: [BONES.shin, 10],
  hips: [-BONES.hips, 17],
  chest: [-BONES.chest * 0.86, 17],
};

/** How a kind of body is cut into pieces: what they are called, which is before which, and how each is drawn. */
export interface Cut {
  /** From the one furthest back to the nearest. */
  pieces: readonly string[];
  /** What a piece is called among a sheet's pictures. */
  nameOf(piece: string, who?: string): string;
  /** Which way it points as it is drawn, in degrees round from straight up. */
  drawnAt(piece: string): number;
  reach(piece: string): Reach | undefined;
  /** How large the pin is that it hangs on, where one is seen: at the top of a piece, over whatever that hangs from. */
  pin(piece: string): number;
}

/** Something loose, and what stands up from its joint or lies about it; everything else hangs from it. */
const STANDS: ReadonlySet<string> = new Set(['hips', 'chest', 'head', 'ball', 'skirt', 'tails']);
const PINNED: ReadonlySet<string> = new Set<Piece>([
  'hips',
  'chest',
  'armN',
  'forearmN',
  'shinN',
  'footN',
  'forearmF',
  'shinF',
]);
export const PEOPLE_CUT: Cut = {
  pieces: PIECES,
  nameOf: (piece, who) => pieceName(piece as Piece, who),
  drawnAt: (piece) => (STANDS.has(piece) ? 0 : 180),
  reach: (piece) => REACH[piece.replace(/[NF]$/, '')],
  pin: (piece) => (PINNED.has(piece) ? 6.8 : 0),
};

/**
 * A piece as one stroke of a loaded brush: the hairs leave their lines along it, and the color has run together where the
 * stroke ends.
 */
export function brushed(reach: Reach | undefined, picture: FavoritePicture): FavoritePicture {
  if (!reach) return picture;
  const [long, wide, deg] = reach;
  const at = (x: number, y: number) => pt([x * wide, y * long]);
  const hair = (x: number, from: number, to: number, bend: number): string =>
    `M${at(x, from)} C${at(x + bend, from + (to - from) * 0.35)} ${at(x - bend, from + (to - from) * 0.7)} ${at(x * 0.86, to)}`;
  const lines: Shape[] = [
    { d: hair(-0.52, 0.1, 0.84, 0.12), stroke: '#ffffff', width: 2.6, opacity: 0.34 },
    { d: hair(-0.18, 0.2, 0.96, -0.1), stroke: '#ffffff', width: 1.6, opacity: 0.26 },
    { d: hair(0.2, 0.08, 0.7, 0.08), stroke: '#1a1030', width: 1.8, opacity: 0.2 },
    { d: hair(0.52, 0.16, 0.92, -0.12), stroke: '#1a1030', width: 2.8, opacity: 0.24 },
    { d: hair(0.02, 0.5, 0.98, 0.1), stroke: '#ffffff', width: 1.2, opacity: 0.24 },
    {
      d: `M${at(-0.4, 0.93)} Q${at(0, 1.03)} ${at(0.46, 0.92)}`,
      stroke: '#1a1030',
      width: 6,
      opacity: 0.2,
    },
  ];
  const own =
    deg === undefined
      ? lines
      : lines.map((s) => ({ ...s, d: turnedPath(s.d, { x: 0, y: 0, deg: deg - 180 }).d }));
  return { ...picture, shapes: [...picture.shapes, ...own] };
}

/** What somebody has in their near hand: a drawing that is held at its (0, 0) and hangs down from there. */
export interface Held {
  picture: string;
  /** The same as it bends, one after the other: a flag in the wind. */
  looks?: readonly string[] | undefined;
  /** Behind the body, and not before it. */
  under?: boolean | undefined;
}

/** What somebody has besides their own body. */
export interface Has {
  hold?: Held | undefined;
  /** Something loose that goes with them, such as a puck. */
  with?: { picture: string; under?: boolean | undefined } | undefined;
}

/** Every piece there is to draw, from the one furthest back to the nearest. */
export function inOrder(has: Has, { pieces }: Cut = PEOPLE_CUT): string[] {
  const behind = has.hold?.under ? 'hips' : 'armN';
  const body = pieces.flatMap((q) => (has.hold && q === behind ? ['tool', q] : [q]));
  if (!has.with) return body;
  return has.with.under ? ['ball', ...body] : [...body, 'ball'];
}

/** Something that swings on somebody. */
export interface Hangs {
  /** Its pieces, each hanging from the one before, and how long they are. */
  pieces: readonly string[];
  links: readonly number[];
  on: 'head' | 'hips';
  /** Where, as that piece is drawn. */
  at: readonly [number, number];
  /** Cloth is held along its top and only sways; hair hangs by itself. */
  cloth: boolean;
}

/** All that swings on somebody, dressed as they are now. */
export function looseOn(
  pictures: Readonly<Record<string, FavoritePicture | null>>,
  who: string,
  worn: Worn | undefined,
): Hangs[] {
  const out: Hangs[] = [];
  for (const piece of ['tails', 'skirt'] as const) {
    const box = pictures[pieceName(piece, who)]?.box;
    // Above its top there is a little room.
    if (box)
      out.push({
        pieces: [piece],
        links: [box[3] * 0.6],
        on: 'hips',
        at: [0, box[1] + 8],
        cloth: true,
      });
  }
  const { head } = pictures[pieceName('head', who)] ?? {};
  const locks = head && worn && pictures[pieceName('hair1', who)] ? locksOf(head, worn) : [];
  if (locks[0])
    out.push({
      pieces: locks.map((_, i) => `hair${i + 1}`),
      links: locks.map(({ long }) => long),
      on: 'head',
      at: locks[0].at,
      cloth: false,
    });
  return out;
}

/** All of somebody in one drawing, standing still as their `body` does: for wherever nobody moves. */
export function stillOf(
  pictures: Readonly<Record<string, FavoritePicture>>,
  who: string,
  body: Body | HorseBody,
  has: Has = {},
  cut: Cut = PEOPLE_CUT,
): FavoritePicture {
  const shapes: Shape[] = [];
  let head: FavoritePicture['head'];
  const [min, max] = [
    [1e9, 1e9],
    [-1e9, -1e9],
  ] as [[number, number], [number, number]];
  for (const name of inOrder(has, cut)) {
    const picture =
      name === 'tool'
        ? pictures[has.hold?.picture ?? '']
        : name === 'ball'
          ? pictures[has.with?.picture ?? '']
          : pictures[cut.nameOf(name, who)];
    if (!picture) continue;
    const bones = body as unknown as Record<string, Bone>;
    const { x, y, deg } = (bones[name] ?? bones.hips) as Bone;
    const spot: Spot = { x, y, deg: deg - cut.drawnAt(name) };
    for (const s of picture.shapes) {
      const { d, through } = turnedPath(s.d, spot);
      shapes.push({ ...s, d });
      const wide = s.stroke ? (s.width ?? 1) / 2 : 0;
      for (const p of through)
        for (const i of [0, 1] as const) {
          min[i] = Math.min(min[i], p[i] - wide);
          max[i] = Math.max(max[i], p[i] + wide);
        }
    }
    if (picture.head) {
      const a = (spot.deg * Math.PI) / 180;
      const way = ([u, v]: readonly number[]): [number, number] => [
        (u as number) * Math.cos(a) - (v as number) * Math.sin(a),
        (u as number) * Math.sin(a) + (v as number) * Math.cos(a),
      ];
      const [hx, hy] = way(picture.head.at);
      head = {
        ...picture.head,
        at: [x + hx, y + hy],
        crown: way(picture.head.crown),
        flow: way(picture.head.flow),
      };
    }
  }
  // Room for hair over the head, too.
  const room = 14;
  const box = [
    min[0] - room,
    min[1] - room,
    max[0] - min[0] + room * 2,
    max[1] - min[1] + room * 2,
  ];
  return {
    box: box.map(Math.round) as unknown as FavoritePicture['box'],
    blends: {},
    shapes,
    ...(head ? { head } : {}),
  };
}
