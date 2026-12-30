import type { Things } from '../things.ts';

export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': 'silver much=.8',
    '#1e1e26': 'ebony #0f0f14 way=90 coat=1 rough=.08 deep=.01',
    '#3c4452': 'silver much=.8',
    // What was drawn as a shine.
    '#8d8f9c': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #521a0f much=.7' } },
    keys: {
      of: {
        // The mouthpiece is hard rubber, the reed is cane, and there is cork where it goes in.
        '0': 'lacquer #0c0c0d rough=.12',
        '1': 'none',
        '3': 'bare #b8955c way=90 size=12',
        '4': 'none',
        '17': 'foam #7d5634',
      },
    },
    // The keys that go down with the notes.
    'pad*': { of: { '*': 'silver much=.35' } },
    bell: {
      of: {
        '1': 'ebony #0f0f14 coat=1 rough=.08 deep=.01',
        '5': 'ebony sinks much=-.8 most=1 rough=.3 coat=.4',
      },
    },
  },
} satisfies Things;
