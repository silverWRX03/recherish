import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'silver much=.8',
    // What was drawn as an edge or a shine.
    '#28314a': 'none',
    '#5d6b88': 'none',
    '#141a2b': 'hole',
  },
  pictures: {
    flute: { of: { '3': 'none', '4': 'none' } },
    keys: {
      of: {
        // Flat cups with a rim, on their arms; five of them are open.
        '20': 'silver much=.35',
        '25': 'silver much=.35',
        '30': 'silver much=.35',
        '35': 'silver much=.35',
        '40': 'silver much=.35',
        '44': 'silver much=.35',
        '48': 'silver much=.35',
        '51': 'silver much=.35',
        '55': 'silver much=.35',
        '67': 'silver much=.35',
        '71': 'silver much=.35',
        '75': 'silver much=.35',
        '22': 'none',
        '27': 'none',
        '32': 'none',
        '37': 'none',
        '69': 'none',
        '73': 'none',
        '77': 'none',
        '9': 'none',
      },
    },
    foot: {
      of: {
        '#8d9bb4': 'silver much=.4',
        '8': 'none',
        '13': 'silver much=.35',
        '17': 'silver much=.35',
        '21': 'silver much=.35',
      },
    },
  },
} satisfies Things;
