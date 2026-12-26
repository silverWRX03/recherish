import type { Things } from '../things.ts';

// Short hair lies along the body, and down the legs.
const coat = 'hair size=1.5 deep=.1 rough=.36 coat=.6';
export default {
  place: 'day',
  of: {
    '#915732': `${coat} way=84 #75401f`,
    '#935833': `${coat} way=84 #75401f`,
    '#8f5531': `${coat} way=8 #75401f`,
    '#6a3b20': `${coat} way=8 #4a2815`,
    '#201310': 'bone #15100e rough=.3 coat=.6',
    '#2e1a12': 'hair size=11 deep=.8 way=52 #21130c',
    '#140b08': 'glass #070505',
    '#2a1610': 'hole',
    // The halter and the pad under the saddle.
    '#c9483a': 'cloth slab 5 size=6 #a3221a',
    '#f3e2c2': 'cloth size=5 #efe3cb',
  },
  pictures: {
    'gallop*': { apart: [21, 23, 24, 25] },
    stand: { apart: [21, 23, 24, 25] },
    fence: {
      of: {
        '#2f6b33': 'leather size=17 deep=2.4 rough=.6 coat=.25 #17350f',
        '#5b9a4a': 'satin rough=.5 coat=.3 #355c28',
        '#fffaf0': 'lacquer #f7f3e8',
        '#e0452c': 'paint coat=1 rough=.06 #b9281a',
        '#fcf6eb': 'lacquer slab 40 edge=.18 #f7f1e4',
        '#8f7a50': 'none',
        '#f4c23d': 'lacquer most=.02 #e09c14',
      },
    },
    daisy: {
      of: {
        '#fffdf4': 'satin much=.6 rough=.5 coat=.3 #fdfbf1',
        '#d8d2b8': 'ink flat #d3cfbd',
        '#f2b632': 'felt size=5 deep=1 #eaa51d',
      },
    },
  },
} satisfies Things;
