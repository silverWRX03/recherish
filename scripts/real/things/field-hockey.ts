import type { Things } from '../things.ts';

const BALL = 'lacquer most=5 much=1.41 rough=.16 #ecece6';
/** The dimples of the ball. */
const DIMPLE = 'lacquer follows sinks much=-.45 rough=.2 #e2e2dc';

export default {
  place: 'day',
  floor: '#2b6fae',
  of: { '#c3cbdd': 'none', '#b9c2d6': DIMPLE, '#e6eaf3': 'none' },
  pictures: {
    'body-*': {
      of: {
        role2: 'cloth deep=.12',
        role3: 'cloth deep=.12 most=.008',
        '#1f2648': 'cloth own deep=.14 #1f2648',
        '#151a35': 'cloth own deep=.14 #151a35',
        '#3d4778': 'cloth own flat #323b68',
        '#f6f7fb': 'leather size=5 #f4f5f8',
        '#cdd4e2': 'leather size=5 #cbd1dd',
      },
    },
    // The pleats of her skirt.
    'body-skirt': { apart: [1] },
    'hockey-stick': {
      of: {
        role2: 'lacquer rough=.12 coat=.6 #bcbcbc',
        '#fbfaf6': 'lacquer',
        role3: 'leather size=5 deep=.2 rough=.45',
        '#141a36': 'rubber own',
      },
    },
    'hockey-ball': {
      apart: [2],
      of: { '#fdfdfb': BALL, '#aab4cc': DIMPLE, '#c3cbdd': 'none', '#c2cade': 'none' },
    },
    // A stick of carbon and glass, varnished, with a grip of soft tape.
    hook: {
      apart: [5, 13, 14],
      of: {
        // As dark as the line it goes on into.
        role2: 'lacquer rough=.12 coat=.6 #bcbcbc',
        '#fbfaf6': 'lacquer rough=.12 coat=.6 #e6e5e0',
        '#c9d1e2': 'paint follows rough=.12 coat=.6 #b9b7b1',
        '#ffdb3d': 'paint',
        role3: 'paint',
        '#1f2648': 'paint own',
        '#f8f8fc': BALL,
        '#f7f8fb': BALL,
        '#ffffff': 'none',
      },
    },
    grip: {
      apart: [3],
      of: { role3: 'leather size=5 deep=.2 rough=.45', '#141a36': 'rubber own' },
    },
    // Posts of white steel, boards of painted wood, a net of cord.
    front: {
      apart: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      of: {
        '*': 'lacquer rough=.16',
        0: 'thread size=4 #ecebe4',
        '#eef2f7': 'thread size=4 #ecebe4',
        '#141a36': 'none',
        '#9fadc9': 'lacquer rough=.12 #f0f0ec',
        '#ffffff': 'lacquer rough=.12 #f0f0ec',
      },
    },
    // The ball itself is the one that was hit.
    in: { of: { role3: 'paint flat' } },
  },
} satisfies Things;
