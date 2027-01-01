import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass much=.7',
    '#3c4452': 'nickel much=.7',
    '#727c8c': 'nickel much=.7',
    '#a9b3c1': 'nickel much=.7',
    '#c6cdd6': 'nickel much=.7',
    '#dde4ec': 'nickel much=.7',
    '#ffffff': 'nickel much=.7',
    // Mother-of-pearl under the fingers.
    '#fbf4e4': 'bone slab 14 edge=.7',
  },
  pictures: {
    horn: {
      of: {
        // The pipe to the mouth lies over the big tubes, and not in the gaps between them.
        '29': 'brass much=.7 lifted=.05',
        // The valves stand on all that, each as high as the next, and their lids are flat.
        '36': 'brass much=.7 lifted=.04',
        '41': 'brass much=.7 lifted=.04',
        '47': 'brass much=.7 lifted=.04',
        '53': 'brass much=.7 lifted=.04',
        '37': 'nickel slab 14 edge=.4 lifted=.08',
        '42': 'nickel slab 14 edge=.4 lifted=.08',
        '48': 'nickel slab 14 edge=.4 lifted=.08',
        '54': 'nickel slab 14 edge=.4 lifted=.08',
        '39': 'none',
        '40': 'none',
        '44': 'none',
        '45': 'none',
        '50': 'none',
        '51': 'none',
        '56': 'none',
        '57': 'none',
      },
    },
  },
} satisfies Things;
