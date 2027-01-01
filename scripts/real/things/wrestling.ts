import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    // A singlet is of nylon that stretches, and shines a little.
    role2: 'satin rough=.36 coat=.5',
    role3: 'satin rough=.36 coat=.5 most=.012',
    '#f4f1ea': 'leather size=6 #f2efe8',
    '#c9c4b8': 'leather size=6 #c4bfb2',
  },
  pictures: {
    // The headgear: hard cups over the ears with holes to hear through, on straps of webbing.
    'body-head': {
      of: {
        role2: 'plastic rough=.25 coat=.8 most=.09',
        '#8b1621': 'plastic rough=.25 coat=.8 role=2',
        role3: 'cloth size=2 deep=.2 most=.02',
        '#2b0a10': 'hole own',
      },
    },
  },
} satisfies Things;
