import type { Things } from '../things.ts';

/** The four loudspeakers, nine shapes to each: the rubber round the cone, the cone, the cap in the middle of it. */
const SPEAKERS = [0, 9, 18, 27].flatMap((n) => [n + 39, n + 40, n + 42]);

export default {
  place: 'stage',
  of: {
    '#a3aebf': 'chrome',
    '#667084': 'chrome',
    '#dfe6ee': 'chrome',
    '#2b3340': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    bass: {
      // White lacquer would shine so much that the team's color on it looked faded.
      bright: 0.47,
      of: {
        // Lacquer on both wings, and between them the neck, which goes through all of it.
        '#143480': 'lacquer much=.55 most=.045 lifted=.014 rough=.05 role=2',
        '#1a44a2': 'lacquer much=.3 most=.012 lifted=.009 rough=.05 role=2',
        role3: 'lacquer flat',
        '#58331c': 'lacquer slab 8 skin=1 way=90 size=16 tone=.5 deep=.02 #5a3420',
        '#7a4a28': 'lacquer slab 40 lifted=.014 way=90 size=14 skin=1 tone=.5 edge=.3 #6b3f24',
        '#a56c3f': 'none',
        '#1b1614': 'wood slab 9 way=90 size=14 #1b0f0b edge=.4 rough=.25',
        '#9aa4b2': 'nickel',
        '#f3f6fa': 'none',
        '#f4efe2': 'bone flat #e9e2d2 rough=.08',
        '#8d8471': 'none',
        '#efe5cf': 'bone slab 9',
        '#6f6551': 'none',
        // Two pickups of black plastic, a rest for the thumb, the bridge.
        '#191a21': 'plastic slab 26 #0e0e10 edge=.35',
        '#212229': 'plastic slab 26 #0e0e10 edge=.35',
        '#050508': 'none',
        '#8a8d99': 'plastic slab 24 #0e0e10 wider=6',
        '#b0bac9': 'chrome much=.3 most=.006 lifted=.004',
        '#566072': 'hole wider=1',
        '#eef2f7': 'none',
        '48': 'none',
        '49': 'chrome slab 40 edge=.25 skin=6 size=6 deep=.2',
        '51': 'chrome slab 40 edge=.25 skin=6 size=6 deep=.2',
      },
    },
    over: {
      of: {
        '#e4eaf1': 'chrome',
        '#bcc4d0': 'chrome',
        '#d9e0e9': 'chrome',
        '#a49a8c': 'chrome',
        '#e8edf5': 'nickel',
        '#fbf6e9': 'bone flat #e9e2d2 rough=.08',
      },
    },
    cabinet: {
      apart: SPEAKERS,
      of: {
        // Two boxes in black grained cloth, corners of metal, a dial that glows.
        '#363842': 'leather slab 60 edge=.4 size=4 deep=.35 rough=.35 #100f11',
        '#33343e': 'leather slab 50 edge=.4 size=4 deep=.35 rough=.35 #100f11',
        '#1a1b22': 'cloth slab 6 edge=.3 size=8 deep=.7 #18181b',
        role3: 'lacquer slab 8',
        '#a3aebf': 'chrome much=.3 most=.02',
        '#d4dbe4': 'steel slab 10 edge=.3',
        '#5a6074': 'plastic slab 40 edge=.4 rough=.12 #0d0d10',
        '#ffb057': 'glow #e8872a',
        '#3a1406': 'ink #2a0d04',
        '#0a0a0e': 'rubber much=.6 #0b0b0d',
        '#2d2e37': 'felt follows sinks much=-.3 size=4 deep=.2 #19191d',
        '#626472': 'lacquer much=.5 rough=.16 #101013',
        '#0c0c10': 'rubber slab 30 #0c0c0e',
      },
    },
  },
} satisfies Things;
