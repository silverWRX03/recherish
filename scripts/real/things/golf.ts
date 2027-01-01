import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {},
  pictures: {
    driver: {
      apart: [3, 5, 9],
      of: {
        // A shaft of varnished graphite, and a face of bare metal.
        '#5c6673': 'lacquer own #6d7785',
        '#c9d1db': 'paint own flat #c6ccd4',
        '#ffffff': 'paint own flat',
        '#22262e': 'rubber rough=.65 #0d0f13',
        '#5b6472': 'rubber follows much=.3 #0a0b0e',
        '#212732': 'lacquer #0b0d13',
        role2: 'lacquer',
        role3: 'paint',
      },
    },
    green: {
      of: {
        '#9ad16d': 'hair flat own rough=.95 coat=.03 size=3 deep=1 way=25 #4f6d2e',
        '#213016': 'hole',
        '#5c7d3e': 'none',
        // The line round the flag.
        6: 'none',
        '#c9ced6': 'lacquer #e6e6e0',
        '#c02928': 'cloth slab 9 edge=.8 size=4 role=2 #d4d4d4',
        role2: 'cloth slab 9 edge=.8 size=4 #d4d4d4',
        '#ffd76a': 'brass',
      },
    },
    lip: {
      of: {
        '#a3d977': 'hair flat own rough=.95 coat=.03 size=3 deep=1 way=25 #4f6d2e',
        '#f4f8ec': 'plastic flat',
      },
    },
  },
} satisfies Things;
