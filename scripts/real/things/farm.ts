import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    role2: 'lacquer',
    role3: 'lacquer',
    '#4c2d1b': 'foam #4a2a18',
    '#23130a': 'foam #2a160c',
    '#9c6d47': 'foam #6d4426',
    '#5b2008': 'steel',
    '#5c656e': 'steel',
    '#98a3ad': 'steel',
    '#d5dde4': 'chrome',
    '#666c74': 'steel',
    '#ffffff': 'felt',
    '#d9641f': 'lacquer',
    '#a8430f': 'lacquer',
    '#3d4147': 'rubber',
    '#34383d': 'rubber',
    '#565b62': 'rubber',
    '#4a4e55': 'rubber',
    '#121316': 'rubber',
    '#0d1c24': 'rubber',
    '#0b0c0d': 'rubber',
  },
  pictures: {
    'drive*': { views: 12 },
    // Seen from above: grass and gravel are flat, and only the roofs stand up.
    yard: {
      of: {
        '0': 'felt slab 5 size=9 deep=1 #5f7f35',
        '2': 'foam flat size=7 #b99a68',
        '3': 'none',
        '4': 'steel round #b9c2c6',
        '6': 'steel most=.02',
        '#b43f2a': 'satin slab 30 edge=.9',
        '#3d0f0a': 'none',
        '#fff6e4': 'satin flat 4',
        '#e3bb63': 'hair slab 20 size=5',
        '#33491f': 'none',
      },
    },
    dust: { of: { '*': 'hair #e2c069' } },
  },
} satisfies Things;
