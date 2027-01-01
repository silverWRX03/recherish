import type { Things } from '../things.ts';

const vest = 'satin rough=.3 coat=.6';
export default {
  place: 'stage',
  of: {
    role2: vest,
    role3: `${vest} most=.01`,
    '#ac2134': `${vest} role=2`,
    // The long white trousers.
    '#f7f4ec': 'knit size=3 deep=.08 #f6f3ea',
    '#cfd2d6': 'knit size=3 deep=.08 #cdd0d3',
    // Chalk, rubbed in up to over the wrists.
    '#fbf7ef': 'foam flat size=3 deep=.5 rough=1 coat=0 #f3efe6',
  },
  pictures: {
    // Landing mats: one color, seams between the panels, and a side with handles and holes for the air.
    mat: {
      of: {
        1: 'leather most=.05 size=11 deep=.22 rough=.42 coat=.5 #2f4f8e',
        2: 'leather sinks follows much=-.8 #1a2d55',
        3: 'cloth #8fa2c8',
        4: 'steel',
      },
    },
    // The rails are wood, neither varnished nor polished, on posts of steel.
    floor: {
      of: {
        1: 'leather most=.05 size=11 deep=.22 rough=.42 coat=.5 #2f4f8e',
        3: 'leather sinks follows much=-.8 #1a2d55',
        4: 'steel',
        5: 'steel',
        6: 'none',
        7: 'bare cut size=14 deep=.03 tone=.45 rough=.45 coat=.2 lifted=.04 #b88f68',
        8: 'steel slab 14 edge=.3 lifted=.05',
        9: 'none',
        10: 'none',
      },
    },
  },
} satisfies Things;
