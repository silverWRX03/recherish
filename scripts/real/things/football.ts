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
    helmet: {
      of: {
        role2: 'lacquer rough=.05 coat=1',
        role3: 'paint follows rough=.06 coat=1',
        '#a8505b': 'plastic flat role=2',
        '#1a0508': 'hole',
        '#4c0f18': 'hole flat',
        '#2b2f38': 'foam own #20242b',
        '#4d5665': 'none',
        '#dfe4ea': 'steel own rough=.2 most=.03 #d3d8de',
        '#eef1f5': 'plastic own #f1f2f3',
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
