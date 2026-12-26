import type { Things } from '../things.ts';

export default {
  place: 'room',
  of: {
    '#1d598f': 'skin role=1',
    role2: 'satin rough=.16 coat=1',
    role3: 'satin',
    '#ffe9c9': 'satin flat #fff0d6',
    // The cap is of silicone.
    '#eb6c43': 'rubber rough=.16 coat=1 role=2',
    '#23324e': 'rubber own rough=.2 coat=1 #141b28',
  },
  pictures: {
    // What is under water is seen all the same, a little darker.
    'stroke*': { apart: [0, 1, 4], dots: 0.6, views: 6 },
    'stroke*-male': { apart: [0, 1, 4, 5, 9] },
    wall: {
      of: {
        '#eef3f2': 'lacquer slab 30 edge=.1 #eef2f0',
        '#c5d3d3': 'paint cut #b5c2c2 rough=.7',
        '#3b8fb4': 'lacquer flat #2f86ad',
        '#26313d': 'rubber own flat #1d252e',
        '#f7f8f6': 'plastic slab 34 edge=.2 #f5f6f3',
        '#d94f2b': 'plastic flat cut #c8401c',
      },
    },
  },
} satisfies Things;
