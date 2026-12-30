import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'silver much=.8',
    // What was drawn as an edge or a shine.
    '#28314a': 'none',
    '#5d6b88': 'none',
    '#141a2b': 'hole',
  },
  pictures: {
    flute: { of: { '3': 'none', '4': 'none' } },
    keys: {
      of: {
        // Flat cups with a rim, on their arms.
        '20': 'silver much=.35',
        '39': 'silver much=.35',
        '43': 'silver much=.35',
        '47': 'silver much=.35',
        '22': 'none',
        '41': 'none',
        '45': 'none',
        '49': 'none',
        '9': 'none',
      },
    },
    // Those that go down with the notes: five of them are open in the middle.
    cup: { of: { '*': 'silver much=.35', '4': 'none', '5': 'silver' } },
    ring: { of: { '#e2e9f4': 'silver much=.35' } },
    foot: {
      of: {
        '#8d9bb4': 'silver much=.4',
        '8': 'none',
        '13': 'silver much=.35',
        '17': 'silver much=.35',
        '21': 'silver much=.35',
      },
    },
  },
} satisfies Things;
