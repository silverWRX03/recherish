import type { Things } from '../things.ts';

/** Keys stand on posts, clear of the round tube: none of them leans with it, and their arms lie over the lids. */
const key = 'brass much=.5 lifted=.036';
const lid = 'brass much=.28 lifted=.024';
export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': 'brass much=.5 rough=.08',
    // What was drawn as an edge or a shine.
    '#3f1c0a': 'none',
    '#fffdf0': 'none',
    '#ffe4b4': 'none',
    '#ffffff': 'none',
    // Mother-of-pearl, where the fingers lie.
    '#fbf3e6': 'bone much=.4 coat=1 rough=.12',
  },
  pictures: {
    keys: {
      dots: 1,
      room: 50,
      of: {
        '#46260a': key,
        '#a2691f': key,
        '#dfa943': key,
        '#fbdc86': key,
        '#dda741': lid,
        '#a0671d': lid,
        // Cork on the neck, a mouthpiece of hard rubber, and a reed of cane.
        '#c79a5f': 'foam #7d5634',
        '#08080a': 'none',
        '#1a1a20': 'lacquer #0c0c0f much=.8 rough=.14',
        '#5b5b66': 'none',
        '#e3c07f': 'bare #c39a55 way=60 size=12 much=.4',
        '#17171d': 'lacquer #08080a lifted=.042',
      },
    },
    'cup*': { of: { '*': 'brass much=.3' } },
    'pearl*': { of: { '*': 'brass much=.4' } },
  },
} satisfies Things;
