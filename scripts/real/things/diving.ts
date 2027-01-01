import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    role2: 'satin rough=.18 coat=1',
    role3: 'satin rough=.18 coat=1 most=.008',
    '#a81f2c': 'satin rough=.18 coat=1 role=2',
  },
  pictures: {
    // Drops of water: the wood shows through them, and only their light is seen.
    'body-*': { of: { '#a9dcec': 'lacquer round much=1.1 rough=.02 role=1', '#ffffff': 'none' } },
    // A board of aluminum under rough paint, with slots at its tip and rubber round its corners.
    board: {
      apart: [3, 5],
      of: {
        1: 'foam slab 30 edge=.2 size=9 deep=.7 #43828c',
        2: 'none',
        3: 'none',
        4: 'hole cut',
        5: 'rubber slab 7 edge=.4 #181c1f',
      },
    },
    tip: {
      of: {
        1: 'foam slab 16 edge=.2 size=6 deep=.7 #43828c',
        2: 'hole cut',
        3: 'rubber slab 4 edge=.4 #181c1f',
      },
    },
  },
} satisfies Things;
