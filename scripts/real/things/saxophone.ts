import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass much=.7',
    '#17171d': 'lacquer #08080a',
    '#a9abb8': 'none',
    // What was drawn as a shine.
    '#fffdf0': 'none',
    '#ffe4b4': 'none',
    // Mother-of-pearl, where the fingers lie.
    '#fbf3e6': 'bone much=.4 coat=1 rough=.12',
  },
  pictures: {
    saxophone: {
      of: {
        // Cork on the neck, a mouthpiece of hard rubber, and a reed of cane.
        '5': 'foam #7d5634',
        '6': 'none',
        '10': 'bare #b8955c way=0 size=12',
        '11': 'none',
      },
    },
    keys: { of: { '18': 'brass much=.35', '34': 'brass much=.35' } },
    // The keys that go down with the notes.
    'cup*': { of: { '*': 'brass much=.35' } },
    bell: {
      of: {
        // One looks into it.
        '11': 'brass sinks much=-1 most=1',
        '4': 'none',
      },
    },
    note: { of: { '1': 'none' } },
  },
} satisfies Things;
