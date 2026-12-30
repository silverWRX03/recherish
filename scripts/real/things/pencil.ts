import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.64,
  of: {},
  pictures: {
    ruler: {
      of: {
        '#e2b878': 'bare slab 12 edge=.15 way=0 size=20 tone=.6 #d9a663',
        '#c99a58': 'none',
        '#cdd3da': 'steel slab 14 edge=.1',
        '#5b4023': 'ink flat #2b2018',
        '#8a6230': 'hole',
      },
    },
    eraser: {
      of: {
        '#f7f4ee': 'rubber own rough=.7 coat=.1 #efece6',
        '#8f8b84': 'rubber own much=.4 rough=.8 coat=0 #8a867f',
        '#3f7f8c': 'paper own slab 34 edge=.35 #245963',
        '#f7ead2': 'ink own flat follows #f3e6cd',
      },
    },
    sharpener: {
      of: {
        '#c7cdd5': 'metal own slab 40 edge=.12 rough=.28 #b9bfc6',
        '#8c96a2': 'metal own flat rough=.4 #868e98',
        '#eef1f4': 'steel own slab 46 edge=.05',
        '#4d5661': 'steel own flat #4d5661',
        '#a9b2bd': 'nickel own most=.03',
        '#eccb98': 'bare own slab 5 edge=.5 size=12 #e3ba80',
        '#cfa468': 'none',
        '#d9694a': 'lacquer own most=.02 #cc5232',
      },
    },
    pencil: {
      apart: [1],
      dots: 1.6,
      of: {
        // Cedar where it was sharpened, painted above that.
        '0': 'bare way=90 size=14 #dba774',
        '1': 'lacquer #f0a81c',
        '2': 'satin #26262c',
        '3': 'nickel',
        '4': 'nickel most=.05',
        '5': 'rubber #e0887c',
      },
    },
  },
} satisfies Things;
