import type { Things } from '../things.ts';

const leotard = 'satin rough=.2 coat=.9';
export default {
  place: 'stage',
  of: {
    role2: leotard,
    '#b5305b': `${leotard} role=2`,
    role3: 'satin rough=.2 coat=.9 most=.008',
    // Chalk, rubbed in up to over the wrists.
    '#fbf7ef': 'foam flat size=3 deep=.5 rough=1 coat=0 #f3efe6',
  },
  pictures: {
    // A landing mat: one color, seams between the panels, and a side with handles and holes for the air.
    mat: {
      of: {
        1: 'leather most=.05 size=11 deep=.22 rough=.42 coat=.5 role=3 #b4b4b4',
        2: 'leather sinks follows much=-.8 role=3 #3c3c3c',
        3: 'cloth own #efe6c8',
        4: 'hole own',
      },
    },
    // A vault board: layers of wood, a carpet glued on, and a stripe to hit.
    springboard: {
      of: {
        '#c9935c': 'bone own slab 26 edge=.3 rough=.34 coat=.6 #96724c',
        '#8a5a30': 'bone own sinks follows much=-.6 #5f3a1c',
        '#a3acba': 'felt own slab 7 edge=.3 size=5 deep=.5 #6f7785',
        '#bcc4cf': 'felt own slab 7 edge=.3 size=5 deep=.5 #6f7785',
        '#e3e7ee': 'thread own flat #c9ced6',
        role3: 'felt slab 1.5 size=5 deep=.4 edge=.2',
      },
    },
  },
} satisfies Things;
