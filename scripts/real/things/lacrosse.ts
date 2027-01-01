import type { Things } from '../things.ts';

const SHAFT = 'lacquer rough=.14 coat=1 #262b35';
/** The light along the shaft. */
const GLEAM = 'paint follows rough=.1 coat=1 #aab4c2';
const WHITE = 'plastic rough=.2 coat=1 #f0f0ee';
/** The shell of a helmet: smooth plastic with a light in it. */
const SHELL = 'lacquer rough=.14 coat=1 most=.6';

export default {
  place: 'day',
  of: {
    // A shaft of painted aluminum, the head of plastic, its pocket strung with cord and, in hers, strips of leather.
    '#8d98a8': GLEAM,
    '#7f8a9b': GLEAM,
    '#b9c0ca': 'none',
    '#aeb6c2': 'none',
    '#0d1a14': 'none',
    '#f6f3e8': 'thread size=4 much=.8 #e9e4d2',
    '#b07a45': 'leather size=3 deep=.1 much=.8 #a06a38',
    '#171b22': 'leather size=5 deep=.2',
    '#1a1d26': 'rubber',
    '#f3f5f9': 'leather size=5 deep=.15',
    '#cfd5df': 'leather size=5 deep=.15',
    '#4a5262': 'steel #a9b0ba',
    '#8f99a8': 'hole own',
    '#2b313d': 'steel #a9b0ba',
  },
  pictures: {
    // Solid rubber, and round all over.
    ball: {
      of: {
        '#f4ec3f': 'rubber most=5 much=1.41 rough=.42 coat=.5 #d6cc1c',
        '#f3f4f6': 'rubber most=5 much=1.41 rough=.42 coat=.5 #e2e2de',
      },
    },
    // Drawn a little smaller than they were, so fewer dots are as sharp.
    'thrower-*': {
      dots: 0.92,
      of: {
        role2: 'cloth deep=.12',
        role3: 'cloth deep=.12 most=.008',
        // His shorts and arm pads: dark cloth, not leather and not a shade of the skin.
        '#171b22': 'cloth own deep=.14 #1f242d',
        '#0e1116': 'cloth own deep=.14 #17191f',
        '#20252f': 'cloth own deep=.14 #272d38',
        '#161a21': 'cloth own deep=.14 #1c2028',
      },
    },
    // The pleats of her kilt.
    'thrower-skirt': { apart: [1] },
    // A helmet of hard plastic with a cage of steel; hers are only goggles.
    'thrower-head': {
      dots: 1.08,
      of: {
        '#ffffff': `${SHELL} #f4f4f2`,
        role2: SHELL,
        '#171b22': 'rubber',
      },
    },
    // Padded rolls of leather.
    'thrower-hand*': {
      of: {
        '#ffffff': 'leather size=5 deep=.1 #ecebe6',
        '#d5dae2': 'leather size=5 deep=.1 #c9cac8',
        '#aeb6c2': 'paint flat follows #9a9c9e',
        role2: 'leather size=5 deep=.1',
      },
    },
    stick: {
      of: {
        '#171b22': SHAFT,
        '#ffffff': WHITE,
        role2: 'cloth size=2',
        role3: 'thread size=3',
      },
    },
    'ball-held': {
      of: {
        '#f4ec3f': 'rubber most=5 much=1.41 rough=.42 coat=.5 #d6cc1c',
        '#f3f4f6': 'rubber most=5 much=1.41 rough=.42 coat=.5 #e2e2de',
      },
    },
    catch: {
      dots: 0.46,
      of: {
        '#0b0d12': SHAFT,
        role2: 'plastic rough=.2 coat=1',
        role3: 'thread size=3',
      },
    },
    goal: {
      dots: 0.6,
      box: [-150, -170, 380, 340],
      of: { '*': 'lacquer rough=.14 #e04a08', '#08210f': 'none' },
    },
  },
} satisfies Things;
