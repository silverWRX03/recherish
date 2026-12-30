import type { Things } from '../things.ts';

export default {
  place: 'room',
  of: {
    role2: 'cloth deep=.12 size=5',
    role3: 'leather size=5 deep=.1 rough=.34',
    '#1b2c4c': 'cloth deep=.12 size=5 role=2 #1b2c4c',
    '#b9551a': 'leather size=5 deep=.1 rough=.34 role=3',
    '#cfd6e0': 'leather own size=5 #c4cad3',
    '#f7f8fa': 'rubber own rough=.45 #f2f2ef',
  },
  pictures: {
    bag: {
      of: {
        '#0d1628': 'rubber own #0b1220',
        '#aeb8c6': 'nickel own flat',
        '#dfe5ec': 'nickel own slab 6',
      },
    },
  },
} satisfies Things;
