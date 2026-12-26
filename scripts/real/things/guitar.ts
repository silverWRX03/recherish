import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '#e7c484': 'gold',
    '#dbb16e': 'gold',
    '#ffe9b0': 'gold',
    '#edcd8f': 'gold',
  },
  pictures: {
    guitar: {
      of: {
        // Spruce, a year of growth to every fine line of it, and rosewood round it.
        '#db7e30': 'lacquer slab 60 edge=.3 skin=4 way=90 size=13 deep=1.3 rough=.18 #cb966c',
        '2': 'wood slab 58 #2a100a edge=.3 way=90 size=14',
        '#f6dfae': 'bone flat #d8c6a8',
        '4': 'wood flat #2a100a size=12 wider=5',
        '5': 'hole',
        '6': 'lacquer slab 5 #1c0a06',
        '#2a120e': 'ebony slab 26',
        '9': 'bone round',
        '10': 'wood slab 34 lifted=.019 way=90 size=12 #24110a edge=.25',
        '37': 'wood slab 40 lifted=.012 way=90 size=14 #34150c edge=.2',
        '#e6c88d': 'nickel',
        '#f8ecd2': 'bone flat',
        '#e7c484': 'gold lifted=.012',
        '#dbb16e': 'gold lifted=.012',
        '#ffe9b0': 'gold lifted=.012',
        '#edcd8f': 'gold lifted=.012',
      },
    },
    pick: {
      of: { '0': 'lacquer round much=.4 most=.07 skin=1 size=80 way=35 #c23a20', '1': 'none' },
    },
    note: { of: { '1': 'none', '*': 'gold most=.08' }, bright: 1.1 },
  },
} satisfies Things;
