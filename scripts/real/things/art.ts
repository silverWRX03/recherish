import type { Things } from '../things.ts';

// So much light makes paint pale: it is deeper here than it is seen.
const dab = 'lacquer much=.55 most=.05';
const petal = 'lacquer much=.3 most=.03';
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
        '3': 'lacquer #15607f',
      },
    },
    palette: {
      of: {
        '1': 'wood slab 26 edge=.5 size=70 way=12 tone=.45 #a86c35',
        '2': 'none',
        '3': 'ink #cfc4b0',
        '4': 'wood slab 6 #a8733a',
        '5': `${dab} #d5281c`,
        '6': `${dab} #e2600c`,
        '7': `${dab} #f0a80c`,
        '8': `${dab} #2c9134`,
        '9': `${dab} #1a83a8`,
        '10': `${dab} #3038a0`,
        '13': 'glass much=.3 #eef4f3',
        '14': 'glass sinks much=-.35 #7fb2bf',
        '15': 'none',
        '16': 'none',
        '*': dab,
      },
    },
    'tip-*': {
      of: {
        '*': 'lacquer much=.8',
        '#e2574c': 'lacquer much=.8 #d5281c',
        '#f08a3c': 'lacquer much=.8 #e2600c',
        '#f5c342': 'lacquer much=.8 #f0a80c',
        '#5fae5b': 'lacquer much=.8 #2c9134',
        '#3f9fb8': 'lacquer much=.8 #1a83a8',
        '#5a62b5': 'lacquer much=.8 #3038a0',
        '#ffffff': 'none',
      },
      floats: true,
    },
    flower: {
      of: {
        '*': petal,
        '#e2574c': `${petal} #d5281c`,
        '#f08a3c': `${petal} #e2600c`,
        '#f5c342': `${petal} #f0a80c`,
        '#5fae5b': `${petal} #2c9134`,
        '#3f9fb8': `${petal} #1a83a8`,
        '#5a62b5': `${petal} #3038a0`,
        '19': 'satin much=.4',
        '20': 'satin',
      },
    },
  },
} satisfies Things;
