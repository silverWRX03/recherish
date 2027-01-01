import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    role2: 'cloth deep=.12',
    // The two flags at the belt, and the trim.
    role3: 'satin slab 5 edge=.8 rough=.3',
    '#f3f5f9': 'knit size=5 deep=.3',
    '#f4f6fa': 'leather size=5 #f4f5f7',
    '#cfd5df': 'leather size=5 #cfd3da',
    '#1a1d26': 'rubber flat own #14161c',
    '#bcc5d4': 'satin own rough=.5 coat=.25 #c3cad6',
    '#e6ebf3': 'satin own rough=.5 coat=.25 #e9edf3',
    '#0f1118': 'cloth own #101218',
    '#8d4a22': 'leather size=5 deep=.8 most=.5 #603317',
    '#4e2610': 'none',
    '#ffffff': 'paint 1',
    '#c98a55': 'none',
  },
  pictures: {
    // The one on the near hip, and its clip.
    flag: { dots: 1.08, of: { '#0f1118': 'plastic own slab 8 #101218', '#ffffff': 'none' } },
    // Never nearer than the opening has them: half a dot to a unit.
    belt: {
      dots: 0.5,
      // A shadow without grain: grain is what makes a picture heavy.
      rays: 700,
      of: {
        '#0b0d13': 'cloth own slab 7 size=16 deep=1 #111319',
        '#2f3546': 'cloth own slab 8 size=16 deep=1 #262b38',
        '#0f1118': 'cloth own slab 7 size=16 deep=1 #1b1f2a',
        '#1a1d26': 'plastic own slab 16 edge=.3 #15171d',
        '#5d667c': 'plastic own slab 5 #2b303b',
        role3: 'satin much=.8 most=.014 rough=.24 #b2b2b2',
        '#d45a08': 'none',
      },
    },
    clips: {
      dots: 0.5,
      rays: 700,
      of: {
        '#14161e': 'plastic own slab 18 edge=.35 rough=.3 coat=.4 #15161a',
        '#3a4256': 'plastic own flat coat=.4 #1f2126',
        '#0b0d13': 'none',
        role3: 'rubber rough=.35 coat=.6 most=.05',
      },
    },
    football: { dots: 1.08 },
    // Grass that was painted, in the team's color.
    zone: {
      apart: [0, 1],
      dots: 0.37,
      of: {
        role2: 'felt slab 3 size=11 deep=.9 edge=.5',
        '1': 'paint flat coat=0 rough=.9 #aebbd6',
        '#ffffff': 'paint coat=0 rough=.9 cut #f2f4ee',
        '#ff5a14': 'foam slab 46 edge=.2 #f04a08',
        '#b63605': 'none',
        '#ffb28a': 'none',
      },
    },
  },
} satisfies Things;
