import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    // Posts of steel, painted yellow; the wind ribbon on top; and the pad round the foot.
    '#f6c433': 'lacquer rough=.12 #d99a10',
    '#c8352e': 'satin slab 7 edge=.6',
    role2: 'leather size=5 deep=.12 rough=.34',
    '#741d29': 'leather size=5 deep=.12 rough=.34 role=2',
    role3: 'cloth follows much=.3',
  },
  pictures: {
    // A dome of hard plastic, varnished; holes to hear and to breathe; bars of steel, dipped in white.
    helmet: {
      dots: 1.5,
      apart: [4],
      of: {
        role2: 'lacquer rough=.14 coat=1 most=.6 #b0b0b0',
        role3: 'paint follows rough=.14 coat=1 #b8b8b8',
        '#a8505b': 'lacquer slab 6 edge=.9 follows rough=.11 role=2 #b0b0b0',
        '#1a0508': 'hole',
        // The sky in the varnish, high on the crown. The slots at the back. The dark rims of the snaps and the bars.
        5: 'paint follows role=2 rough=.1 coat=1 wider=3 #f2f4f6',
        8: 'hole own',
        13: 'none',
        14: 'none',
        15: 'plastic own rough=.14 coat=1 wider=2.4 #c4c8cd',
        '#2b2f38': 'foam own #20242b',
        '#4d5665': 'plastic own rough=.2 #8d939b',
        '#dfe4ea': 'plastic own rough=.2 coat=1 #b4b9c0',
        '#eef1f5': 'plastic own #e6e7e9',
      },
    },
    pads: {
      of: {
        '#eef1f5': 'plastic own most=.06 #eceeef',
        '#ffffff': 'plastic own most=.1 #f7f7f6',
        '#cbd2db': 'plastic flat own #c9cbce',
        '#8f98a5': 'plastic own flat #a4a8ae',
        '#2b2f38': 'foam own #1f232a',
        role2: 'cloth size=5 deep=.12',
        role3: 'wound size=9 deep=.4',
      },
    },
  },
} satisfies Things;
