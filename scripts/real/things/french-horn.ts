import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass much=.7',
    '#3c4452': 'nickel much=.7',
    '#727c8c': 'nickel much=.7',
    '#a9b3c1': 'nickel much=.7',
    '#dde4ec': 'nickel much=.7',
    '#ffffff': 'nickel much=.7',
  },
  pictures: {
    // The lids of the four valves are flat, with a screw in the middle.
    coil: {
      of: {
        '22': 'brass slab 26 edge=.3',
        '29': 'brass slab 26 edge=.3',
        '36': 'brass slab 26 edge=.3',
        '43': 'brass slab 26 edge=.3',
        '24': 'brass slab 5',
        '31': 'brass slab 5',
        '38': 'brass slab 5',
        '45': 'brass slab 5',
        '25': 'nickel slab 5',
        '32': 'nickel slab 5',
        '39': 'nickel slab 5',
        '46': 'nickel slab 5',
        '27': 'nickel much=.4',
        '34': 'nickel much=.4',
        '41': 'nickel much=.4',
        '48': 'nickel much=.4',
        '60': 'nickel slab 12 edge=.8',
        '65': 'nickel slab 12 edge=.8',
        '67': 'nickel slab 12 edge=.8',
        '69': 'nickel slab 12 edge=.8',
      },
    },
    bell: {
      of: {
        // We look into it.
        '5': 'brass sinks much=-.9 most=1',
        '7': 'none',
        '8': 'none',
      },
    },
  },
} satisfies Things;
