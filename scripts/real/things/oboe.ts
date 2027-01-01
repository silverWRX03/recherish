import type { Things } from '../things.ts';

const look = 'rough=.16 #dfe8f7';
/** Keys stand on posts, clear of the round wood: none of them leans with it. */
const key = `silver much=.5 lifted=.02 ${look}`;
const lid = `silver much=.28 lifted=.022 ${look}`;
const wood = 'ebony #0e0c0d much=.8 coat=.8 rough=.22 deep=.01';
export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': `silver much=.5 ${look}`,
    // Black wood.
    '#201e23': wood,
    '#08080a': wood,
    '#3b383f': wood,
    '#050506': 'hole',
    '#a7b2c0': `silver much=.35 ${look}`,
    // Bands go round the wood.
    '#aab5c4': 'silver slab 5 follows edge=1 rough=.14 #dfe8f7',
    // The long light on polished wood.
    '#8f8c93': 'paint #2a282d rough=.4',
    // What was drawn as a shine.
    '#ffffff': 'none',
  },
  pictures: {
    keys: {
      dots: 1,
      room: 60,
      of: {
        '*': key,
        '#3c4452': key,
        // The lids of the keys are nearly flat.
        '#a7b2c0': lid,
        '#201e23': `${wood} way=90`,
        '#08080a': `${wood} way=90`,
        '#3b383f': `${wood} way=90`,
        // Two blades of cane, bound with thread onto a tube in cork.
        '#d9b36a': 'bare #c39a55 way=90 size=12 much=.5',
        '#f0d79a': 'bare #dcbf85 way=90 size=12 slab 2 edge=1',
        '#8a2f4a': 'thread #7a2440 way=0 size=9 much=.6',
        '#4e1427': 'none',
        '#b85a75': 'none',
        '#c79a5f': 'bare #b58a55 size=10',
      },
    },
    bell: {
      of: {
        '*': `silver much=.5 lifted=.05 ${look}`,
        '#a7b2c0': `silver much=.35 lifted=.06 ${look}`,
      },
    },
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #4e1427 much=.7' } },
  },
} satisfies Things;
