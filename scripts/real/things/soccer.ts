import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    // The sack and its cords.
    role2: 'cloth deep=.12 size=5 most=.05',
    role3: 'cloth follows deep=.12 size=5 most=.05',
    '#e9edf3': 'wound size=9 deep=.5 #e6e8ea',
    '#cfd6df': 'steel slab 7',
  },
  pictures: {
    boots: {
      apart: [2, 3],
      of: {
        '#20242c': 'leather own size=5 deep=.1 rough=.3 #16191f',
        '#ff7a35': 'plastic own slab 9 edge=.6 #f0641c',
        '#a83f12': 'plastic own flat #a83c10',
        '#f6f8fb': 'leather own follows size=5 deep=.05 much=.5 #f3f4f5',
        '#343b47': 'leather own follows much=.5 size=5 #2a303a',
        '#0b0d12': 'hole own',
        '#8b94a3': 'cloth own sinks #7d8593',
        '#5b6472': 'thread own size=4 #69727f',
      },
    },
  },
} satisfies Things;
