import type { Things } from '../things.ts';

const strip = 'plastic slab 5 edge=.35 rough=.14 coat=1';
const STRIPS = { role2: strip, role3: strip, '#ffffff': `${strip} own #ecedf0` };

export default {
  place: 'stage',
  of: {
    role2: 'cloth deep=.12',
    role3: 'satin most=.01',
    '#ffffff': 'leather size=5 #f7f7f6',
    '#f2f4f8': 'knit size=4 deep=.2',
    '#d5dbe4': 'knit size=4 deep=.2 #cfd4dc',
    '#c4cbd6': 'rubber flat #b9bfc9',
    '#181922': 'cloth own #17181f',
    '#23242f': 'cloth own #20212a',
  },
  pictures: {
    // Strips of thin plastic that shine, lying over one another.
    pom: { dots: 1.6, of: STRIPS },
    'body-hand*': { of: STRIPS },
    // A cone of plastic, varnished: round all the way, with the light along one side.
    megaphone: {
      of: {
        role2: 'lacquer round most=.6 rough=.14 coat=1 #b4b4b4',
        role3: 'paint follows rough=.14 coat=1 #bcbcbc',
        '#f4f6fb': 'paint own follows rough=.14 coat=1 #c6c9ce',
        '#ffffff': 'lacquer own slab 16 edge=.5 rough=.2 #e9ebee',
        '#2b1a22': 'hole own',
        '#170e15': 'hole own',
        // What one speaks into, and the handle, are of metal.
        '#c3cbd5': 'metal own rough=.3 #aab2bb',
        '#7d8896': 'metal own rough=.3 #8a929c',
        '#8e99a5': 'steel own #8e99a5',
      },
    },
  },
} satisfies Things;
