import type { Things } from '../things.ts';

// Silk: it shines, and light comes through where it is thrown up.
const silk = 'satin slab 7 edge=.9 rough=.24 coat=.7 thin=.4';
const dressed = {
  '#241a33': 'cloth own #231a31',
  '#cdb497': 'leather size=5 #c9ae8e',
  '#a58c70': 'rubber flat #94795c',
};
// The moon is a prop: a board, painted.
const moon = {
  '#b683c6': 'paint slab 14 edge=.3 coat=.15 rough=.6 #80529a',
  '#a46db6': 'paint slab 14 edge=.3 coat=.15 rough=.6 #80529a',
  '#e6bfe0': 'paint flat rough=.5 #b98cc4',
};
export default {
  place: 'stage',
  dots: 0.55,
  of: {
    role2: silk,
    role3: silk,
    '#fff8ea': `${silk} #fff6e6`,
    '#dfe3ea': 'chrome',
    '#1d0f26': 'rubber own #17101c',
    '#ffffff': 'none',
  },
  pictures: {
    'catch*': { dots: 0.8, of: { role2: 'satin rough=.3', role3: 'satin rough=.3', ...dressed } },
    guard: { dots: 0.8, of: { ...dressed, ...moon } },
    moon: { dots: 0.8, of: moon },
  },
} satisfies Things;
