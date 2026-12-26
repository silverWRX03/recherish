import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '#a3aebf': 'chrome',
    '#667084': 'chrome',
    '#8d98ab': 'chrome',
    '#dfe6ee': 'chrome',
    '#2b3340': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    guitar: {
      // The tip of its switch.
      apart: [127],
      // White lacquer would shine so much that the team's color on it looked faded.
      bright: 0.52,
      of: {
        // A slab of wood under coats of lacquer, polished like a car, with cream binding along its edge.
        role2: 'lacquer much=.3 most=.045 lifted=.018 rough=.05',
        '59': 'lacquer much=.3 most=.014 lifted=.012 rough=.05',
        '#f3e6c8': 'bone flat #d8c6a8',
        '#7a6a48': 'none',
        // The guard under the player's fingers.
        '#f3e9d5': 'plastic slab 6 edge=.6 rough=.08 #d9cbb0',
        '#7c725c': 'plastic flat #3a3228',
        // A neck of maple, a board of rosewood, frets of nickel, dots of pearl.
        '#d79a4e': 'lacquer slab 34 lifted=.02 way=90 size=12 skin=1 tone=.4 edge=.3 #b9874f',
        '#f2c47c': 'none',
        '#331a0e': 'wood slab 9 way=90 size=12 #24110a edge=.4 rough=.25',
        '#9aa4b2': 'nickel',
        '#f3f6fa': 'none',
        '#f4efe2': 'bone flat #e9e2d2 rough=.08',
        '#8d8471': 'none',
        '#f1e8d2': 'bone slab 9',
        '#6f6551': 'none',
        // Two pickups in black rings, and the bridge behind them.
        '#07070a': 'plastic slab 12 #0b0b0d edge=.4',
        '#bec8d4': 'chrome much=.3 most=.006 lifted=.006',
        '#39424f': 'steel round',
        '#b9c2cf': 'chrome much=.3 most=.007 lifted=.004',
        '#566072': 'hole wider=1',
        '#eef2f7': 'none',
        // Knobs, the switch, and the plate the cable goes into.
        '#767d92': 'chrome slab 30 edge=.25 skin=6 size=5 deep=.2',
        '#0b0b10': 'hole wider=5',
        '#fffaf0': 'bone',
        '#dde2e9': 'chrome slab 8',
        '#0c0d12': 'hole',
      },
    },
    over: {
      of: {
        '#e8edf5': 'nickel',
        '#fbf6e9': 'bone flat #e9e2d2 rough=.08',
        '#7c725c': 'plastic #d9cbb0',
      },
    },
    pick: { of: { '0': 'none', '*': 'lacquer round much=.4 most=.07 skin=1 size=80 way=35' } },
    amp: {
      bright: 0.66,
      of: {
        '#a3aebf': 'chrome much=.3 most=.02',
        // Covered in grained cloth, with a woven front, piping round it and corners of metal.
        role2: 'leather slab 60 edge=.45 size=4 deep=.35 rough=.3',
        '#3a3d4a': 'cloth slab 8 edge=.3 size=8 deep=.7 #1b1b1f',
        '#f3e6c8': 'bone flat #d8c6a8',
        '#7d8398': 'none',
        '#cbd3dc': 'steel slab 10 edge=.3',
        // Black knobs on skirts of metal.
        '#667084': 'chrome slab 12 edge=.5',
        '#5a6074': 'plastic slab 46 edge=.4 rough=.12 #0d0d10',
        '#2b3340': 'none',
        '#0c0d12': 'hole',
        '#ff4d6d': 'glass #c4061a',
        '#15161c': 'rubber slab 30 #0c0c0e',
        '#2a2c38': 'leather size=4 #100f10',
        '#6a6f84': 'none',
      },
    },
  },
} satisfies Things;
