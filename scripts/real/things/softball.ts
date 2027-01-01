import type { Things } from '../things.ts';

/** Black leather, stuffed and oiled, and rawhide. */
const HIDE = 'leather size=9 deep=.5 rough=.3 coat=.5 #1f1915';
const LACE = 'leather size=4 deep=.15 rough=.5 #a87a48';

export default {
  place: 'day',
  floor: '#3f7330',
  of: {
    // The glove on her hand: black leather with a brown pocket, which is a hollow, and laces of rawhide.
    '#2f2722': HIDE,
    '#3a312b': 'leather slab 3 size=5 deep=.3 rough=.34 #1c1613',
    '#824c27': 'leather follows sinks much=-.25 size=6 deep=.3 rough=.3 #331c0d',
    '#d9b47c': LACE,
    '#d3d5dc': 'cloth',
    '#fbfaf4': 'cloth',
    '#121217': 'rubber',
    '#1b1b22': 'leather size=5 deep=.2',
    '#e9e9ee': 'leather size=5 deep=.15',
  },
  pictures: {
    'pitcher-*': { of: { role2: 'cloth deep=.12', role3: 'cloth deep=.12 most=.008' } },
    'ball-held': { of: { '#e3f24e': 'leather most=5 much=1.41 size=5 deep=.1 #cfdc2e' } },
    // The plate they push off from: white rubber, let into the clay.
    plate: { of: { '#fffaf0': 'rubber slab 6 #efece4' } },
    mitt: {
      apart: [2, 10],
      of: {
        // The web lies lower than the hand, and through it one sees into the grass.
        1: 'leather slab 16 size=7 deep=.35 rough=.36 coat=.4 #1a1512',
        2: 'felt flat sinks -9 #14280e',
        // Every finger is stuffed, and so are the thumb and the heel.
        3: HIDE,
        5: HIDE,
        7: HIDE,
        9: HIDE,
        11: HIDE,
        13: HIDE,
        '#100c0a': 'none',
        15: 'leather follows sinks much=-.3 size=9 deep=.4 rough=.28 coat=.5 #331c0d',
        16: 'leather follows sinks much=-.9 size=5 #0a0706',
        '#f0d9a8': 'thread #cdb083',
        '#d9b47c': LACE,
      },
    },
  },
} satisfies Things;
