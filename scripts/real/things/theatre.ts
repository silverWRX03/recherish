import type { Things } from '../things.ts';

const leaf = 'plastic rough=.55 coat=.12';
const petal = 'plastic rough=.6 coat=.08';
const iron = 'metal rough=.3 #56545c';
const black = 'plastic rough=.3 #17161a';
const tab = 'paper slab 2';
export default {
  place: 'stage',
  of: {},
  pictures: {
    // A cross of cloth tape on the boards: here is where one stands.
    mark: {
      of: {
        '#18a9b0': 'cloth slab 3 edge=.4 size=3.5 deep=.3 #0a6a72',
        '#0c6f78': 'none',
        '#66dbd8': 'none',
      },
    },
    rose: {
      apart: [2, 5, 6, 7, 8, 11, 14, 17, 18, 19, 20, 21, 22, 23, 26, 27, 28],
      of: {
        '2': `${leaf} #1d4a1f`,
        // Veins lie in the leaves as grooves, and each petal is a cup that lies over the one before.
        '#0f3a1b': `${leaf} sinks follows much=-.8 #0f2a12`,
        '#2c7a37': `${leaf} #1d4a1f`,
        '#6bb85a': 'none',
        '#7d0a1e': `${petal} own slab 20 edge=1 #43040c`,
        '#b8112c': `${petal} own slab 20 edge=1 #760816`,
        '#dd2e47': `${petal} own slab 20 edge=1 #8e0c20`,
        '#f7697a': `${petal} own sinks follows much=-.9 #4a050f`,
        '#3f0410': 'none',
      },
    },
    // The one lamp that burns on an empty stage, and what lies about it.
    ghost: {
      apart: [10, 11, 14, 15, 52, 54, 56],
      of: {
        role3: 'none',
        '#000000': 'rubber #0e0d10',
        '#4b444c': 'none',
        '#6d5233': 'rubber #17140f',
        '#2b2930': iron,
        '#4a434a': 'none',
        '#e9c98e': 'none',
        '#0b0a0d': iron,
        '#17161b': iron,
        '#5d5862': iron,
        '#8c6a43': iron,
        '#c98f35': 'brass',
        '#8a5c18': 'brass',
        '#4a2f0a': 'brass',
        '#fffceb': 'glow #ffe7ae',
        '#f2b445': 'none',
        '#d99a3c': 'none',
        '#ff9a2e': 'glow #ffc070',
        '#ffffff': 'none',
        '#c08d4c': 'brass',
        '#d9a45c': 'brass',
        '#2a1a0d': 'none',
        // The bucket, and what is in it.
        '#a9b0b8': 'satin rough=.4 coat=.3 #7f868e',
        '#6a7079': 'metal rough=.35 #6a7079',
        '#e6eaee': 'satin rough=.4 coat=.3 #949aa1',
        '#22252b': 'none',
        '#f3ead6': 'paper flat #b3a684',
        '#cdbf9f': 'paper flat #958a6c',
        '#1f8f9c': 'lacquer #1b8894',
        '#0f5b69': 'lacquer #0f5b69',
        '#62cdd2': 'none',
        '#b56a2c': 'wood size=14 way=8 #a55a22',
        '#ecae68': 'none',
        '#4c260c': 'hole',
        '#3a2a1e': 'hair size=6 way=8 #2f2118',
        // The prompt book.
        '#08070a': 'leather slab 14 #131217',
        '#1c1a22': 'leather slab 14 #131217',
        '#efe3c6': 'paper #efe3c6',
        '#fff8e6': 'paper #fbf3df',
        '#cbb88f': 'none',
        '#8d939d': 'steel',
        '#8b7a62': 'ink',
        '#7d6d58': 'ink',
        '#5b4a3a': 'ink',
        '#cf3b35': tab,
        role2: tab,
        '#f2c04b': tab,
        '#2f7fb8': tab,
        '#5a3a0c': 'none',
        '#f6b93a': 'lacquer',
        '#f0dcb4': 'bare size=8',
        // The headset of whoever calls the show.
        '#36333d': black,
        '#8d8794': 'none',
        '#4a4650': black,
        '#3b3843': 'leather size=7 #1d1b21',
        '#6d6876': 'none',
        '#17151b': black,
        '#5b5663': 'none',
        '#57525e': 'none',
      },
    },
  },
} satisfies Things;
