import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    // Boxwood and walnut, turned and polished.
    '#e1b268': 'wood way=90 size=26 tone=.4 #d3a566',
    '#e1b167': 'wood way=90 size=26 tone=.4 #d3a566',
    '#e1b369': 'wood way=90 size=26 tone=.4 #d3a566',
    '#ecc47e': 'wood way=90 size=26 tone=.4 #d3a566',
    '#e0b066': 'wood way=90 size=26 tone=.4 #d3a566',
    '#c98f47': 'wood way=90 size=26 tone=.4 #bf8c4c',
    '#fbe7b6': 'wood way=90 size=26 tone=.4 #dfba84',
    '#a96c2f': 'wood way=90 size=26 tone=.4 #a8783c',
    '#7d4a1d': 'wood way=90 size=26 tone=.4 #a8783c',
    '#4c322b': 'wood way=90 size=26 tone=.5 #3d2116',
    '#4a312a': 'wood way=90 size=26 tone=.5 #3d2116',
    '#472f28': 'wood way=90 size=26 tone=.5 #3d2116',
    '#563a31': 'wood way=90 size=26 tone=.5 #3d2116',
    '#392521': 'wood way=90 size=26 tone=.5 #2c150d',
    '#6d4b3e': 'wood way=90 size=26 tone=.5 #4d2b1c',
    '#1a0e08': 'ebony slab 16 edge=.4',
    '#4b2810': 'lacquer most=.01',
    '#fffaea': 'bone most=.006',
  },
  pictures: {
    // The mane and the cheek are carved: what was painted light stands out.
    knight: { apart: [10, 11, 12] },
    'back*': { apart: [10, 11, 12] },
    'on*': { apart: [10, 11, 12] },
    tile: {
      of: {
        '0': 'ebony slab 7 edge=.5',
        '1': 'wood flat size=24 tone=.5 #d9b98a',
        '2': 'wood flat size=24 tone=.5 #42241a',
      },
      dots: 2,
      bright: 0.75,
    },
  },
} satisfies Things;
