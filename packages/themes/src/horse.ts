/**
 * The horse in a keepsake, cut into the pieces its joints hold together (`packages/engine/src/horse.ts`), as people are
 * (`doll.ts`). A sheet says only what color its coat is. Every piece is drawn as it lies while the horse stands, or
 * nearly, with its joint at (0, 0), so that the light on it is right as it stands there.
 */
import { HORSE_BONES } from '@recherish/engine';
import type { Cut, Reach } from './doll.ts';
import type { FavoritePicture } from './favorite.ts';
import { type Pt, pt, ring, roomFor, soft } from './path.ts';

type Shape = FavoritePicture['shapes'][number];

/** What color it is, and what it has on. */
export interface Coat {
  color: string;
  /** Under its belly, its legs on the near side, and those on the far side. */
  under: string;
  legs: string;
  far: string;
  /** The mane and the tail, and the light on them. */
  hair: string;
  shine: string;
  hoof: string;
  /** The halter and the border of the cloth on its back, and that cloth. */
  tack: string;
  cloth: string;
}

/** From the one furthest back to the nearest. */
export const HORSE_PIECES = [
  'thighF',
  'gaskinF',
  'hindCannonF',
  'hindHoofF',
  'armF',
  'forearmF',
  'foreCannonF',
  'foreHoofF',
  'tailC',
  'tailB',
  'tailA',
  'croup',
  'chest',
  'thighN',
  'gaskinN',
  'hindCannonN',
  'hindHoofN',
  'neck',
  'armN',
  'forearmN',
  'foreCannonN',
  'foreHoofN',
  'maneA',
  'maneB',
  'maneC',
  'maneD',
  'head',
  'ear',
] as const;
export type HorsePiece = (typeof HORSE_PIECES)[number];

/** Which side it is on makes no difference to its shape. */
const baseOf = (piece: string) => piece.replace(/[NF]$/, '');

/** Which way a piece points as it is drawn: down, but for these. */
const DRAWN: Readonly<Record<string, number>> = {
  croup: 0,
  chest: 0,
  neck: 48,
  head: 134,
  ear: 10,
  foreHoof: 142,
  hindHoof: 142,
};
const L = HORSE_BONES;
const REACH: Readonly<Record<string, Reach>> = {
  arm: [L.arm, 24, 180],
  forearm: [L.forearm, 11, 180],
  foreCannon: [L.foreCannon, 6, 180],
  thigh: [L.thigh, 34, 180],
  gaskin: [L.gaskin, 15, 180],
  hindCannon: [L.hindCannon, 7, 180],
  neck: [L.neck, 30, DRAWN.neck],
  head: [L.head, 17, DRAWN.head],
  croup: [132, 40, 268],
  chest: [104, 44, 92],
};
/** Where a pin is seen, and how large: small ones where the legs are thin. */
const PINS: Readonly<Record<string, number>> = {
  arm: 7.4,
  forearm: 6.4,
  foreCannon: 4.8,
  foreHoof: 4,
  thigh: 7.4,
  gaskin: 6.4,
  hindCannon: 5,
  hindHoof: 4,
  neck: 7.4,
  head: 6.4,
};
export const HORSE_CUT: Cut = {
  pieces: HORSE_PIECES,
  nameOf: (piece, who = 'body') =>
    `${who}-${piece.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
  drawnAt: (piece) => DRAWN[baseOf(piece)] ?? 180,
  reach: (piece) => REACH[baseOf(piece)],
  // What is all behind something else has none.
  pin: (piece) => (piece === 'armF' || piece === 'thighF' ? 0 : (PINS[baseOf(piece)] ?? 0)),
};

/** Along a bone and across it, `a` being towards the crest of the neck and the forehead. */
const on =
  (deg: number) =>
  ([u, a]: Pt): Pt => {
    const [sin, cos] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
    return [u * sin - a * cos, -u * cos - a * sin];
  };
/** Rounded through points, from the first to the last. */
const drawn = (points: readonly Pt[]): string =>
  `M${pt(points[0] as Pt)} ${points
    .slice(1)
    .map((c, i) => {
      const b = points[i] as Pt;
      const a = points[Math.max(i - 1, 0)] as Pt;
      const d = points[Math.min(i + 2, points.length - 1)] as Pt;
      return `C${pt([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${pt([c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6])} ${pt(c)}`;
    })
    .join(' ')}`;

/** Every limb hanging down, its front to the right: from the top round by the front, and up again behind. */
const LIMBS: Readonly<Record<string, readonly Pt[]>> = {
  arm: [
    [-6, -34],
    [18, -26],
    [30, 2],
    [27, 36],
    [19, 70],
    [17, 94],
    [6, 108],
    [-10, 107],
    [-20, 92],
    [-28, 62],
    [-36, 24],
    [-30, -14],
  ],
  forearm: [
    [2, -17],
    [16, -8],
    [17, 16],
    [12, 44],
    [11, 66],
    [11, 78],
    [6, 87],
    [-5, 87],
    [-10, 77],
    [-9, 58],
    [-14, 28],
    [-19, 4],
    [-14, -13],
  ],
  foreCannon: [
    [0, -11],
    [10, -5],
    [9, 8],
    [6.5, 24],
    [7.5, 42],
    [8, 51],
    [1, 57],
    [-8, 53],
    [-8.5, 43],
    [-6.5, 24],
    [-9, 8],
    [-10, -4],
  ],
  thigh: [
    [-4, -46],
    [26, -36],
    [45, -6],
    [44, 28],
    [34, 56],
    [22, 82],
    [2, 90],
    [-17, 80],
    [-33, 52],
    [-46, 18],
    [-48, -14],
    [-32, -38],
  ],
  gaskin: [
    [4, -24],
    [23, -12],
    [23, 12],
    [14, 38],
    [9, 60],
    [10, 77],
    [3, 87],
    [-8, 85],
    [-13, 72],
    [-13, 50],
    [-20, 24],
    [-26, 0],
    [-16, -20],
  ],
  hindCannon: [
    [2, -12],
    [11, -4],
    [10, 12],
    [7.5, 32],
    [8, 54],
    [8.5, 65],
    [1, 71],
    [-8.5, 67],
    [-9, 55],
    [-8, 32],
    [-10, 14],
    [-15, 1],
    [-15, -9],
    [-8, -13],
  ],
  // Thickest where one hangs into the next.
  tailA: [
    [0, -10],
    [10, -4],
    [15, 16],
    [18, 38],
    [14, 56],
    [0, 62],
    [-14, 55],
    [-17, 36],
    [-14, 14],
    [-9, -5],
  ],
  tailB: [
    [0, -17],
    [14, -10],
    [19, 10],
    [21, 36],
    [16, 58],
    [2, 70],
    [-14, 62],
    [-21, 38],
    [-19, 10],
    [-13, -11],
  ],
  tailC: [
    [0, -18],
    [15, -10],
    [19, 12],
    [15, 38],
    [6, 62],
    [-5, 84],
    [-13, 64],
    [-20, 40],
    [-21, 12],
    [-14, -11],
  ],
  mane: [
    [2, -13],
    [20, -10],
    [25, 8],
    [20, 28],
    [9, 48],
    [-6, 66],
    [-13, 50],
    [-20, 28],
    [-22, 6],
    [-14, -10],
  ],
};
const CROUP: readonly Pt[] = [
  [24, -53],
  [-8, -53],
  [-44, -60],
  [-84, -67],
  [-120, -59],
  [-144, -34],
  [-151, -4],
  [-140, 24],
  [-108, 36],
  [-66, 40],
  [-26, 50],
  [14, 54],
  [44, 34],
  [50, 0],
  [44, -36],
];
const CHEST: readonly Pt[] = [
  [-24, -52],
  [8, -54],
  [40, -63],
  [68, -74],
  [94, -70],
  [112, -46],
  [121, -16],
  [116, 14],
  [98, 42],
  [66, 58],
  [24, 58],
  [-14, 52],
  [-44, 34],
  [-50, 0],
  [-44, -36],
];
const NECK: readonly Pt[] = [
  [-34, 14],
  [-18, 34],
  [12, 37],
  [52, 34],
  [92, 29],
  [126, 21],
  [150, 14],
  [162, 0],
  [154, -16],
  [132, -26],
  [100, -30],
  [64, -36],
  [30, -46],
  [0, -52],
  [-28, -40],
  [-40, -12],
];
const HEAD: readonly Pt[] = [
  [-13, 4],
  [-4, 17],
  [18, 23],
  [42, 21],
  [70, 15],
  [96, 13],
  [111, 12],
  [121, 3],
  [122, -8],
  [113, -17],
  [98, -18],
  [80, -17],
  [60, -24],
  [38, -31],
  [14, -30],
  [-6, -19],
];
/** A pad to ride on without a saddle lies over the place where its back bends, and a girth behind the elbow holds it. */
const PAD: readonly Pt[] = [
  [-47, -56],
  [-18, -57],
  [12, -58],
  [38, -65],
  [44, -40],
  [40, -8],
  [28, 6],
  [-6, 9],
  [-38, 4],
  [-50, -10],
  [-52, -34],
];

const GIRTH = 'M13,-2 L28,-4 L27,57.6 L14,57 Z';

/** The middle of a ball in a joint, for one that is turned from wood. */
const BALLS: Readonly<Record<string, number>> = {
  arm: 30,
  forearm: 16.5,
  foreCannon: 10.5,
  foreHoof: 8.5,
  thigh: 40,
  gaskin: 22,
  hindCannon: 12,
  hindHoof: 9,
  neck: 40,
};

const DOWN = (from: string, to: string, to2 = to): FavoritePicture['blends'][string] => ({
  kind: 'down',
  stops: [
    [0, from],
    [0.6, to],
    [1, to2],
  ],
});

/** All it is made of, by the names they have among a sheet's pictures. Of `wood` it is for Real only. */
export function piecesOfHorse(
  c: Coat,
  wood = false,
  who = 'body',
): Record<string, FavoritePicture> {
  const fill = (d: string, color: string): Shape => ({ d, fill: color }) as Shape;
  const line = (d: string, color: string, width: number, opacity?: number): Shape =>
    ({ d, stroke: color, width, ...(opacity ? { opacity } : {}) }) as Shape;
  /** Hairs along a lock. */
  const strands = (long: number, wide: number): Shape[] =>
    [-0.45, 0.05, 0.5].map((at, i) =>
      line(
        drawn([
          [at * wide, long * 0.04],
          [at * wide * 1.15, long * 0.36],
          [at * wide * 0.8 - 1, long * (0.66 + i * 0.05)],
        ]),
        c.shine,
        2.6,
        0.8,
      ),
    );
  const hoof = (color: string): Shape[] => [
    // The pastern, and the hoof it stands on.
    fill(
      soft([
        [-8, -5],
        [2, -9],
        [10, -3],
        [24, 11],
        [36, 18],
        [36, 24],
        [14, 24],
        [6, 14],
        [-5, 5],
      ]),
      color,
    ),
    fill(
      'M15,19 L31.5,14.5 Q34,14 35.5,16.5 L45,34 Q45.5,36.5 43,36.5 L13,36.5 Q10.5,36.5 11,34 Z',
      c.hoof,
    ),
  ];
  const [neck, head] = [on(DRAWN.neck as number), on(DRAWN.head as number)];
  const of: Record<
    string,
    (far: boolean) => { shapes: Shape[]; blends?: FavoritePicture['blends'] }
  > = {
    croup: () => ({
      shapes: [fill(soft(CROUP), 'coat')],
      blends: { coat: DOWN(c.color, c.legs, c.under) },
    }),
    chest: () => ({
      shapes: [
        fill(soft(CHEST), 'coat'),
        fill(GIRTH, c.tack),
        { ...fill(soft(PAD), c.cloth), stroke: c.tack, width: 7 } as Shape,
      ],
      blends: { coat: DOWN(c.color, c.legs, c.under) },
    }),
    neck: () => ({
      shapes: [fill(soft(NECK.map(neck)), 'coat')],
      blends: { coat: DOWN(c.color, c.color, c.legs) },
    }),
    head: () => ({
      shapes: [
        // The other ear, behind.
        fill(
          soft(
            [
              [-3, -9],
              [6, -20],
              [24, -46],
              [27, -25],
              [19, -8],
            ].map(([x, y]): Pt => [x as number, y as number]),
          ),
          c.legs,
        ),
        fill(soft(HEAD.map(head)), 'coat'),
        line(
          drawn(
            [
              [-6, 14],
              [16, 0],
              [58, -8],
              [84, -9],
            ].map((q) => head(q as unknown as Pt)),
          ),
          c.tack,
          6,
        ),
        line(
          drawn(
            [
              [80, 15],
              [83, 2],
              [82, -17],
            ].map((q) => head(q as unknown as Pt)),
          ),
          c.tack,
          7,
        ),
        fill(ring(head([33, -18]), 5.6), '#140b08'),
        fill(ring(head([32, -20]), 1.7), '#ffffff'),
        fill(ring(head([111, -8]), 3.4), '#2a1610'),
        line(
          drawn(
            [
              [119, 5],
              [106, 3],
              [98, 5],
            ].map((q) => head(q as unknown as Pt)),
          ),
          '#5a3018',
          2.4,
        ),
        // The forelock.
        fill(
          soft(
            [
              [-13, -8],
              [-6, -26],
              [12, -38],
              [41, -38],
              [33, -27],
              [8, -20],
            ].map((q) => head(q as unknown as Pt)),
          ),
          c.hair,
        ),
      ],
      blends: { coat: DOWN(c.color, c.color, c.legs) },
    }),
    ear: () => ({
      shapes: [
        fill(
          soft([
            [-9, 4],
            [-10, -10],
            [-1, -38],
            [8, -14],
            [8, 3],
            [0, 7],
          ]),
          c.color,
        ),
        fill(
          soft([
            [-3, -3],
            [-4, -12],
            [0, -28],
            [4, -13],
            [3, -3],
          ]),
          c.under,
        ),
      ],
    }),
    foreHoof: (far) => ({ shapes: hoof(far ? c.far : c.legs) }),
    hindHoof: (far) => ({ shapes: hoof(far ? c.far : c.legs) }),
  };
  for (const name of ['arm', 'thigh'])
    of[name] = (far) => ({
      shapes: [fill(soft(LIMBS[name] as readonly Pt[]), far ? c.far : 'coat')],
      ...(far ? {} : { blends: { coat: DOWN(c.color, c.legs) } }),
    });
  for (const name of ['forearm', 'foreCannon', 'gaskin', 'hindCannon'])
    of[name] = (far) => ({
      shapes: [fill(soft(LIMBS[name] as readonly Pt[]), far ? c.far : c.legs)],
    });
  for (const [name, long, wide] of [
    ['tailA', L.tailA, 13],
    ['tailB', L.tailB, 17],
    ['tailC', L.tailC, 14],
  ] as const)
    of[name] = () => ({
      shapes: [fill(soft(LIMBS[name] as readonly Pt[]), c.hair), ...strands(long, wide)],
    });
  for (const lock of ['A', 'B', 'C', 'D'])
    of[`mane${lock}`] = () => ({
      shapes: [fill(soft(LIMBS.mane as readonly Pt[]), c.hair), ...strands(50, 17)],
    });
  return Object.fromEntries(
    HORSE_PIECES.map((piece) => {
      const base = baseOf(piece);
      const { shapes, blends = {} } = (of[base] as NonNullable<(typeof of)[string]>)(
        piece.endsWith('F'),
      );
      const ball = BALLS[base];
      const all =
        wood && ball
          ? [fill(ring([0, 0], ball), piece.endsWith('F') ? c.far : c.legs), ...shapes]
          : shapes;
      return [HORSE_CUT.nameOf(piece, who), { box: roomFor(all), blends, shapes: all }];
    }),
  );
}
