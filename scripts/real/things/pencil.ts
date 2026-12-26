import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.64,
  of: {},
  pictures: {
    pencil: {
      apart: [1],
      dots: 1.6,
      of: {
        // Cedar where it was sharpened, painted above that.
        '0': 'bare way=90 size=14 #dba774',
        '1': 'lacquer #f0a81c',
        '2': 'satin #26262c',
        '3': 'nickel',
        '4': 'nickel most=.05',
        '5': 'rubber #e0887c',
      },
    },
  },
} satisfies Things;
