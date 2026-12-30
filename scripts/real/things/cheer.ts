import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    role2: 'cloth deep=.12',
    role3: 'satin most=.01',
    '#ffffff': 'leather size=5 #f7f7f6',
    '#f2f4f8': 'knit size=4 deep=.2',
    '#d5dbe4': 'knit size=4 deep=.2 #cfd4dc',
    '#c4cbd6': 'rubber flat #b9bfc9',
    '#181922': 'cloth own #17181f',
    '#23242f': 'cloth own #20212a',
  },
  pictures: {
    pom: {
      of: {
        role2: 'satin slab 4 edge=.5 rough=.12 coat=1',
        role3: 'satin slab 4 edge=.5 rough=.12 coat=1',
        '#ffffff': 'satin slab 4 edge=.5 rough=.12 coat=1',
      },
    },
    'body-hand*': {
      of: {
        role2: 'satin slab 4 edge=.5 rough=.12 coat=1',
        role3: 'satin slab 4 edge=.5 rough=.12 coat=1',
        '#ffffff': 'satin slab 4 edge=.5 rough=.12 coat=1',
      },
    },
    megaphone: {
      of: {
        role2: 'lacquer',
        role3: 'lacquer flat',
        '#f4f6fb': 'lacquer flat #f7f8fb',
        '#ffffff': 'lacquer #f7f8fb',
        '#2b1a22': 'hole own',
        '#170e15': 'hole own',
        '#23242f': 'rubber own #1b1c23',
      },
    },
  },
} satisfies Things;
