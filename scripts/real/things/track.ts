import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.7,
  of: {
    role2: 'cloth deep=.12',
    role3: 'cloth deep=.12 most=.008',
    '#1c4596': 'cloth deep=.12 role=2',
    '#121929': 'satin own rough=.42 coat=.4 #131a2a',
    '#1b2436': 'satin own rough=.42 coat=.4 #1b2437',
    '#cfd6e2': 'leather size=5 #cdd3dd',
    '#ffffff': 'leather size=5 #f6f7f8',
  },
  pictures: {
    // A spiked shoe: the hard plate under the front of the foot, the spikes of steel, the laces.
    'body-foot-*': {
      of: {
        '#2f3a4c': 'plastic own slab 3 edge=.4 rough=.2 coat=.8 #27303f',
        '#8a94a2': 'steel #aab2bd',
      },
    },
    blocks: {
      apart: [1, 9],
      of: {
        // The line on the ground where one starts.
        '1': 'paint slab 2 edge=.3 coat=0 rough=.9 cut #fbfaf6',
        '#aab4bf': 'metal slab 18 edge=.25 cut rough=.34 #a9b0b8',
        '#eef1f5': 'none',
        '#4b5563': 'hole cut',
        '#59636f': 'steel #6b737d',
        '#20242c': 'plastic own slab 20 edge=.3 rough=.4 coat=.3 #1b1f26',
        '#dfe5ec': 'metal slab 22 edge=.25 cut rough=.3 #c3c9d0',
        role2: 'rubber slab 8 edge=.3 rough=.6 cut',
        '#16336f': 'rubber sinks follows much=-.9 role=2 #6f6f6f',
      },
    },
    hurdle: {
      of: {
        // Square tubes of steel, weights that slide on them, caps of rubber, and a bar of varnished wood.
        '#b4bdc7': 'metal slab 11 edge=.3 cut rough=.32 #a9b0b8',
        '#eef1f5': 'none',
        '#20242c': 'plastic own slab 14 edge=.4 rough=.5 coat=.2 #1a1d22',
        '#4b5563': 'metal slab 20 edge=.25 cut rough=.45 #4a515b',
        '#8e99a6': 'metal round rough=.3 #a0a8b1',
        '#ffffff': 'lacquer slab 22 edge=.25 cut lifted=.2 rough=.14 #e9e8e4',
        role2: 'paint rough=.14 coat=1 cut',
      },
    },
    tape: {
      of: {
        // The line on the ground, two stands of steel, and the tape between them, torn: satin with a pale stripe.
        '#ffffff': 'paint slab 2 edge=.3 coat=0 rough=.9 cut #fbfaf6',
        '#4b5563': 'metal slab 14 edge=.4 rough=.45 #4a515b',
        '#dfe5ec': 'metal slab 90 edge=.3 rough=.3 #c3c9d0',
        role2: 'satin slab 6 edge=.7 cut',
        '#fff6df': 'paint rough=.4 cut #fbf5e6',
      },
    },
  },
} satisfies Things;
