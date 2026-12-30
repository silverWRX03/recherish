import type { Things } from '../things.ts';

const HELMET = 'lacquer rough=.12';

export default {
  place: 'day',
  floor: '#dfe9f0',
  // The blades reach below the box.
  room: 20,
  of: {
    // Boots and gloves of leather, a stick of wood with tape round its blade. The blades of the skates and the cage are
    // of steel, but not mirrors: by day those show a lawn, and this is ice.
    '#141926': 'leather size=4 deep=.2 own',
    '#1b2130': 'leather size=4 deep=.2 own',
    '#141a29': 'cloth own',
    '#1d2436': 'cloth own',
    '#75889a': 'lacquer rough=.16 #b4bcc4',
    '#5f7387': 'lacquer rough=.16 #b4bcc4',
    '#c79a5d': 'wood size=8 deep=.01 way=66 #b07c3e',
    '#232a3a': 'cloth size=3 own #15171c',
    '#dfe7ee': 'lacquer rough=.16 #b4bcc4',
    '#12151d': 'rubber own #0a0b0d',
    '#ffffff': 'cloth follows much=.3',
  },
  pictures: {
    'body-head*': { of: { '#c8202f': HELMET, '#ffffff': 'paint' } },
    // The one in his hands: straight, and seen from the side.
    stick: { of: { '#c79a5d': 'wood size=8 deep=.01 way=90 #b07c3e' } },
    biscuit: { of: { '#12151d': 'rubber own #0a0b0d', '#3a4150': 'none' } },
    // Red posts of steel, a net of cord, and the crease as it is painted under the ice.
    net: {
      apart: [0, 1, 2, 4],
      of: {
        '#81c1ed': 'paint',
        role2: 'paint',
        '6': 'lacquer rough=.12 own #b01020',
        '#e3283a': 'lacquer rough=.12 own #b01020',
        '#ffffff': 'thread size=4 #eef0f0',
        '#8ba3b8': 'none',
      },
    },
    puck: {
      apart: [],
      of: { '#12151d': 'rubber slab 13 edge=.25 own #0a0b0d', '#3a4150': 'none', role2: 'none' },
    },
  },
} satisfies Things;
