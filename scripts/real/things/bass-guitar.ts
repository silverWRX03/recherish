import type { Things } from '../things.ts';

/** The four loudspeakers, nine shapes to each: the rubber round the cone, the cone, the cap in the middle of it. */
const SPEAKERS = [0, 9, 18, 27].flatMap((n) => [n + 39, n + 40, n + 42]);

export default {
  place: 'stage',
  of: {
    '*': 'chrome',
    '#2b3340': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    bass: {
      // The family's color is laid on gray under much light, so that the lamps mirrored in the lacquer stand out from it.
      // All that is not theirs is darker here than it looks.
      bright: 1.9,
      apart: [25],
      rays: 300,
      of: {
        // The long light of a lamp along its upper edge.
        '13': 'lacquer flat role=2 rough=.07 coat=4 #989898',
        // Lacquer on both wings, and between them the neck, which goes through all of it.
        '#143480': 'lacquer much=.5 most=.036 lifted=.01 rough=.07 coat=4 role=2 #707070',
        '#1a44a2': 'lacquer much=.5 most=.024 lifted=.009 rough=.07 coat=4 role=2 #707070',
        role3: 'lacquer flat',
        '#58331c': 'lacquer slab 8 skin=1 way=90 size=16 tone=.5 deep=.02 #4c2b1a',
        '#7a4a28': 'lacquer slab 36 lifted=.043 way=90 size=14 skin=1 tone=.5 edge=.3 #5b351d',
        '#a56c3f': 'none',
        '#1b1614': 'wood slab 14 lifted=.053 way=90 size=14 #150b08 edge=.4 rough=.25 coat=.3',
        '#9aa4b2': 'nickel #c7c6c1',
        '#f3f6fa': 'none',
        '#f4efe2': 'bone flat #c7c1b4 rough=.08',
        '#8d8471': 'none',
        '#f2e8d2': 'bone slab 18 lifted=.057 edge=.5 #cdc5b4',
        '#f1e8d2': 'none',
        '#6f6551': 'none',
        // Two pickups of black plastic, each held by a screw at either end, a rest for the thumb, the bridge.
        '#191a21': 'plastic slab 34 #0a0a0c edge=.35 coat=.35',
        '#212229': 'plastic slab 34 #0a0a0c edge=.35 coat=.35',
        '#1a1a20': 'plastic slab 34 #0a0a0c edge=.5 coat=.35',
        '#050508': 'none',
        '#8a8d99': 'none',
        '#9aa0ae': 'silver much=.5 #d0cfcd',
        '#14151a': 'ink #14151a',
        '#b0bac9': 'chrome much=.3 most=.006 lifted=.038 #cccdcd',
        '#566072': 'hole wider=1',
        '#eef2f7': 'none',
        '#3a4352': 'hole',
        // Three knobs, and where the cable goes in.
        '#7b8698': 'chrome slab 14 edge=.6 #cccdcd',
        '#a9b4c4': 'chrome slab 50 edge=.3 #cccdcd',
        '#e1e7ef': 'none',
        '#20242d': 'ink #14151a',
        '#a2adbd': 'chrome slab 12 edge=.5 #cccdcd',
        '#0c0d12': 'hole',
        // The wings that turn the strings tighter.
        '#a9b3c2': 'chrome much=.28 lifted=.012 #cccdcd',
      },
    },
    over: {
      of: {
        '#e8edf5': 'nickel',
        '#fbf6e9': 'bone flat #e9e2d2 rough=.08',
        '#f2e8d2': 'bone slab 18 edge=.4 #efe6d2',
        '#b4bfcd': 'chrome slab 24 edge=.6',
        '#6c7789': 'none',
        '#1c212b': 'hole',
        '#98a3b4': 'chrome slab 18 edge=.6',
        '#cfd7e2': 'chrome slab 40 edge=.4',
        '#262b35': 'hole',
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
