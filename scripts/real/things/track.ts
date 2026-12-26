import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.7,
  of: {
    role2: 'cloth deep=.12',
    role3: 'cloth deep=.12 most=.008',
    '#2455b6': 'cloth deep=.12 role=2',
    '#121929': 'satin own rough=.42 coat=.4 #131a2a',
    '#1b2436': 'satin own rough=.42 coat=.4 #1b2437',
    '#cfd6e2': 'leather size=5 #cdd3dd',
    '#ffffff': 'leather size=5 #f6f7f8',
  },
  pictures: {
    blocks: {
      apart: [1],
      of: {
        // The line on the ground where one starts.
        '1': 'paint slab 2 edge=.3 coat=0 rough=.9 cut #fbfaf6',
        '#8e99a6': 'steel slab 16 edge=.2 cut',
        '#dfe5ec': 'chrome flat cut',
        '#59636f': 'steel #4a5159',
        '#ffffff': 'metal slab 18 edge=.25 cut #d9dde2',
        role2: 'rubber slab 12 edge=.3 rough=.7 cut',
      },
    },
    hurdle: {
      of: {
        '#d7dde4': 'steel slab 10 edge=.4 cut',
        '#aab4bf': 'chrome cut',
        '#ffffff': 'lacquer slab 20 edge=.2 cut #f7f7f4',
        role2: 'paint rough=.06 coat=1 cut',
      },
    },
    tape: {
      of: {
        '#ffffff': 'satin slab 5 edge=.6 rough=.4 #f8f8f5',
        '#20242c': 'paint rough=.4 #16181d',
        '#fedd86': 'gold',
        '#8a5d10': 'none',
        '#fff6df': 'satin slab 5 edge=.9 #fbf5e6',
        '#e8502f': 'paint rough=.3 #e04a28',
      },
    },
  },
} satisfies Things;
