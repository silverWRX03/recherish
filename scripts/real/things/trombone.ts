import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass much=.7',
    '#101016': 'rubber',
    // The slide is of nickel silver, and so are the mouthpiece and what it goes into.
    '#3c4452': 'silver much=.9',
    '#727c8c': 'silver much=.9',
    '#a9b3c1': 'silver much=.9',
    '#dde4ec': 'silver much=.9',
    '#ffffff': 'silver much=.9',
  },
  pictures: {
    bell: {
      of: {
        // We look into it.
        '4': 'brass sinks much=-.9 most=1',
        '#fff4cb': 'none',
      },
    },
  },
} satisfies Things;
