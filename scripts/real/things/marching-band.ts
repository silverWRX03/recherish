import type { Things } from '../things.ts';

const wool = 'cloth deep=.14';
// A plume: thin strands that stand side by side, dull as feathers are.
const feather = 'hair size=12 deep=2 rough=.75 coat=.1';
const strand = 'hair follows sinks much=-.7 size=6 deep=1 rough=.8 coat=.05';
const foot = 'hair follows sinks much=-.5 rough=.8 coat=.05 role=3 #a8740f';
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
    '#e3a42b': 'brass',
    '#7d4c0f': 'brass',
    '#dfe5ee': 'silver',
    '#fbe6a4': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    front: {
      of: {
        '#f5f6fa': 'leather size=9 deep=.12 rough=.3 #f4f4f3',
        '#c3cadb': 'leather size=9 deep=.12 rough=.3 #dfe1e5',
        role2: 'cloth slab 6 edge=.6 deep=.08',
        role3: 'gold',
        '30': `${feather} way=95`,
        '31': `${feather} way=95`,
        '32': `${feather} way=95`,
        // Its strands, and the dark ones at its foot.
        '33': `${strand} way=95`,
        '34': `${foot} way=95`,
        '#f7f8fc': 'lacquer #f7f7f5',
        '22': 'cloth deep=.08',
        '#14161d': 'lacquer own #0a0b0e',
        '#cfd6e4': 'silver',
      },
    },
    'body-head': {
      of: {
        '2': `${feather} way=17`,
        '3': `${feather} way=17`,
        '4': `${strand} way=17`,
        '5': `${foot} way=17`,
      },
    },
    trumpet: { dots: 3 },
    above: {
      of: {
        role3: 'hair size=12 deep=1',
        '#f7f8fc': 'leather size=9 deep=.12 rough=.3 #f4f4f3',
        '#12141b': 'lacquer own #0f1015',
      },
    },
  },
} satisfies Things;
