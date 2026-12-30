import type { Things } from '../things.ts';

const enamel = 'lacquer rough=.06 #260a14';

export default {
  place: 'stage',
  of: {
    // The notes that are written: black enamel with a little wine in it. The one that is sung is gold.
    '#3b1426': enamel,
    '#ffc23e': 'gold',
    '#ffe28a': 'gold',
    '#7a3f08': 'none',
  },
  pictures: {
    lead: { bright: 1.1 },
    long: { of: { '4': 'gold' }, bright: 1.1 },
    'singer-*': {
      bright: 0.44,
      of: {
        // A choir's gown and stole of satin, shining shoes.
        role2: 'satin rough=.34 coat=.5',
        role3: 'satin rough=.22 most=.012',
        '#121016': 'lacquer own #0d0c10',
        '#1d1a22': 'lacquer own #0d0c10',
      },
    },
    // The folds of the gown.
    'singer-skirt': { apart: [2, 3] },
    'singer-chest': { apart: [2, 3] },
    microphone: {
      of: {
        '#1d1a22': 'lacquer own rough=.34 #131218',
        '#6d7383': 'none',
        '#c99a3c': 'gold',
        '#b3bac8': 'steel #aab0ba',
      },
    },
    // What comes out of the mouth is a ribbon of paper with five lines on it.
    voice: {
      bright: 0.44,
      of: { '#fff1da': 'paper slab 3 #ece0ca', '#3b1426': 'ink #2c0e1b' },
    },
  },
} satisfies Things;
