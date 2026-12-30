import type { Things } from '../things.ts';

const SHAFT = 'lacquer rough=.14';

export default {
  place: 'day',
  of: {
    // A shaft of painted aluminum, the head of plastic, its pocket strung with cord.
    '#8d98a8': 'none',
    '#7f8a9b': 'none',
    '#b9c0ca': 'none',
    '#aeb6c2': 'none',
    '#0d1a14': 'felt flat sinks -9 #16301a',
    '#f6f3e8': 'thread size=4 much=.8 #e9e4d2',
    '#171b22': 'leather size=5 deep=.2',
    '#1a1d26': 'rubber',
    '#f3f5f9': 'leather size=5 deep=.15',
    '#cfd5df': 'leather size=5 deep=.15',
    '#4a5262': 'steel #a9b0ba',
    '#8f99a8': 'steel #a9b0ba',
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
    'thrower-*': { of: { role2: 'cloth deep=.12', role3: 'cloth deep=.12 most=.008' } },
    // The pleats of her kilt.
    'thrower-hips': { apart: [2] },
    'thrower-hips-male': { apart: [] },
    // A helmet of hard plastic with a cage of steel; hers are only goggles.
    'thrower-head': {
      of: {
        '#ffffff': 'lacquer rough=.12 #f4f4f2',
        role2: 'lacquer rough=.12',
        '#171b22': 'rubber',
      },
    },
    stick: {
      of: {
        '#171b22': SHAFT,
        '#ffffff': 'plastic #f4f4f2',
        '#7d868c': 'felt flat sinks -9 #16301a',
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
      apart: [7],
      of: {
        '#0b0d12': SHAFT,
        role2: 'plastic',
        role3: 'thread size=3',
        '4': 'cloth size=2',
      },
    },
    goal: { of: { '*': 'lacquer rough=.14 #e04a08', '#ffffff': 'thread size=4 #ecebe4' } },
  },
} satisfies Things;
