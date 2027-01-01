import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    // The rug it stands on, woven dark, so that it doesn't walk away while it is played.
    '#27305c': 'cloth slab 8 size=9 deep=.6 #171b2f',
    '#151b3a': 'none',
    '#d9b25c': 'cloth flat follows size=9 deep=.6 #80643a',
    '#a33a4a': 'cloth flat follows size=9 deep=.6 #541722',
    '#66707c': 'chrome',
    '#dfe5ec': 'chrome',
    '#a4aeba': 'chrome',
    '#8f99a6': 'chrome',
    '#ffffff': 'chrome',
    '#22262d': 'chrome',
    '#d9a036': 'bronze',
    '#fff3c2': 'none',
    '#4f3008': 'none',
    // Shells in deep red lacquer, white heads, black feet.
    '#cf1f34': 'lacquer rough=.04 #8c0d1e',
    '#8a0f20': 'lacquer rough=.04 #8c0d1e',
    '#ffc2bd': 'none',
    '#f1ece0': 'plastic much=.15 most=.015',
    '#fbf8f0': 'plastic',
    '#33333e': 'leather #151417',
    '#101014': 'rubber',
    // Sticks of hickory, their grips wound with black tape.
    '#dfae6c': 'lacquer rough=.26 coat=.6 #b98a62',
    '#b27a3d': 'none',
    '#23232b': 'rubber #131316',
    '#5c5c6b': 'none',
  },
  pictures: {
    kit: {
      // The bells of the cymbals.
      apart: [22, 33, 65],
      // A cymbal seen from its side is a thin plate.
      of: {
        '#d9a036': 'bronze much=.3 most=.008',
        '12': 'bronze most=.02',
        '18': 'bronze most=.02',
        '37': 'bronze most=.02',
      },
    },
    // The bright ring that holds the head of the bass drum, inside its wooden hoop.
    front: { apart: [73] },
    crash: {
      // The bell in the middle of it, and the felt under the nut.
      apart: [27, 29],
      of: {
        '*': 'bronze much=.5 most=.05',
        '#d3972e': 'bronze much=.16 most=.035',
        '#7a4b0e': 'none',
        '#08080b': 'none',
        '#1b1b22': 'felt slab 10 #121214',
        '#a4aeba': 'chrome',
        '#dfe5ec': 'chrome',
        '#ffffff': 'none',
      },
    },
  },
} satisfies Things;
