import type { Things } from '../things.ts';

const BLACK = 'rough=.03 #050506';

export default {
  place: 'stage',
  of: {},
  pictures: {
    grand: {
      // What is black on black, and the lines and the notes of the music, which would be taken for shades.
      apart: [26, 28, 32, 33, 34, 37],
      of: {
        // Black, polished until the lamps stand in it.
        '1': `lacquer slab 110 edge=.6 ${BLACK}`,
        '#4a4b5a': 'none',
        '#8d90a6': 'none',
        // The sounding board of spruce, far down in it, with the bridges on it; over it the plate of iron, painted gold.
        '#4a2412': 'none',
        '3': 'wood slab -58 edge=.1 sinks way=148 size=9 deep=.002 tone=.3 rough=.16 #a8733a',
        '#b9793f': 'bare slab 11 follows edge=.4 #94642f',
        '#6b3a18': 'none',
        '5': 'metal slab 18 edge=.5 rough=.34 #b88a44',
        '#e0b25f': 'metal slab 16 lifted=.035 edge=.5 rough=.34 #b88a44',
        '#6e4616': 'none',
        '#ffe6ad': 'none',
        // Strings of steel, and over them those of the bass, wound with copper, with a bridge of their own.
        '#f4efe2': 'steel round lifted=.0345 wider=1',
        '#5b4a34': 'none',
        '#a5672f': 'bare slab 8 lifted=.031 edge=.4 #94642f',
        '#5a3014': 'none',
        '#d98a4c': 'copper round lifted=.039 wider=1.5',
        '#7c3a17': 'none',
        '#8c1f25': 'felt slab 8 follows size=4 #5c0f14',
        '#8a5a1e': 'brass slab 8 lifted=.032 edge=.5',
        '#ffe2a0': 'none',
        '#dfe3ea': 'steel slab 16 lifted=.03 edge=.5',
        '#4c3c26': 'none',
        // The dampers.
        '#08080c': `lacquer slab 12 lifted=.044 edge=.4 ${BLACK}`,
        '#5d5f70': 'none',
        // In front of them the desk with the music on it, the lid over the keys, the blocks at their ends.
        '#101016': `lacquer slab 8 edge=.5 ${BLACK}`,
        '#62647a': 'none',
        '#0a0a0f': `lacquer slab 26 edge=.4 ${BLACK}`,
        '#73758c': 'none',
        '#f6efdf': 'paper slab 4 #d9d2c2',
        '#fffaf0': 'paper slab 4 #e0d9ca',
        '#8b8272': 'none',
        '#5d574d': 'ink #4a4640',
        '#1d1a1c': 'ink #14110f',
        '#0c0c12': `lacquer slab 16 edge=.5 ${BLACK}`,
        '#111118': `lacquer slab 30 edge=.4 ${BLACK}`,
        '#e6b85c': 'brass slab 14 edge=.3',
        '#5f3d10': 'none',
      },
    },
    block: {
      of: {
        '#fbf6ea': 'bone flat #f2ecdf',
        '#111118': `lacquer slab 30 edge=.4 ${BLACK}`,
        '#4a4b5a': 'none',
        '#8d90a6': 'none',
      },
    },
    note: { of: { '#7a4a12': 'none', '*': 'gold most=.08' }, bright: 1.1 },
  },
} satisfies Things;
