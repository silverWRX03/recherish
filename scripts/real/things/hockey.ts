import type { Things } from '../things.ts';

/** A helmet is a hard shell, and shines. */
const SHELL = 'lacquer rough=.14 coat=1 most=.6 #b0b0b0';
/** Steel by day on ice: brushed, as a mirror would show a lawn. */
const STEEL = 'lacquer rough=.16 #aeb7c0';

export default {
  place: 'day',
  floor: '#dfe9f0',
  // The blades reach below the box.
  room: 20,
  of: {
    // Boots and gloves of leather, a stick of wood with tape round its blade and its end. Under the boot is a holder
    // of white plastic, and in that the blade.
    '#141926': 'leather size=4 deep=.2 own',
    '#1b2130': 'leather size=4 deep=.2 own',
    '#55617a': 'paint #0b0e15',
    '#141a29': 'cloth own',
    '#1d2436': 'cloth own',
    '#f2f5f8': 'plastic slab 7 edge=.5 #e6eaee',
    '#9fb0bf': 'none',
    '#75889a': STEEL,
    '#c79a5d': 'wood size=8 deep=.01 way=66 #b07c3e',
    '#232a3a': 'cloth size=3 own #15171c',
    '#dfe7ee': 'thread size=2 #d9dde0',
    '#12151d': 'rubber own #0a0b0d',
    '#3a4150': 'rubber own #191b20',
    '#ffffff': 'cloth follows much=.3',
  },
  pictures: {
    'body-head*': {
      of: {
        '#c8202f': SHELL,
        role2: SHELL,
        '#5f0f18': 'hole',
        '#8c1420': 'paint follows role=2 rough=.14 coat=1 #6a6a6a',
        // The lamps of the hall in its varnish.
        '#f0939b': 'paint follows role=2 rough=.1 coat=1 #f2f4f6',
        role3: 'paint',
        // The cage stands before the face, with its chin cup in it.
        '#8796a5': STEEL,
        '#1b2130': 'rubber own #101218',
      },
    },
    // The one in his hands: straight, and seen from the side.
    stick: { of: { '#c79a5d': 'wood size=8 deep=.01 way=90 #b07c3e' } },
    // Red posts of steel, a white frame behind them, and the crease as it is painted under the ice.
    net: {
      apart: [0, 1, 2, 3, 4, 5, 6, 7],
      of: {
        0: 'paint #86c5ec',
        1: 'paint',
        role2: 'paint',
        '#c21f2e': 'lacquer rough=.1 coat=1.4 own #b01020',
        '#ff8a92': 'none',
        '#33507a': 'none',
        '#8b9dae': 'lacquer rough=.16 #e4e8ea',
        '#ffffff': 'lacquer rough=.16 #e4e8ea',
      },
    },
    puck: {
      apart: [],
      of: { '#12151d': 'rubber slab 13 edge=.25 own #0a0b0d', '#3a4150': 'none', role2: 'none' },
    },
  },
} satisfies Things;
