import type { Things } from '../things.ts';

// A room makes bare metal as dark as its ceiling: brushed aluminum is duller, and lighter.
const ALU = 'metal rough=.42 edge=.35 #b9c1ca';
export default {
  place: 'room',
  bright: 0.64,
  of: {
    // Bumpers are covered in cloth; the frame is aluminum.
    role2: 'cloth round most=.07 size=5 #b0b0b0',
    role3: 'paper round',
    '#aab6c5': `${ALU} slab 10`,
    '#e3e9f0': 'none',
    '#28323f': 'none',
    '#2b3440': 'plastic slab 6',
    // The wheels are rubber, each in a ring with teeth.
    '#48566a': 'rubber slab 8 edge=.9 #3a4048',
    '#6b7889': 'metal slab 5 rough=.4 #7d8894',
    '#262b36': 'plastic slab 7 edge=.3 #1d2028',
    '#0b0e14': 'none',
    '#0e1116': 'rubber',
    '#10161d': 'plastic slab 5',
    '#d8322a': 'rubber',
    '#ffcf3a': 'rubber',
    '#fcca2c': 'satin round most=.08 rough=.3 #d98a06',
    '#2a2110': 'ink',
    '#1c7a55': 'satin slab 5',
    '#0a2c1f': 'none',
    '#dfe6ee': 'metal slab 4 rough=.3 #cdd4db',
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
    // The upper arm of the gripper is known by its number: most of what one sees of it is its shine.
    'drive*': { dots: 0.66, views: 12, of: { '102': `${ALU} slab 10` } },
    home: { dots: 0.66, views: 8, of: { '108': `${ALU} slab 10` } },
    dock: {
      of: {
        '1': 'metal slab 26 edge=.3 rough=.42 #b9c1ca',
        '3': 'rubber slab 10 #2a323c',
        // The tread of the plate stands up.
        '#566579': 'metal follows much=1.3 rough=.35 #a3afbd',
        '#ffcd2e': 'paint #e5a512',
        '#aab6c5': 'paint #c9d2dc',
        '#6b7889': 'metal slab 9 edge=.6 rough=.4 #9aa4af',
        '#55606f': 'metal slab 5 edge=.5 rough=.35 #6f7a87',
        '#e3e9f0': 'none',
      },
    },
    hook: {
      of: {
        '#e3e9f0': 'metal slab 14 edge=1 rough=.3 #d4dae1',
        '#dfe5ec': 'metal round rough=.25 #e6ebf0',
      },
    },
  },
} satisfies Things;
