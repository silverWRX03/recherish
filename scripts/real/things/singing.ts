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
    singer: {
      bright: 0.44,
      of: {
        // A choir's gown and stole of satin, shining shoes.
        role2: 'satin rough=.34 coat=.5',
        role3: 'satin rough=.22 most=.012',
        '#121016': 'lacquer own #0d0c10',
        '#1d1a22': 'lacquer own #0d0c10',
        '#5e1424': 'ink #3a0a14',
        // The folder of music: black leather and printed pages.
        '18': 'leather own size=5 #151317',
        '#e9dfcf': 'paper slab 3 #ddd3c0',
        '#fffaf0': 'paper slab 3 #ece4d4',
        '#a08a80': 'ink #6a5a52',
        '#5b4640': 'ink #2c201d',
        // What comes out of the mouth is a ribbon of paper with five lines on it.
        '#fff1da': 'paper slab 3 #ece0ca',
        '#3b1426': 'ink #2c0e1b',
      },
    },
  },
} satisfies Things;
