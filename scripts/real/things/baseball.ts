import type { Things } from '../things.ts';

const HIDE = 'leather size=9 deep=.55 rough=.36 coat=.45 #5e3a1f';
const LACE = 'leather size=4 deep=.15 rough=.5 #a87a48';

export default {
  place: 'day',
  floor: '#3f7330',
  of: {},
  pictures: {
    // Ash, varnished: its grain runs along it. The grip is wound with leather.
    bat: {
      of: {
        '*': 'wood way=0 size=46 deep=.01 tone=.6 rough=.1 #b98650',
        '#9a642f': 'none',
        '#392b25': 'leather follows much=.5 size=5 deep=.25 #17100d',
        '#86716a': 'leather follows much=.35 size=4 deep=.1 #0c0807',
      },
    },
    mitt: {
      of: {
        // The web lies lower than the hand, and through it one sees into the grass.
        1: 'leather slab 16 size=7 deep=.35 rough=.4 coat=.4 #4e2e17',
        2: 'felt flat sinks -9 #14280e',
        // Every finger is stuffed, and so are the thumb and the heel. Their edges are bound in darker leather.
        3: HIDE,
        5: HIDE,
        7: HIDE,
        9: HIDE,
        11: HIDE,
        13: HIDE,
        '#4a230c': 'none',
        // The pocket is a hollow that many balls have made dark.
        15: 'leather follows sinks much=-.3 size=9 deep=.4 rough=.28 coat=.5 #43260f',
        16: 'leather follows sinks much=-.9 size=5 #2c1408',
        '#f0d9a8': 'thread #cdb083',
        '#e8c98e': LACE,
      },
    },
  },
} satisfies Things;
