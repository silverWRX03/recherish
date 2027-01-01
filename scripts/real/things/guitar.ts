import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    // The tuners are gilded: what turns them, what turns in the head, and the ring round that.
    '#e3bd72': 'gold much=.35 lifted=.009',
    '#b98a3e': 'gold much=.9 lifted=.012',
    '#c99b4c': 'gold slab 10 lifted=.022 edge=.5',
    '#f0d08a': 'gold slab 18 lifted=.022 edge=.5',
    '#fff3cf': 'gold slab 44 lifted=.022 edge=.3',
    '#fff8e2': 'none',
    '#3c260c': 'none',
    '#6a4a1c': 'none',
  },
  pictures: {
    guitar: {
      rays: 300,
      of: {
        // Spruce, a year of growth to every fine line of it, with rosewood let in round its edge.
        '*': 'wood slab 64 edge=.3 way=90 size=17 deep=.003 tone=.34 rough=.12 #c07c50',
        '#1d0907': 'ebony slab 62 #30130b edge=.3',
        '#f6dfae': 'bone flat #e0cda8',
        '#f0d6a0': 'bone flat cut #e6d2a8',
        '#3a1610': 'ink #2a120b',
        '#2c0f0b': 'ink #1c0a06',
        '#120707': 'hole',
        '#2a0f10': 'lacquer slab 4 #1f0a07 edge=.9',
        // Bridge, board and head of rosewood.
        '#34160f': 'wood slab 30 way=0 size=13 #35180d edge=.4 rough=.2',
        '#1a0806': 'none',
        '#38201a': 'wood slab 30 lifted=.021 way=90 size=13 #24110a edge=.3 rough=.2',
        '#160806': 'none',
        // The head ends where its drawn edge does: there the strings come out from under it.
        '#321610': 'wood slab 40 lifted=.012 way=90 size=15 #34150c edge=.25 wider=4.5',
        '#8d6b3a': 'none',
        '#f0d9a4': 'nickel round much=.8',
        '#f8ecd2': 'bone flat #efe4cc',
        // The nut and the saddle, which carry the strings.
        '#f5e8cb': 'bone slab 22 lifted=.018 edge=.5 #efe4cc',
        '#f6e9cc': 'bone slab 16 lifted=.022 edge=.6 #efe4cc',
        '#7a4632': 'none',
        '#8a5238': 'none',
        '#8f7a55': 'none',
        '#e9dcc0': 'bone',
      },
    },
    pins: {
      of: {
        '#f4e6c8': 'bone slab 9 edge=.9 lifted=.3',
        '#4a2c1a': 'none',
        '#2a1210': 'ink #14100e',
      },
    },
    pick: {
      of: { '0': 'lacquer round much=.4 most=.07 skin=1 size=80 way=35 #c23a20', '1': 'none' },
    },
    note: { of: { '1': 'none', '*': 'gold most=.08' }, bright: 1.1 },
  },
} satisfies Things;
