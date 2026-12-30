import type { Things } from '../things.ts';

const leotard = 'satin rough=.2 coat=.9';
export default {
  place: 'stage',
  of: {
    role2: leotard,
    '#b5305b': `${leotard} role=2`,
    role3: 'satin rough=.2 coat=.9 most=.008',
    // Chalk, rubbed in up to over the wrists.
    '#fbf7ef': 'foam flat size=3 deep=.5 rough=1 coat=0 #f3efe6',
  },
  pictures: {
    mat: {
      apart: [4],
      of: {
        role3: 'leather slab 60 size=12 deep=.25 rough=.42',
        '#f6c547': 'leather slab 60 size=12 deep=.25 rough=.42 role=3',
        '#b57f14': 'none',
        '#fff3c4': 'thread flat cut #fff3c4',
        '#c8901d': 'leather flat cut #b9821a',
        '#fff6d8': 'paint rough=.4 #fff6dc',
      },
    },
    springboard: {
      of: {
        '#f2d2ab': 'bone slab 30 edge=.25 rough=.4 coat=.5 #b98c5c',
        '#a87547': 'none',
        role2: 'felt slab 7 size=8 deep=.5',
        role3: 'felt slab 7 size=8 deep=.5',
      },
    },
  },
} satisfies Things;
