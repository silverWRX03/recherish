import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.64,
  of: {
    // Bumpers are covered in cloth; the frame is aluminum.
    role2: 'cloth size=5',
    role3: 'paper round',
    '#aab6c5': 'steel slab 10',
    '#e3e9f0': 'steel slab 10',
    '#28323f': 'none',
    '#2b3440': 'plastic slab 6',
    '#48566a': 'steel',
    '#6b7889': 'rubber #22262c',
    '#0b0e14': 'rubber',
    '#0e1116': 'rubber',
    '#10161d': 'plastic slab 5',
    '#d8322a': 'rubber',
    '#ffcf3a': 'rubber',
    '#fcca2c': 'lacquer',
    '#2a2110': 'ink',
    '#1c7a55': 'satin slab 5',
    '#0a2c1f': 'none',
    '#dfe6ee': 'steel slab 4',
    '#ffd76a': 'gold',
    '#6fd6a8': 'gold flat',
    '#5a6678': 'steel',
    '#8b9bb2': 'steel',
    '#fff6cf': 'glow',
    '#c9a13a': 'none',
    '#ff9d1c': 'lacquer',
  },
  pictures: {
    // Sixteen ways round would be more than a saved keepsake has room for, and nobody sees the difference.
    'drive*': { dots: 0.66, views: 12 },
    home: { dots: 0.66, views: 8 },
    dock: {
      of: {
        '1': 'steel slab 26',
        '3': 'rubber slab 10 #2a323c',
        '#ffcd2e': 'paint',
        '7': 'paint #c9d2dc',
        '9': 'steel',
        '#6b7889': 'steel',
        '#e3e9f0': 'chrome',
      },
    },
  },
} satisfies Things;
