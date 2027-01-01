import type { Things } from '../things.ts';

export default {
  place: 'day',
  of: {
    role2: 'lacquer rough=.12 #b4b4b4',
    role3: 'lacquer',
    '#4c2d1b': 'foam #4a2a18',
    '#23130a': 'foam #2a160c',
    '#9c6d47': 'foam #6d4426',
    '#5b2008': 'steel',
    '#5c656e': 'steel',
    '#98a3ad': 'steel',
    '#d5dde4': 'chrome',
    '#666c74': 'steel',
    '#ffffff': 'felt',
    '#d9641f': 'lacquer #c4480c',
    '#a8430f': 'lacquer #8f3408',
    '#3d4147': 'metal rough=.5 #34383f',
    // The lugs stand on the tire.
    '#34383d': 'rubber slab 6 edge=.5 follows #23262a',
    '#565b62': 'rubber slab 6 edge=.5 follows #2b2e33',
    '#4a4e55': 'rubber',
    '#121316': 'rubber',
    '#0d1c24': 'rubber',
    '#0b0c0d': 'rubber',
  },
  pictures: {
    'drive*': {
      dots: 0.72,
      views: 12,
      of: {
        // The hood is as blue as the fenders, though its shine makes it lighter: it takes the color they choose.
        '#368eaf': 'lacquer role=2 rough=.12 #d0d0d0',
        '#5b2008': 'lacquer #a83d0a',
        '#98a3ad': 'metal rough=.25 much=.5 #aab3bb',
        '#5c656e': 'metal rough=.3 #7f8890',
        '#d9a765': 'skin own #b98a5a',
        '#f6da93': 'hair own size=4 #c9a24a',
        '#d3ab52': 'hair own size=4 #b98a35',
        '#b8402c': 'cloth #a3311f',
        '#f4ead0': 'lacquer',
      },
    },
    // A gull is all feathers.
    'bird*': {
      of: {
        '#cfd6dc': 'satin slab 3 edge=1 #b9c1c9',
        '#2b3238': 'satin flat #2b3238',
        '#ffffff': 'satin',
        '#eda52c': 'satin #e08a1c',
      },
    },
    // Seen from above: grass and gravel are flat, and only the roofs stand up.
    yard: {
      of: {
        '0': 'felt slab 5 size=9 deep=1 #4f6e2a',
        '2': 'foam flat size=7 #a07f4d',
        '3': 'none',
        '#8d979e': 'satin round most=.05 rough=.5 coat=.2 #7d868d',
        '#a7b3ba': 'satin round most=.05 rough=.5 coat=.2 #7d868d',
        '#4d5a62': 'satin follows much=1.2 rough=.5 coat=.2 #565f66',
        '#eef3f5': 'none',
        '#dbe3e7': 'none',
        '#c3cdd3': 'none',
        '#8d9aa2': 'none',
        '#7f8c94': 'none',
        '#35612c': 'felt round most=.05 size=10 deep=1 #2f5526',
        '#4b8038': 'felt round most=.03 size=9 deep=1 #3f6d2c',
        '#76a84e': 'felt round most=.02 size=8 deep=1 #5c8a3c',
        '#c5321f': 'lacquer #a8200f',
        // Two slopes on each side of the ridge, and the seams of the roof stand up.
        '#96301f': 'satin slab 6 edge=.3 #7d2416',
        '#ce5a3e': 'satin slab 16 edge=.3 #a83a24',
        '#b43f2a': 'satin slab 16 edge=.3 #962c1b',
        '#7c2318': 'satin slab 6 edge=.3 #651a10',
        '#5a1710': 'satin follows much=.7 #6b1c11',
        '#ffd36a': 'brass',
        '#3d0f0a': 'none',
        '#fff6e4': 'satin flat 4',
        '#e3bb63': 'hair slab 20 size=5 #c9963a',
        '#f6da93': 'none',
        '#b98a35': 'string follows #8a5a1c',
        '#33491f': 'none',
      },
    },
    dust: { of: { '*': 'hair #e2c069' } },
  },
} satisfies Things;
