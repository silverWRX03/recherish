import type { Things } from '../things.ts';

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
    start: {
      apart: [2],
      of: {
        '#eef3f2': 'lacquer slab 30 edge=.1 #eef2f0',
        '#c5d3d3': 'ink flat #a9b8b8',
        '#3b8fb4': 'lacquer flat #2f86ad',
        '#8c98a6': 'steel own slab 40 edge=.2 #8c98a6',
        '#f7f8f6': 'plastic slab 44 edge=.2 #f5f6f3',
        role3: 'rubber slab 48 edge=.2 rough=.7',
        '#8fb4e6': 'rubber own flat rough=.9 #7fa6da',
        role2: 'plastic slab 60 edge=.4',
        '#b03a1f': 'ink flat role=2 #8f2b14',
        '#26313d': 'steel own slab 62 edge=.4 cut #2b333c',
        '#aab4bf': 'chrome own',
      },
    },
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
      // The joints between the tiles are nearly the color of the tiles.
      apart: [1],
      of: {
        '#eef3f2': 'lacquer slab 30 edge=.1 #eef2f0',
        '#c5d3d3': 'ink flat #a9b8b8',
        '#3b8fb4': 'lacquer flat #2f86ad',
        '#26313d': 'rubber own flat #1d252e',
        '#f7f8f6': 'plastic slab 34 edge=.2 #f5f6f3',
        '#d94f2b': 'plastic flat cut #c8401c',
      },
    },
  },
} satisfies Things;
