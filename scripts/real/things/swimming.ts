import type { Things } from '../things.ts';

// Tiles with joints nearly of their own color, and on them a starting block: a platform with a rough blue top, a wedge
// for the foot behind, and bars of steel to hold.
const DECK = {
  '#eef3f2': 'lacquer slab 30 edge=.1 #e6ebe9',
  '#c5d3d3': 'ink flat #a9b8b8',
  '#3b8fb4': 'lacquer flat #2f86ad',
  '#8c98a6': 'steel own slab 40 edge=.2 #8c98a6',
  '#f7f8f6': 'plastic own slab 40 edge=.2 #d9dcd9',
  role3: 'rubber slab 4 edge=.3 rough=.7',
  '#8fb4e6': 'rubber own flat rough=.9 #7fa6da',
  role2: 'plastic slab 9 edge=.5 rough=.3',
  '#b03a1f': 'plastic slab 9 edge=.5 rough=.3 role=2',
  '#26313d': 'steel own slab 8 edge=.4 cut #2b333c',
  '#aab4bf': 'chrome own',
};

export default {
  place: 'room',
  of: {
    role2: 'satin rough=.16 coat=1',
    role3: 'satin',
    '#ffe9c9': 'satin flat #fff0d6',
    // The goggles and their strap.
    '#23324e': 'rubber own rough=.2 coat=1 #141b28',
  },
  pictures: {
    start: { apart: [2], of: DECK },
    float: {
      of: {
        role2: 'foam slab 18 edge=.6',
        '#ffe264': 'foam own follows flat #f8d23f',
        role3: 'foam follows flat',
      },
    },
    goggles: {
      of: {
        '#26313d': 'rubber own rough=.2 coat=1 #141b28',
        role3: 'glass own rough=.05 #1d4d96',
        '#2b63b8': 'glass own rough=.05 #1d4d96',
      },
    },
    // The cap is of silicone.
    'body-head*': {
      of: { '#ff8a5c': 'rubber rough=.16 coat=1 role=2', '#b03a1f': 'none' },
    },
    wall: {
      apart: [1],
      of: {
        ...DECK,
        '#d94f2b': 'ink flat own #c8401c',
        pad: 'plastic own slab 34 edge=.2 #e0b02c',
      },
    },
  },
} satisfies Things;
