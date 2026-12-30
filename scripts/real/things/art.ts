import type { Things } from '../things.ts';

export default {
  place: 'room',
  bright: 0.64,
  of: {},
  pictures: {
    brush: {
      of: {
        '0': 'hair size=4 deep=.4 #6b3c1e',
        '1': 'nickel',
        '2': 'nickel most=.03',
        '3': 'lacquer',
      },
    },
    palette: {
      of: {
        '1': 'wood slab 26 edge=.5 size=70 way=12 tone=.45 #c08a50',
        '2': 'none',
        '3': 'ink #cfc4b0',
        '4': 'wood slab 6 #a8733a',
        // So much light makes paint pale: it is deeper here than it is seen.
        '5': 'lacquer much=.55 most=.05 #d5281c',
        '6': 'lacquer much=.55 most=.05 #e2600c',
        '7': 'lacquer much=.55 most=.05 #f0a80c',
        '8': 'lacquer much=.55 most=.05 #2c9134',
        '9': 'lacquer much=.55 most=.05 #1a83a8',
        '10': 'lacquer much=.55 most=.05 #3038a0',
        '13': 'glass much=.3 #eef4f3',
        '14': 'glass sinks much=-.35 #7fb2bf',
        '15': 'none',
        '16': 'none',
        '*': 'lacquer much=.55 most=.05',
      },
    },
    'tip-*': { of: { '*': 'lacquer much=.8', '#ffffff': 'none' }, floats: true },
    flower: { of: { '*': 'lacquer much=.3 most=.03', '19': 'satin much=.4', '20': 'satin' } },
  },
} satisfies Things;
