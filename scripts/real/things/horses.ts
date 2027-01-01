import type { Things } from '../things.ts';

// Turned from chestnut and rubbed with oil: the grain runs along the body, and down the legs.
const wood = 'bare rough=.36 coat=.6 size=17 deep=.03 tone=.42';
export default {
  place: 'day',
  of: {
    '#a8683f': `${wood} way=0 #633c25`,
    '#8f5531': `${wood} way=90 #5b3620`,
    '#74421f': `${wood} way=0 #4b2b19`,
    '#6a3b20': `${wood} way=90 #3c2212`,
    '#201310': 'bone #15100e rough=.3 coat=.6',
    '#2e1a12': 'hair size=11 deep=.8 way=0 #21130c',
    '#140b08': 'glass #070505',
    '#2a1610': 'hole',
    // The halter, and the cloth on its back.
    '#2f5d8a': 'cloth slab 4 size=6 #24507e',
    '#f3e2c2': 'cloth slab 5 size=5 #efe3cb',
  },
  pictures: {
    stable: {
      stands: true,
      of: {
        '#a5432f': 'bare slab 12 edge=.1 way=90 size=24 rough=.6 coat=.1 #6d2b1f',
        '#7f2f20': 'ink flat #4d1a10',
        '#24160f': 'hole',
        '#3a2417': 'hole',
        '#d9b45a': 'hair size=9 deep=.8 #b18b45',
        '#c98f52': 'bare slab 20 edge=.15 way=90 size=22 #a06a38',
        '#9a6832': 'ink flat #5f3a17',
        '#f3e2c2': 'bare slab 28 edge=.15 cut size=20 tone=.3 rough=.5 #efe0c4',
        '#2b2f36': 'steel slab 30 #2b2f36',
        '#aab2bd': 'steel own slab 24 edge=.4',
        '#4a3528': 'bare slab 40 edge=.2 cut size=22 #46301f',
        '#6d5140': 'none',
        '#2f5d8a': 'cloth own slab 34 size=6 #24507e',
        '#f4c23d': 'brass own slab 38',
        '#6b2519': 'none',
      },
    },
    bale: {
      of: {
        '#dcb85e': 'hair size=8 deep=1.4 way=0 rough=.6 coat=.1 #9c7434',
        '#d9b45a': 'bare most=.02 #b8934c',
        '#b48d38': 'bare most=.008 #96742f',
        '#c9483a': 'wound size=8 deep=.5 #b83a2c',
      },
    },
    // Along the back, where the drawing goes from one of these colors to another.
    'body-croup': { of: { '#8f5531': `${wood} way=0 #603a23` } },
    'body-chest': { of: { '#8f5531': `${wood} way=0 #603a23` } },
    fence: {
      of: {
        '#2f6b33': 'leather size=17 deep=2.4 rough=.6 coat=.25 #17350f',
        '#5b9a4a': 'satin rough=.5 coat=.3 #355c28',
        '#fffaf0': 'lacquer #f7f3e8',
        '#e0452c': 'paint coat=1 rough=.06 #b9281a',
        '#fcf6eb': 'lacquer slab 40 edge=.18 #f7f1e4',
        '#8f7a50': 'none',
        '#8f2412': 'none',
        '#aab2bd': 'metal slab 34 edge=.5 rough=.35 #aeb5bd',
        '#2b2f36': 'none',
        '#f4c23d': 'lacquer most=.02 #e09c14',
      },
    },
    daisy: {
      dots: 2,
      of: {
        '#fffdf4': 'satin much=.7 rough=.55 coat=.15 #cfcbbd',
        '#d8d2b8': 'ink flat #8f8b78',
        '#f2b632': 'felt size=5 deep=1 #d98f10',
      },
    },
  },
} satisfies Things;
