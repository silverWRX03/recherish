import type { Things } from '../things.ts';

// Boxwood and walnut, turned and polished.
const box = (color: string) => `wood way=90 size=26 tone=.4 ${color}`;
const dark = (color: string) => `wood way=90 size=26 tone=.5 ${color}`;
export default {
  place: 'stage',
  of: {
    '#e1b268': box('#d3a566'),
    '#e1b167': box('#d3a566'),
    '#e1b369': box('#d3a566'),
    '#ecc47e': box('#d3a566'),
    '#e0b066': box('#d3a566'),
    '#c98f47': box('#bf8c4c'),
    '#fbe7b6': box('#dfba84'),
    '#a96c2f': box('#a8783c'),
    '#7d4a1d': box('#a8783c'),
    '#4c322b': dark('#3d2116'),
    '#4a312a': dark('#3d2116'),
    '#472f28': dark('#3d2116'),
    '#563a31': dark('#3d2116'),
    '#392521': dark('#2c150d'),
    '#6d4b3e': dark('#4d2b1c'),
    '#1a0e08': 'ebony slab 16 edge=.4',
    '#a57d68': dark('#3a2116'),
    '#f0d9c6': 'none',
    '#1b1010': dark('#1c0d08'),
    '#0d0707': 'none',
    '#4b2810': 'none',
    '#fffaea': 'bone most=.006',
    // The round plate under them.
    '#5e361d': dark('#4a2614'),
    '#60371e': dark('#4a2614'),
    // Between two rings the turner's tool has cut a groove.
    '#5a3414': 'wood follows sinks much=-.9 way=90 #6b3f1a',
    '#150c0a': 'wood follows sinks much=-.9 way=90 #120705',
  },
  pictures: {
    // The mane and the cheek are carved: what was painted light stands out.
    knight: { apart: [0, 1, 2, 5, 10, 11, 12], of: { '#4b2810': 'lacquer most=.01' } },
    'back*': { apart: [0, 1, 2, 5, 10, 11, 12], of: { '#4b2810': 'lacquer most=.01' } },
    'on*': { apart: [0, 1, 2, 5, 10, 11, 12], of: { '#4b2810': 'lacquer most=.01' } },
    // The rook's crown is hollow, and dark inside.
    pieces: {
      apart: [13, 14, 15, 18, 19, 20, 21],
      of: { '#1b1010': 'ink flat #0f0704' },
    },
    // Every ring of the foot and of the collar was turned for itself: each is round, and one sees where they meet.
    home: {
      apart: [13, 14, 15, 18, 19, 20, 21, 22, 23, 24, 27, 32, 33, 34, 37, 38, 39, 40, 41, 42, 43],
    },
    boss: { of: { '#4a2a1a': 'wood flat size=24 tone=.5 #42241a' } },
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
