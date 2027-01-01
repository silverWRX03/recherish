import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'chrome',
    '#2b3340': 'none',
    '#39424f': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    guitar: {
      // The family's color is laid on gray under much light, so that the lamps mirrored in the lacquer stand out from it.
      // All that is not theirs is darker here than it looks.
      bright: 2.1,
      apart: [24, 51, 59],
      rays: 300,
      of: {
        // The long light of a lamp along its upper edge.
        '14': 'lacquer flat role=2 rough=.07 coat=4 #929292',
        // A slab of wood under coats of lacquer, polished like a car, with cream binding along its edge.
        role2: 'lacquer much=.5 most=.045 lifted=.012 rough=.07 coat=4 #707070',
        // The head, as far as its drawn edge: there the strings come out from under it.
        '23': 'lacquer much=.5 most=.045 lifted=.012 rough=.07 coat=4 role=2 wider=8 #707070',
        '#f3e6c8': 'bone flat #8f8168',
        '#7a6a48': 'none',
        // The guard under the player's fingers, and the screws that hold it.
        '#f3e9d5': 'plastic slab 6 edge=.6 rough=.08 #918670',
        '#7c725c': 'plastic flat #302921',
        '#b2bccb': 'chrome much=.6 #cccdcd',
        // A neck of maple that stands over the body, a board of rosewood, frets of nickel, dots of pearl.
        '#d79a4e': 'lacquer slab 26 lifted=.054 way=90 size=12 skin=1 tone=.4 edge=.3 #7a542e',
        // So little of the neck is seen beside the board that it goes by the color of its edge: an even one all along.
        '#5e3a16':
          'lacquer slab 26 lifted=.054 way=90 size=12 skin=1 tone=.4 edge=.3 wider=3 #7a542e',
        '#331a0e': 'wood slab 12 lifted=.064 way=90 size=12 #190a05 edge=.4 rough=.25 coat=.3',
        '#9aa4b2': 'nickel #c7c6c1',
        '#f3f6fa': 'none',
        '#f4efe2': 'bone flat #a7a194 rough=.08',
        '#8d8471': 'none',
        '#f5ecd6': 'bone slab 14 lifted=.068 edge=.5 #aba393',
        '#f1e8d2': 'none',
        '#6f6551': 'none',
        // Two pickups under covers of metal in black rings, each with its row of screws, and the bridge behind them.
        '#15161c': 'plastic slab 16 #080809 edge=.4 coat=.4',
        '#07070a': 'none',
        '#bec8d4': 'chrome much=.3 most=.008 lifted=.054 #cccdcd',
        // Darker than the cover they come up through, or nobody would see them under the strings.
        '#c4ccd7': 'steel much=1 rough=.2 lifted=.058 #6a6c72',
        '#b9c2cf': 'chrome much=.3 most=.007 lifted=.052 #cccdcd',
        '#566072': 'hole wider=1',
        '#eef2f7': 'none',
        // Knobs, the switch, and the plate the cable goes into.
        '#8b96a8': 'chrome slab 12 edge=.6 #cccdcd',
        '#4a4f60': 'plastic slab 40 edge=.35 rough=.1 coat=.45 #121317',
        '#2a2d38': 'none',
        '#767d92': 'none',
        '#f7f3e6': 'ink #efe8d6',
        '#0b0b10': 'hole',
        '#dfe6ee': 'chrome round lifted=.066 #cccdcd',
        '#fffaf0': 'bone lifted=.072',
        '#dde2e9': 'chrome slab 8 #cccdcd',
        '#a2adbd': 'chrome slab 12 edge=.5 #cccdcd',
        '#0c0d12': 'hole',
        // The buttons that turn the strings tighter.
        '#a9b3c2': 'chrome much=.4 lifted=.012 #cccdcd',
      },
    },
    over: {
      of: {
        '#7c725c': 'none',
        // The arm, and the tip one holds it by.
        '#a3aebf': 'chrome much=.6 wider=2',
        '19': 'plastic #d9cbb0',
        '#b4bfcd': 'chrome slab 16 edge=.6',
        '#6c7789': 'none',
        '#1c212b': 'hole',
        '#98a3b4': 'chrome slab 14 edge=.6',
        '#cfd7e2': 'chrome slab 26 edge=.4',
        '#262b35': 'hole',
      },
    },
    pick: {
      bright: 2.3,
      of: { '0': 'none', role3: 'lacquer round much=.6 most=.14 rough=.08 coat=4 #707070' },
    },
    amp: {
      bright: 0.66,
      of: {
        '#a3aebf': 'chrome much=.3 most=.02',
        // Covered in grained cloth, with a woven front, piping round it and corners of metal.
        role2: 'leather slab 60 edge=.45 size=4 deep=.35 rough=.3',
        '#3a3d4a': 'cloth slab 8 edge=.3 size=8 deep=.7 #1b1b1f',
        '#f3e6c8': 'bone flat #a8977a',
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
