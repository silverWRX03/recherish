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
        '#db7e30': 'wood slab 60 way=90 size=60 edge=.3 #d9964a',
        '2': 'wood slab 58 #2a0f08 edge=.3 way=90',
        '#f6dfae': 'bone flat',
        '5': 'hole',
        '6': 'lacquer slab 6 #1c0c08',
        '#2a120e': 'ebony slab 26',
        '9': 'bone round',
        '10': 'wood slab 34 way=90 size=30 #2b130a edge=.25',
        '37': 'wood slab 44 way=90 #3a170d edge=.2',
        '#e6c88d': 'nickel',
        '#f8ecd2': 'bone flat',
      },
    },
    pick: { of: { '0': 'plastic slab 9 edge=.6 rough=.12 coat=1', '1': 'none' } },
    note: { of: { '1': 'none', '*': 'gold most=.08' } },
  },
} satisfies Things;
