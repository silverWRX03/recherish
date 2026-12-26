import type { Things } from '../things.ts';

const feather = 'foam size=30 deep=1.5 rough=.9 coat=.05';
const hickory = 'lacquer rough=.26 coat=.6 #c99d6e';

export default {
  // A parade, down the middle of a street in the sun.
  place: 'day',
  floor: '#74777b',
  of: {
    role2: 'cloth deep=.14',
    role3: 'satin rough=.25 most=.012',
    '#f7f8fc': 'plastic #f1f1ef',
    '#c3cadb': 'none',
    '#dfe5ef': 'chrome much=.3',
    '#a9b3c4': 'satin own #c3c9d0',
    '#5a6478': 'none',
    '#262b3a': 'none',
    // Sticks of hickory, their grips wound with white tape.
    '#cf8f4c': hickory,
    '#9c6430': 'none',
    '#d99f5c': hickory,
    '#e8b878': hickory,
    '#f4f6fb': 'cloth deep=.1 #eeeeea',
  },
  pictures: {
    drummer: {
      of: {
        // Wool trousers, white shoes and gloves, a hat with a plume and a shining peak.
        '#191b22': 'cloth own #17181d',
        '#23262f': 'cloth own #1b1c22',
        '#f4f5f9': 'leather size=5 #f1f1ef',
        '#b9bfce': 'leather size=5 #e2e3e6',
        '#d5dae6': 'cloth deep=.1 #eeeeec',
        '#ffffff': 'cloth deep=.1 #f1f1ef',
        '#16181f': 'lacquer own #0d0e12',
        '13': 'none',
        '37': feather,
        '38': feather,
        // The drums that are carried: shells in lacquer.
        '17': 'lacquer rough=.06',
        '#dfe5ef': 'leather size=5 #eeeeec',
        '21': 'chrome slab 5 edge=.2',
        '#e3e6ee': 'plastic #f1f1ef',
      },
    },
    above: {
      of: {
        '2': 'lacquer rough=.06',
        '#f7f8fc': 'plastic slab 6 edge=.5 rough=.3 #f1f1ef',
        // A star painted on the head, and a ring round it.
        role2: 'paint',
        role3: 'paint',
      },
    },
  },
} satisfies Things;
