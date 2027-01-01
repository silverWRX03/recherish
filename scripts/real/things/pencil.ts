import type { Things } from '../things.ts';

const tick = 'ink flat #2b2018';
export default {
  place: 'room',
  bright: 0.64,
  of: {},
  pictures: {
    // Maple with a strip of brass let into its edge.
    ruler: {
      of: {
        '#e2b878': 'bare slab 12 edge=.15 way=0 size=20 tone=.6 #d08f4a',
        '#a87a3c': 'none',
        '#94702a': 'none',
        '#c99a58': 'none',
        '#d8b25a': 'brass slab 14 edge=.1 rough=.2',
        '#4a3319': tick,
        '#8a6230': 'hole',
      },
    },
    eraser: {
      of: {
        '#f7f4ee': 'rubber own rough=.7 coat=.1 #efece6',
        '#a9a294': 'none',
        '#8f8b84': 'rubber own much=.4 rough=.8 coat=0 #8a867f',
        '#3f7f8c': 'paper own slab 34 edge=.35 #245963',
        '#f7ead2': 'ink own flat follows cut #f3e6cd',
      },
    },
    // A block of light metal, a steel blade, one screw. Flat metal would mirror the dark ceiling, so this is a pale gloss.
    sharpener: {
      apart: [3, 5, 6, 7, 10, 13],
      of: {
        '#c7cdd5': 'satin own slab 44 edge=.35 rough=.3 #878e96',
        '#6f7883': 'none',
        '#8c96a2': 'satin own sinks much=-.6 rough=.4 #565c64',
        '#3a3430': 'hole',
        '#eef1f4': 'lacquer own slab 6 edge=.5 rough=.1 #e6eaee',
        '#a3acb7': 'ink own flat #a9b1ba',
        '#a9b2bd': 'nickel own most=.05',
        '#4d5661': 'hole',
        '#eccb98': 'bare own slab 5 edge=.5 size=12 tone=.5 #c98f58',
        '#b78a50': 'none',
        '#cfa468': 'ink flat #a06c38',
        '#eeb03a': 'lacquer own most=.012 #cc7405',
      },
    },
    // Six sides: the flat one on top, and the two beside it falling away. Cedar where it was sharpened.
    pencil: {
      apart: [2],
      dots: 1.6,
      of: {
        '#f3d6ae': 'bare way=90 size=14 #dba774',
        '#c9986a': 'none',
        '#f8c755': 'lacquer slab 19 edge=.9 #cc7405',
        '#cf8f28': 'lacquer flat #b66004',
        '#b0711a': 'lacquer flat #a05003',
        '#2b2b33': 'satin #26262c',
        '#c1beba': 'metal slab 21 edge=1 rough=.3 #d5d1c8',
        '#6f6b67': 'nickel most=.05',
        '#77736f': 'ink flat #6e6a64',
        '#db847c': 'rubber slab 18 edge=1 #d8685c',
      },
    },
  },
} satisfies Things;
