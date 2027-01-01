import type { Things } from '../things.ts';

// A plume: thin strands that stand side by side, dull as feathers are, and dark at their foot.
const feather = 'hair size=12 deep=2 rough=.75 coat=.1 way=15';
const strand = 'hair follows sinks much=-.7 size=6 deep=1 rough=.8 coat=.05 way=15';
const foot = 'hair follows sinks much=-.5 rough=.8 coat=.05 way=15 role=3 #a8740f';
// The drum as it runs out into the line, whose cases have a dark edge and whose rods are plain.
const rolled = {
  role2: 'lacquer rough=.24 coat=.5 #cfcfcf',
  '#dfe5ef': 'satin own #c4c8cf',
  '#a9b3c4': 'satin own #6d747f',
};
const edge = 'plastic flat #1d212c';
const hickory = 'lacquer rough=.26 coat=.6 #c99d6e';
const sticks = {
  '#cf8f4c': 'lacquer rough=.26 coat=.6 wider=3 #a8713a',
  '#f4f6fb': 'cloth deep=.1 wider=3 #eeeeea',
};

// Hands that hold a stick in a way of their own: the same wood as the rest of somebody, and the stick in them.
const holding = {
  of: {
    role1: 'bare rough=.38 coat=.55 size=17 deep=.03 way=90 tone=.42',
    '#1c0f0a': 'bare follows sinks much=-.6 role=1 tone=.42',
    '#5b3413': 'none',
    '#ffffff': 'cloth deep=.1 #eeeeea',
  },
};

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
    '#a9b3c4': 'satin own #9aa1ad',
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
    // The pair that plays along the line: seen from afar against white, so a little thicker, and darker.
    'hit*': { of: sticks },
    ready: { of: sticks },
    'drummer-*': {
      of: {
        // A jacket and trousers of wool, white shoes and gauntlets, a hat with a plume and a shining peak.
        '#153579': 'cloth role=2',
        '#191b22': 'cloth own #17181d',
        '#23262f': 'cloth own #1b1c22',
        '#f4f5f9': 'leather size=5 #f1f1ef',
        '#b9bfce': 'leather size=5 #e2e3e6',
        '#cdd2de': 'rubber #d5d8de',
        '#d5dae6': 'cloth deep=.1 #e4e4e2',
        '#ffffff': 'cloth deep=.1 #f1f1ef',
      },
    },
    // The drum they carry: a shell and hoops in lacquer, rods of chrome, a head of white plastic.
    'drummer-chest': {
      apart: [15, 16],
      of: {
        // What it hangs on: painted aluminum over the shoulder.
        '5': 'lacquer rough=.3 #e6e7e8',
        // Its three hoops.
        '12': 'lacquer rough=.24 coat=.5',
        '14': 'lacquer rough=.24 coat=.5',
        '16': 'lacquer rough=.24 coat=.5',
        '#f7f8fc': 'lacquer rough=.12 #f1f1ef',
        // Its rods, and the cases they run in.
        '9': 'chrome much=.5 wider=.4',
        '#fbfcff': 'plastic #f1f1ef',
      },
    },
    'drummer-head': {
      of: {
        '2': feather,
        '3': feather,
        '4': strand,
        '5': foot,
        '#f7f8fc': 'cloth deep=.1 #f1f1ef',
        '#c8881a': 'none',
        '#16181f': 'lacquer own #0d0e12',
        '#ffffff': 'none',
      },
    },
    'drummer-left*': holding,
    'drummer-right': holding,
    drumstick: { of: { '#5b3413': 'none', '#ffffff': 'cloth deep=.1 #eeeeea' } },
    // The shell of that drum, as it runs out into the line.
    shell: { apart: [17, 19], of: { ...rolled, '6': edge, '8': edge } },
    // The end of it, over where the line begins.
    sleeve: {
      box: [-90, 805, 180, 192],
      apart: [11, 13],
      of: { ...rolled, '5': edge, '7': edge },
    },
    above: {
      of: {
        '2': 'lacquer rough=.24 coat=.5',
        '#f7f8fc': 'plastic slab 6 edge=.5 rough=.3 #f1f1ef',
        // A star painted on the head, and a ring round it.
        role2: 'paint',
        role3: 'paint',
      },
    },
  },
} satisfies Things;
