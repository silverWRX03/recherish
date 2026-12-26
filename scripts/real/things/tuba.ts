import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass much=.7',
    '#3c4452': 'nickel much=.7',
    '#727c8c': 'nickel much=.7',
    '#a9b3c1': 'nickel much=.7',
    '#c7cdd6': 'nickel much=.7',
    '#dde4ec': 'nickel much=.7',
    '#ffffff': 'nickel much=.7',
    // Mother-of-pearl under the fingers.
    '#fbf4e4': 'bone slab 14 edge=.7',
  },
  pictures: {
    bell: {
      of: {
        // We look into it.
        '5': 'brass sinks much=-.9 most=1',
        '#fff4cb': 'none',
      },
    },
  },
} satisfies Things;
