/** Every picture made for Real: what is on it, how it is seen, and how finely it is made. */

export interface Picture {
  /** `<favorite>/<picture>`, or `materials/<name>` for what more than one of them uses. */
  name: string;
  /** Its scene, `shapes/<scene>.glsl`. */
  scene: string;
  /** What is seen of it in any view, with its shadow: left, top, width and height, in the drawing's own units. */
  box: readonly [number, number, number, number];
  /** Dots for each unit. */
  dots: number;
  /** How far above the horizon the camera stands, in degrees. Without it, straight above: it lies on the ground. */
  up?: number;
  /** So many views, turned a little further round each time. */
  views?: number;
  /** Its two views are of the same side: as it looks to the right, and to the left. */
  faces?: boolean;
  /** What else the scene is told: which figure, which hair. */
  which?: readonly [number, number?, number?, number?];
  rays: number;
  /** How boldly the last grains are smoothed away. 0 for none: what has a grain of its own keeps it. */
  calm: number;
  bright: number;
  quality: number;
  /** Somebody's own colors are on it: another picture says where. */
  mask?: boolean;
  /** For a look at it: the color it lies on, 0..1, and how much smaller or larger it is made then. */
  floor: readonly [number, number, number];
  lookAt?: number;
}

const STAGE = [0.3, 0.2, 0.13] as const;
const ROOM = [0.88, 0.8, 0.7] as const;
const PITCH = [0.29, 0.5, 0.2] as const;

/** Grounds that get the color of the place on the family's PC, in the order of `shapes/tile.glsl`. */
const TILES = [
  'carpet',
  'court',
  'clay',
  'track',
  'paper',
  'ice',
  'water',
  'gym',
  null, // a woven mat, which nobody lies on
  'foam',
  'chess',
  'slate',
];
/** Of these little is seen, and all of that has to stay. */
const FAINT = ['paper', 'ice', 'water', 'gym', 'foam', 'chess', 'slate'];
/** How a stuff shines at every slope: the lines are laid with it. */
const BALLS = { lacquer: 0, satin: 1, dull: 2, wood: 0, soil: 2, paint: 1, crayon: 2 };

export const MADE_HERE: readonly Picture[] = [
  ...TILES.flatMap((name, n): Picture[] => {
    if (!name) return [];
    return [
      {
        name: `materials/${name}`,
        scene: 'tile',
        box: [0, 0, 1200, 1200],
        dots: 0.8,
        which: [n],
        rays: 260,
        calm: 0,
        bright: 0.42,
        quality: FAINT.includes(name) ? 0.86 : 0.6,
        floor: ROOM,
      },
    ];
  }),
  ...Object.entries(BALLS).map(
    ([name, n]): Picture => ({
      name: `materials/${name}`,
      scene: 'sphere',
      box: [-1, -1, 2, 2],
      dots: 96,
      which: [n],
      rays: 1500,
      calm: 0,
      bright: 0.85,
      quality: 0.92,
      floor: ROOM,
      lookAt: 2,
    }),
  ),
  ...['silver', 'copper'].map(
    (name, n): Picture => ({
      name: `materials/${name}`,
      scene: 'tube',
      box: [-1, -1, 2, 2],
      dots: 96,
      which: [n + 1],
      rays: 1500,
      calm: 0,
      bright: 0.85,
      quality: 0.92,
      floor: STAGE,
      lookAt: 2,
    }),
  ),
  {
    name: 'materials/brass',
    scene: 'tube',
    box: [-1, -1, 2, 2],
    dots: 96,
    rays: 1500,
    calm: 0,
    bright: 0.85,
    quality: 0.92,
    floor: STAGE,
    lookAt: 2,
  },
  {
    name: 'materials/leather',
    scene: 'leather',
    box: [-1, -1, 2, 2],
    dots: 210,
    rays: 1500,
    calm: 0,
    bright: 0.85,
    quality: 0.9,
    floor: PITCH,
  },
  {
    name: 'trumpet/bell',
    scene: 'bell',
    box: [-560, -560, 1240, 1240],
    dots: 0.8,
    views: 24,
    rays: 240,
    calm: 0.16,
    bright: 0.85,
    quality: 0.82,
    floor: STAGE,
  },
  {
    name: 'materials/grass',
    scene: 'grass',
    box: [0, 0, 1200, 1200],
    dots: 0.8,
    rays: 300,
    calm: 0,
    bright: 0.85,
    quality: 0.62,
    floor: PITCH,
  },
  {
    name: 'materials/grass-white',
    scene: 'grass',
    box: [0, 0, 1200, 1200],
    dots: 0.8,
    which: [1],
    rays: 300,
    calm: 0,
    bright: 0.85,
    quality: 0.62,
    floor: PITCH,
  },
  {
    name: 'soccer/crowd',
    scene: 'crowd',
    box: [0, 0, 960, 960],
    dots: 1,
    rays: 300,
    calm: 0.1,
    bright: 0.85,
    quality: 0.7,
    mask: true,
    floor: PITCH,
  },
  {
    name: 'materials/stage',
    scene: 'planks',
    box: [0, 0, 2400, 1200],
    dots: 0.6,
    rays: 200,
    calm: 0,
    bright: 0.85,
    quality: 0.7,
    floor: STAGE,
  },
  {
    name: 'materials/studio',
    scene: 'planks',
    box: [0, 0, 2400, 1200],
    dots: 0.6,
    which: [1],
    rays: 200,
    calm: 0,
    bright: 0.85,
    quality: 0.7,
    floor: STAGE,
  },
  {
    name: 'trumpet/trumpet',
    scene: 'trumpet',
    box: [-160, -60, 760, 1860],
    dots: 0.8,
    rays: 500,
    calm: 0.12,
    bright: 0.85,
    quality: 0.85,
    floor: STAGE,
  },
  {
    name: 'trumpet/note',
    scene: 'note',
    box: [-70, -110, 200, 230],
    dots: 1.2,
    rays: 400,
    calm: 0.12,
    bright: 0.85,
    quality: 0.85,
    floor: STAGE,
  },
  {
    name: 'dance/her',
    scene: 'dancer',
    box: [-300, -960, 1000, 1200],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [0, 0],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    mask: true,
    floor: ROOM,
  },
  {
    name: 'dance/her-shade',
    scene: 'dancer',
    box: [-300, -960, 1000, 1200],
    dots: 0.2,
    up: 12,
    views: 24,
    which: [0, -1],
    rays: 120,
    calm: 0.2,
    bright: 0.85,
    quality: 0.6,
    floor: ROOM,
  },
  {
    name: 'dance/him',
    scene: 'dancer',
    box: [-300, -960, 1000, 1200],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [1, 0],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    mask: true,
    floor: ROOM,
  },
  {
    name: 'dance/him-shade',
    scene: 'dancer',
    box: [-300, -960, 1000, 1200],
    dots: 0.2,
    up: 12,
    views: 24,
    which: [1, -1],
    rays: 120,
    calm: 0.2,
    bright: 0.85,
    quality: 0.6,
    floor: ROOM,
  },
  {
    name: 'dance/petal',
    scene: 'petal',
    box: [-70, -60, 160, 140],
    dots: 1.4,
    rays: 400,
    calm: 0.12,
    bright: 0.85,
    quality: 0.85,
    floor: ROOM,
  },
  {
    name: 'dance/bow',
    scene: 'bow',
    box: [-260, -380, 760, 900],
    dots: 0.8,
    rays: 500,
    calm: 0.12,
    bright: 0.85,
    quality: 0.85,
    floor: ROOM,
  },
  {
    name: 'dance/satin',
    scene: 'satin',
    box: [-1, -1, 2, 2],
    dots: 96,
    rays: 1500,
    calm: 0,
    bright: 0.85,
    quality: 0.92,
    floor: ROOM,
  },
  {
    name: 'dance/hair-short',
    scene: 'dancer',
    box: [-160, -900, 320, 420],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [0, 1],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    floor: ROOM,
  },
  {
    name: 'dance/hair-medium',
    scene: 'dancer',
    box: [-160, -900, 320, 420],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [0, 2],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    floor: ROOM,
  },
  {
    name: 'dance/hair-long',
    scene: 'dancer',
    box: [-160, -900, 320, 420],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [0, 3],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    floor: ROOM,
  },
  {
    name: 'dance/hair-up',
    scene: 'dancer',
    box: [-160, -900, 320, 420],
    dots: 0.5,
    up: 12,
    views: 24,
    which: [0, 4],
    rays: 160,
    calm: 0.14,
    bright: 0.85,
    quality: 0.8,
    floor: ROOM,
  },
];
