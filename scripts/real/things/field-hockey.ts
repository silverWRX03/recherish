import type { Things } from '../things.ts';

const BALL = 'lacquer most=5 much=1.41 rough=.16 #ecece6';
/** The dimples of the ball. */
const DIMPLE = 'lacquer follows sinks much=-.45 rough=.2 #e2e2dc';

export default {
  place: 'day',
  floor: '#2b6fae',
  of: { '#6f7c9d': 'none', '#b9c2d6': DIMPLE, '#e6eaf3': 'none' },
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
        role2: 'lacquer',
        '#fbfaf6': 'lacquer',
        role3: 'leather size=5 deep=.2 rough=.45',
        '#141a36': 'rubber own',
      },
    },
    'hockey-ball': {
      of: { '#fdfdfb': BALL, '#aab4cc': DIMPLE, '#7f8cab': 'none', '#c2cade': 'none' },
    },
    // A stick of carbon and glass, varnished, with a grip of soft tape.
    hook: {
      apart: [13, 14],
      of: {
        role2: 'lacquer',
        '#fbfaf6': 'lacquer',
        '#ffdb3d': 'paint',
        role3: 'paint',
        '#1f2648': 'paint own',
        '#f7f8fb': BALL,
      },
    },
    grip: {
      apart: [3],
      of: { role3: 'leather size=5 deep=.2 rough=.45', '#141a36': 'rubber own' },
    },
    // Posts of white steel, boards of painted wood, a net of cord.
    goal: {
      box: [200, -690, 400, 1170],
      apart: [2, 3],
      of: {
        '*': 'lacquer rough=.16',
        '#9fadc9': 'lacquer rough=.12 #f0f0ec',
        '#ffffff': 'thread size=4 #ecebe4',
      },
    },
    front: {
      apart: [0, 1, 4],
      of: {
        '*': 'lacquer rough=.16',
        '#9fadc9': 'lacquer rough=.12 #f0f0ec',
        '#ffffff': 'thread size=4 #ecebe4',
      },
    },
    // The ball itself is the one that was hit.
    in: { of: { role3: 'paint flat' } },
  },
} satisfies Things;
