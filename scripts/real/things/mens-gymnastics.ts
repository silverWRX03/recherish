import type { Things } from '../things.ts';

const vest = 'satin rough=.3 coat=.6';
export default {
  place: 'stage',
  of: {
    role2: vest,
    role3: `${vest} most=.01`,
    '#ac2134': `${vest} role=2`,
    // The long white trousers.
    '#f7f4ec': 'knit size=3 deep=.08 #f6f3ea',
    '#cfd2d6': 'knit size=3 deep=.08 #cdd0d3',
    // Chalk, rubbed in up to over the wrists.
    '#fbf7ef': 'foam flat size=3 deep=.5 rough=1 coat=0 #f3efe6',
  },
  pictures: {
    mat: {
      apart: [2],
      of: {
        '#2f4b82': 'leather slab 60 size=12 deep=.25 rough=.42 #2c4a86',
        '#17294d': 'leather flat cut #14244a',
        role2: 'paint rough=.4',
        role3: 'paint rough=.4',
        '#ffffff': 'thread flat cut',
      },
    },
    floor: {
      apart: [2, 3, 4],
      of: {
        '#1f3b81': 'leather slab 40 size=12 deep=.25 rough=.42 #21408c',
        '#142658': 'leather flat cut #12224e',
        role3: 'paint rough=.4 cut',
        '#ffffff': 'thread flat cut',
      },
    },
  },
} satisfies Things;
