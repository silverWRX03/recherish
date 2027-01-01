import type { Things } from '../things.ts';

/** Keys stand on posts, clear of the round wood: none of them leans with it. */
const key = 'silver much=.5 rough=.16 lifted=.02 #dfe8f7';
const lid = 'silver much=.28 lifted=.022 rough=.16 #dfe8f7';
const wood = 'ebony #0e0c0d much=.8 coat=.8 rough=.22 deep=.01';
export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': 'silver much=.5 rough=.16 #dfe8f7',
    // Black wood.
    '#201e23': wood,
    '#08080a': wood,
    '#3b383f': wood,
    '#050506': 'hole',
    // Bands go round the wood.
    '#aab5c4': 'silver slab 5 follows edge=1 rough=.14 #dfe8f7',
    // The long light on polished wood.
    '#8f8c93': 'paint #2a282d rough=.4',
    // What was drawn as a shine.
    '#ffffff': 'none',
  },
  pictures: {
    bell: { of: { '#1b191d': 'hole', '#77747d': 'paint #3a373e rough=.4' } },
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
        // A mouthpiece of hard rubber, and its slope, which is duller.
        '#19191d': 'lacquer #0c0c0d rough=.12',
        '#45454c': 'rubber #232326 slab 5 edge=1',
      },
    },
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #521a0f much=.7' } },
  },
} satisfies Things;
