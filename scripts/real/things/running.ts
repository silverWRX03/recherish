import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    role2: 'cloth deep=.12',
    role3: 'cloth deep=.12 most=.008',
    '#bd3d17': 'cloth deep=.12 role=2',
    '#182338': 'satin own rough=.5 coat=.25 #192439',
    '#22304a': 'satin own rough=.5 coat=.25 #22304a',
    '#c9a11f': 'knit size=4 deep=.2 #b8861a',
    '#ffd23f': 'knit size=4 deep=.2 #f8b522',
    // The number on the chest, and the stripe on a shoe.
    '#ffffff': 'paper slab 2 #fafaf7',
    '#3a3a44': 'ink',
    // The watch.
    '#14161c': 'rubber own #14161c',
    '#dfe6ee': 'lacquer #dfe6ee',
  },
  pictures: {
    start: {
      of: { '#e9e2d2': 'lacquer #e9e2d2', role2: 'cloth slab 4 edge=.9 size=5' },
    },
    arch: {
      of: { role3: 'satin rough=.4 coat=.4 most=.03', role2: 'satin rough=.4 coat=.4 flat cut' },
    },
    banner: {
      of: {
        role3: 'satin rough=.4 coat=.4 most=.03',
        role2: 'cloth slab 10 size=7 edge=.6',
        '#ffffff': 'cloth flat size=7 #f9f9f5',
        '#20242c': 'ink #16181d',
      },
    },
    bush: {
      apart: [1, 2, 3, 4],
      of: {
        '#2a5c2c': 'leather size=17 deep=2.4 rough=.6 coat=.25 #122c0c',
        '#3c7f38': 'leather size=15 deep=2.4 rough=.6 coat=.25 much=.6 #1c4013',
        '#62a94c': 'leather size=13 deep=2.4 rough=.6 coat=.25 much=.5 #2c5a1c',
        '#fff3d6': 'satin rough=.5 #fff6df',
      },
    },
  },
} satisfies Things;
