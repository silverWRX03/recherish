import type { Things } from '../things.ts';

// Silk: it shines, and light comes through where it is thrown up.
const silk = 'satin slab 7 edge=.9 rough=.24 coat=.7 thin=.4';
// What she wears: a top that stretches, a sash and a scarf of the flag's own cloth, soft shoes of leather.
const dressed = {
  role2: 'satin rough=.3',
  role3: 'satin rough=.3',
  '#c98518': 'none',
  '#fff8ea': 'satin rough=.3 #fff6e6',
  '#241a33': 'cloth own #231a31',
  '#1d0f26': 'cloth own #1c1427',
  '#cdb497': 'leather size=5 #c9ae8e',
  '#a58c70': 'rubber flat #94795c',
};
// The moon is a prop: a board, painted, with two rings and a lighter face.
const moon = {
  '#a46db6': 'paint slab 14 edge=.3 coat=.15 rough=.6 #66488a',
  '#b683c6': 'paint follows rough=.6 #7b5aa0',
  '#e6bfe0': 'paint follows rough=.5 #c4a6cf',
};
export default {
  place: 'stage',
  of: {
    role2: silk,
    role3: silk,
    '#fff8ea': `${silk} #fff6e6`,
    '#dfe3ea': 'silver rough=.35',
    '#1d0f26': 'rubber own #17101c',
    '#ffffff': 'none',
  },
  pictures: {
    'body-*': { of: dressed },
    'teammate*': { dots: 0.78, of: dressed },
    'flag*': { dots: 0.76 },
    'moon*': { dots: 0.56, apart: [2, 3, 4], of: moon },
  },
} satisfies Things;
