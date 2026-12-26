import type { Things } from '../things.ts';

const wool = 'cloth deep=.14';
const feather = 'hair size=13 deep=1 rough=.5 coat=.3';
export default {
  // In the evening, under the lamps.
  place: 'stage',
  of: {
    role2: wool,
    // Braid of thread, and buttons.
    role3: 'satin rough=.25 most=.012',
    '#d5dae6': 'cloth deep=.1 #d3d7e0',
    '#f7f8fc': 'cloth deep=.1 #f6f7f9',
    '#c3cadb': 'leather size=5 #c6ccd8',
    '#101218': 'leather own #111217',
    '#191b22': 'cloth own #191b21',
    '#23262f': 'cloth own #23262e',
    '#262b3a': 'none',
    '#16181f': 'lacquer own #0d0e12',
    '#8791a6': 'none',
    '#98a3b9': 'none',
    '#e3a42b': 'brass',
    '#7d4c0f': 'brass',
    '#dfe5ee': 'silver',
    '#fbe6a4': 'none',
  },
  pictures: {
    'step*': { apart: [28] },
    ready: { apart: [28] },
    won: { apart: [28] },
    front: {
      of: {
        '#f5f6fa': 'leather size=9 deep=.12 rough=.3 #f4f4f3',
        '#c3cadb': 'leather size=9 deep=.12 rough=.3 #dfe1e5',
        role2: 'satin slab 6 edge=.6',
        role3: 'gold',
        '30': `${feather} way=100 much=.5`,
        '31': `${feather} way=100 much=.5`,
        '32': `${feather} way=70`,
        '33': `${feather} way=70`,
        '#f7f8fc': 'lacquer #f7f7f5',
        '22': 'lacquer',
        '#14161d': 'lacquer own #0a0b0e',
        '#cfd6e4': 'silver',
      },
    },
    above: {
      of: {
        role3: 'hair size=12 deep=1',
        '#f7f8fc': 'leather size=9 deep=.12 rough=.3 #f4f4f3',
        '#12141b': 'lacquer own #0f1015',
      },
    },
  },
} satisfies Things;
