import type { Things } from '../things.ts';

export default {
  place: 'day',
  floor: '#b5683f',
  of: {
    // Black leather with a brown pocket, which is a hollow, and laces of rawhide.
    '#2f2722': 'leather size=10 deep=.5 rough=.34 #1c1613',
    '#322a25': 'leather size=6 deep=.3 rough=.34 #1c1613',
    '#824c27': 'leather follows sinks much=-.2 size=10 deep=.5 rough=.3 #40200d',
    '#804b26': 'leather follows sinks much=-.25 size=6 deep=.3 rough=.3 #40200d',
    '#f0d9a8': 'leather size=4 deep=.2 #b08650',
    '#d3d5dc': 'cloth',
    '#fbfaf4': 'cloth',
    '#121217': 'rubber',
    '#1b1b22': 'leather size=5 deep=.2',
    '#e9e9ee': 'leather size=5 deep=.15',
  },
  pictures: {
    mitt: {
      apart: [2, 5],
      of: { '4': 'thread', '5': 'thread' },
    },
  },
} satisfies Things;
