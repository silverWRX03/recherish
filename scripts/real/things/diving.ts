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
    board: {
      apart: [3, 4],
      of: {
        '#e9f6f7': 'lacquer slab 34 edge=.3 #eef5f5',
        '#0f6a80': 'foam flat #1b6474',
        '#1f8fa3': 'foam flat cut #1a6070',
        '#ffffff': 'lacquer flat cut #f8fbfb',
        '#48c0d0': 'foam slab 5 size=7 deep=.3 #2a8fa0',
      },
    },
  },
} satisfies Things;
