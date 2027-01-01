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
    // Running shoes: knitted, on a thick sole of foam.
    'body-foot-n': {
      of: {
        '#ffffff': 'foam own slab 5 edge=.5 size=5 deep=.15 #e9e9e4',
        3: 'cloth own slab 1.5 #e9e9e4',
      },
    },
    'body-foot-f': {
      of: {
        '#ffffff': 'foam own slab 5 edge=.5 size=5 deep=.15 #c9c9c4',
        3: 'cloth own slab 1.5 #c9c9c4',
      },
    },
    start: {
      apart: [2],
      // The line is chalk on the grass. The flags hang on canes.
      of: {
        '#fffdf2': 'foam slab 2 edge=.3 size=6 deep=.8 rough=.95 #e9e8dc',
        '#e9e2d2': 'lacquer #e9e2d2',
        role2: 'cloth slab 4 edge=.9 size=5',
      },
    },
    arch: {
      of: {
        role3: 'plastic round rough=.22 coat=.9',
        role2: 'plastic rough=.22 coat=.9 lifted=.04',
      },
    },
    banner: {
      of: {
        role3: 'plastic round rough=.22 coat=.9',
        1: 'plastic rough=.22 coat=.9 lifted=.04',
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
