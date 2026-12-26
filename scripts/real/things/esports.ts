import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    role2: 'satin',
    role3: 'satin',
    '#242741': 'rubber #16171f',
    '#22243e': 'rubber #16171f',
    '#0b0c1f': 'none',
    '#101021': 'rubber #101116',
    '#7d84b4': 'none',
    '#9ba6dd': 'none',
    '#e9eeff': 'satin',
    '#edf1ff': 'lacquer',
    '#e8edff': 'lacquer',
    '#c4ccdf': 'nickel',
  },
  pictures: {
    // Each stick is a rubber cap with a hollow for the thumb, in a well of its own; the grips have small bumps.
    pad: {
      apart: [30, 41, 43, 52, 54],
      of: {
        '12': 'satin much=1.1',
        '17': 'rubber slab 70 edge=.45 #23242e',
        '19': 'rubber follows sinks much=-.3 #2a2b37',
        '22': 'rubber slab 70 edge=.45 #23242e',
        '24': 'rubber follows sinks much=-.3 #2a2b37',
      },
    },
    screen: {
      of: {
        '#242741': 'satin slab 10 #1c1d26',
        '#2d304e': 'satin #1c1d26',
        '#13142c': 'satin slab 24 edge=.3 #101117',
      },
    },
    bezel: { of: { '0': 'satin slab 14 edge=.4 #14151c', '2': 'none', '3': 'glow' } },
    plug: { of: { '#21233c': 'plastic #16171f', '#242741': 'rubber #16171f' } },
  },
} satisfies Things;
