import type { Things } from '../things.ts';

export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': 'silver much=.8',
    '#1a1b24': 'ebony #0f0f14 way=90 coat=1 rough=.08 deep=.01',
    '#3c4452': 'silver slab 5',
    // What was drawn as an edge or a shine.
    '#050609': 'none',
    '#363845': 'none',
    '#9a9fb2': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #4e1427 much=.7' } },
    keys: {
      of: {
        '0': 'silver',
        // Two blades of cane, bound with thread.
        '1': 'bare #b8955c way=90 size=12',
        '2': 'none',
        '3': 'none',
        '4': 'thread #64182c way=90 size=9',
        '6': 'none',
        '23': 'silver much=.35',
        '26': 'silver much=.35',
        '29': 'silver much=.35',
        '32': 'silver much=.35',
        '34': 'silver much=.35',
        '50': 'silver much=.35',
        '53': 'silver much=.35',
        '55': 'silver much=.35',
        '21': 'silver much=.35',
        '36': 'silver much=.35',
        '57': 'silver much=.35',
      },
    },
    bell: {
      of: {
        '1': 'ebony #0f0f14 coat=1 rough=.08 deep=.01',
        '3': 'ebony #0f0f14 coat=1 rough=.08 deep=.01',
        '4': 'ebony sinks much=-.8 most=1 rough=.3 coat=.4',
        '8': 'silver',
        '10': 'silver much=.35',
        '14': 'silver much=.35',
      },
    },
  },
} satisfies Things;
