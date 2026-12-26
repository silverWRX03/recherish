import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {},
  pictures: {
    grand: {
      // The strings, which would be taken for shines, and the blocks at both ends of the keys.
      apart: [8, 14],
      of: {
        // Black, polished until the lamps stand in it.
        '#22222c': 'lacquer slab 110 edge=.6 rough=.03 #050506',
        '#0b0b10': 'lacquer slab 26 edge=.3 rough=.03 #050506',
        '#4a4b5a': 'none',
        // The well in it: the sounding board far down, the iron plate over it, painted gold.
        '3': 'lacquer slab -70 edge=.1 sinks skin=1 way=90 size=16 #5a3018',
        '#daad61': 'metal slab 20 edge=.4 rough=.3 #b58c4c',
        '#5b3416': 'lacquer slab -22 edge=.2 sinks skin=1 way=90 size=16 #6b3c1e',
        '#fff3cf': 'steel round lifted=.03',
        '#6e4218': 'felt slab 8 follows size=4 #5c0f14',
        // The desk with the music on it.
        '#0a0a0e': 'lacquer slab 40 edge=.3 rough=.03 #050506',
        '#5a5b6b': 'none',
        '#fbf6ea': 'paper slab 4 lifted=.055 #d9d2c2',
        '#8a8478': 'ink #4a4640',
      },
    },
    note: { of: { '#7a4a12': 'none', '*': 'gold most=.08' }, bright: 1.1 },
  },
} satisfies Things;
