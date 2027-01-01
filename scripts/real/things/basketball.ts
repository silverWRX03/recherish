import type { Things } from '../things.ts';

export default {
  place: 'room',
  of: {
    role2: 'cloth deep=.16 size=5 most=.3 #b4b4b4',
    role3: 'leather size=5 deep=.1 rough=.34 #bdbdbd',
    '#1b2c4c': 'cloth deep=.12 size=5 role=2 #8e8e8e',
    '#b9551a': 'leather size=5 deep=.1 rough=.34 role=3',
    '#cfd6e0': 'leather own size=5 #c4cad3',
    '#f7f8fa': 'rubber own rough=.45 #f2f2ef',
  },
  pictures: {
    // A barrel of strong cloth: round ends, a long zip, a pocket sewn on, two belts that go up into the handles.
    bag: {
      dots: 1.2,
      of: {
        role2: 'cloth deep=.2 size=5 most=.6 #a8a8a8',
        role3: 'cloth follows much=.5 size=5 deep=.2 #b4b4b4',
        '#1b2c4c': 'cloth flat deep=.2 size=5 role=2 #6c6c6c',
        '#0d1628': 'rubber own follows much=.5 #0b1220',
        '#aeb8c6': 'nickel own follows much=.6',
        '#dfe5ec': 'nickel own slab 6',
      },
    },
  },
} satisfies Things;
