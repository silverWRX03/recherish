import type { Things } from '../things.ts';

export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': 'silver much=.8',
    '#86321a': 'wood #5a2811 way=90 size=14 tone=.6',
    '#3c4452': 'silver much=.6',
    // What was drawn as a shine.
    '#f3b083': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #143a27 much=.7' } },
    bassoon: {
      of: {
        // Two blades of cane, bound with thread and wire.
        '6': 'bare #b8955c way=45 size=12',
        '7': 'none',
        '8': 'thread #1a452f size=9',
        '9': 'brass',
      },
    },
    keys: {
      of: {
        '11': 'silver much=.35',
        '13': 'silver much=.35',
      },
    },
    bell: {
      of: {
        '1': 'wood #5a2811 size=14 tone=.6',
        // A pale ring at the very end.
        '12': 'bone',
        '13': 'none',
        '14': 'bone',
        '15': 'none',
        '16': 'hole',
        '17': 'none',
        '9': 'silver much=.35',
      },
    },
  },
} satisfies Things;
