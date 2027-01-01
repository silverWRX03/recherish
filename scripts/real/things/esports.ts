import type { Things } from '../things.ts';

const DARK = 'satin rough=.5 coat=.15 #2a2f50';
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
    '#c4ccdf': 'metal rough=.25 #cfd6e6',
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
    // A dark stage makes dull black brown: these are a dark blue, as painted plastic is under such lamps.
    screen: {
      apart: [4, 6],
      of: {
        '#242741': `${DARK} slab 8`,
        '#2d304e': `${DARK} slab 8 edge=.6`,
        '#13142c': 'satin slab 10 edge=.15 rough=.4 coat=.2 #0b0e22',
        // The light of the room in the glass.
        '#ffffff': 'satin flat rough=.4 coat=.2 #12173a',
        '#07070f': `${DARK} slab 20 edge=.3`,
      },
    },
    bezel: { of: { '0': `${DARK} slab 14 edge=.4`, '2': 'none', '3': 'glow' } },
    plug: {
      of: {
        '#21233c': `${DARK} slab 30 edge=.5`,
        '#242741': `${DARK} slab 24 edge=.3`,
        '#13142b': 'hole',
        '#07070f': 'satin follows sinks much=-.8 rough=.6 coat=.1 #0a0d20',
      },
    },
  },
} satisfies Things;
