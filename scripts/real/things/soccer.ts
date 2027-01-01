import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    '#e9edf3': 'wound size=9 deep=.5 #e6e8ea',
    '#cfd6df': 'steel slab 7',
  },
  pictures: {
    // Thin cloth, dull, that falls in folds from where its cords draw it together.
    sack: {
      apart: [4],
      of: {
        role2: 'cloth coat=.1 rough=.8 deep=.16 size=5 most=.3 #bebebe',
        role3: 'cloth follows coat=.1 rough=.8 deep=.16 size=5 much=.15 #c0c0c0',
        '#22305c': 'cloth sinks follows coat=0 rough=1 much=-1.6 wider=5 role=2 #7c7c7c',
      },
    },
    boots: {
      apart: [2, 3, 14],
      of: {
        '#20242c': 'leather own size=5 deep=.1 rough=.3 #16191f',
        '#ff7a35': 'plastic own slab 9 edge=.6 #d24a0c',
        '#a83f12': 'plastic own flat #a83c10',
        '#f6f8fb': 'leather own follows size=5 deep=.05 much=.5 #f3f4f5',
        // Molded studs: they stand up from the sole.
        '#edf0f5': 'plastic own round rough=.3 #eef0f2',
        '#343b47': 'leather own follows much=.5 size=5 #2a303a',
        '#0b0d12': 'hole own',
        '#8b94a3': 'cloth own sinks #7d8593',
        '#5b6472': 'thread own size=4 #69727f',
      },
    },
  },
} satisfies Things;
