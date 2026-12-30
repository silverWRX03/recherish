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
    '#131826': 'satin own rough=.5 coat=.25 #141a29',
    '#1b2132': 'satin own rough=.5 coat=.25 #1b2233',
    '#0f1118': 'cloth own #101218',
    '#8d4a22': 'leather size=5 deep=.8 #8a4520',
    '#4e2610': 'none',
    '#ffffff': 'paint 1',
    '#c98a55': 'none',
  },
  pictures: {
    // The one on the near hip, and its clip.
    flag: { of: { '#0f1118': 'plastic own slab 8 #101218', '#ffffff': 'none' } },
    belt: {
      of: {
        '#0b0d13': 'cloth own slab 12 size=9 deep=.4 #111319',
        '#2f3546': 'cloth own slab 14 size=9 deep=.4 #2a2f3d',
        '#0f1118': 'cloth own slab 12 size=9 deep=.4 #2a2f3d',
        '#454d63': 'thread own flat #6a748c',
        '#1a1d26': 'plastic own slab 34 edge=.3 #15171d',
        '#5d667c': 'plastic own slab 5 #2b303b',
        role3: 'satin slab 7 rough=.34',
        '#d45a08': 'none',
      },
    },
    clips: {
      of: {
        '#14161e': 'plastic own slab 26 edge=.35 rough=.3 coat=.4 #15161a',
        '#3a4256': 'plastic own flat coat=.4 #1f2126',
        '#0b0d13': 'none',
        role3: 'rubber rough=.35 coat=.6 most=.05',
      },
    },
    // Grass that was painted, in the team's color.
    zone: {
      apart: [0, 1],
      dots: 0.42,
      of: {
        role2: 'felt slab 3 size=11 deep=1.2 edge=.5',
        '1': 'paint flat coat=0 rough=.9 #aebbd6',
        '#ffffff': 'paint coat=0 rough=.9 cut #f2f4ee',
        '#ff5a14': 'foam slab 46 edge=.2 #f04a08',
        '#b63605': 'none',
        '#ffb28a': 'none',
      },
    },
  },
} satisfies Things;
