import type { Things } from '../things.ts';

// Nothing but the dark of the hall lies over a tube that is this straight: a soft polish brings the lamps down onto it.
const look = 'rough=.24 #f0f2f6';
/** A straight tube, and what lies round it. */
const tube = `silver much=.62 ${look}`;
/** Keys stand on their axles, clear of the round tube: none of them leans with it. */
const key = `silver much=.5 lifted=.016 ${look}`;
const cup = `silver much=.3 lifted=.02 ${look}`;
export default {
  place: 'stage',
  cool: 0.85,
  bright: 1.1,
  rays: 420,
  of: {
    '*': `silver much=.5 ${look}`,
    '#a6b4ca': tube,
    '#c6d1e2': tube,
    '#a4b2c9': `silver much=.35 ${look}`,
    '#a8b6cb': `silver slab 4 follows edge=1 ${look}`,
    '#141a2b': 'hole',
    '#3d4a68': 'none',
    // What was drawn as an edge or a shine.
    '#28314a': 'none',
    '#8d9bb4': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    keys: {
      dots: 1,
      room: 50,
      of: {
        '*': key,
        '#a4b2c9': cup,
        // The head joint and the body, and the lip plate that stands over them.
        '1': tube,
        // The ribs its posts stand on.
        '#a5b3c9': `silver much=.2 follows ${look}`,
        '#e1e8f3': `silver much=.2 follows ${look}`,
        '#65738e': `silver much=.2 follows ${look}`,
        '#c6d1e2': `silver much=.24 lifted=.018 ${look}`,
        '#66748f': `silver slab 4 follows edge=1 ${look}`,
      },
    },
    foot: { of: { '*': key, '#a4b2c9': cup } },
  },
} satisfies Things;
