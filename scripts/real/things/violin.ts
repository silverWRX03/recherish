import type { Of } from '../stuffs.ts';
import type { Look, Things } from '../things.ts';

const EBONY = '#0b0908 rough=.16';

/** What is different about each of the four: their varnish, and which piece is which where a color doesn't tell. */
export interface Strings {
  /** Its own picture's name. */
  id: string;
  /** The belly, the scroll that is turned out of the same maple, and the inside of the box for the pegs. */
  belly: string;
  scroll: string;
  inside?: string;
  /** How large the grain of the belly is. */
  grain?: number;
  /** The silver wire round the bow's stick, by its number: the ring on the frog is silver too. */
  wire: number;
  /** The gold pins in the heads of its pegs, by their number. */
  pins?: readonly number[];
  /** The holes in the belly and the bridge, by their place in the drawing: too small to be told apart by themselves. */
  holes: readonly number[];
  bridge: readonly number[];
  /** The strings' own ends, by the color they are drawn in: the silk round them keeps its own. */
  gut: readonly string[];
  body?: Of;
  head?: Look;
}

/** What each of the four pegs is drawn with, ten shapes to each: its shaft, the string wound on it, its head, a pin. */
const PEGS = [0, 10, 20, 30].flatMap((n) => [n, n + 3, n + 6, n + 9]);

const all = (keys: readonly (string | number)[], of: string): Of =>
  Object.fromEntries(keys.map((k) => [k, of]));

/** The violin and all that are built like it. */
export const strings = (own: Strings): Things => ({
  place: 'stage',
  of: {
    // Ebony that hands and cloths have polished.
    ...all(['#262129', '#2a252e', '#4a4350', '#1e1a20', '#040304'], `lacquer ${EBONY}`),
    // Of what is very small only the line round it is found: made wide enough to be all of it.
    '#060507': `lacquer wider=4 ${EBONY}`,
    '#170804': 'hole',
    '#a79fb3': 'none',
    ...all(['#727c8c', '#a9b3c1', '#3c4452', '#dde4ec', '#ffffff'], 'nickel'),
  },
  pictures: {
    note: { of: { '*': 'gold most=.08' }, bright: 1.1 },
    [own.id]: {
      apart: [...own.holes, ...own.bridge],
      of: {
        // Spruce under many coats of varnish, and a fine dark line let in along the edge.
        '*': `lacquer much=.2 most=.1 lifted=.016 skin=4 way=90 size=${own.grain ?? 8} deep=.8 rough=.1 ${own.belly}`,
        '#d9a868': 'ink #1c0e06',
        ...all(['#f2c688', '#ecb878', '#f1d199'], 'none'),
        // The board under the strings stands free of the belly.
        '#2a252e': `lacquer much=.45 lifted=.03 ${EBONY}`,
        '#231f26': `lacquer much=.35 ${EBONY}`,
        // The bridge, of plain maple.
        ...all(['#e9c98c', '#d6a765'], 'bare slab 34 way=0 size=7 #a87f5a'),
        '#43240c': 'bare slab 34 way=0 size=7 wider=5 #a87f5a',
        '#fff0c8': 'bare slab 4 way=0 size=7 #b89068',
        '#1a0a05': `wood slab 10 lifted=.02 way=90 size=8 ${own.inside ?? '#28160d'}`,
        ...own.body,
      },
    },
    scroll: {
      apart: own.head?.apart ?? PEGS,
      of: {
        '*': `lacquer much=.7 ${own.scroll}`,
        ...all(
          [
            '#ffe0a2',
            '#ec9c40',
            '#f2c688',
            '#bf7634',
            '#ffcd92',
            '#d47236',
            '#ecb878',
            '#b87b42',
            '#d19352',
          ],
          `lacquer much=.7 ${own.scroll}`,
        ),
        ...all(['#3a1105', '#230d07', '#260705', '#140704'], 'none'),
        '#262129': `lacquer much=.8 ${EBONY}`,
        '#1a0f08': 'none',
        ...all(['#e9dcc0', ...(own.pins ?? [])], 'gold wider=2'),
        ...all(own.gut, 'string'),
        '#1e1a20': `lacquer slab 20 edge=.6 ${EBONY}`,
        ...own.head?.of,
      },
    },
    bow: {
      of: {
        // A stick of Pernambuco, white horsehair, silver and ebony.
        '*': 'wood way=90 size=6 #5a2a16',
        ...all(['#7c6a48', '#f0b48c', '#ffbe96', '#f0aa7c'], 'none'),
        ...all(
          ['#d9c79f', '#c8b58c', '#f2e8cf'],
          'hair slab 4 edge=.4 size=5 deep=.3 rough=.5 coat=.4 #d8c8b0',
        ),
        '#fbf5e6': 'bone slab 8',
        '#6d5f47': 'bone slab 7',
        ...all(['#a9b3c1', '#727c8c', '#dde4ec', '#ffffff'], 'silver'),
        '#262129': 'ebony slab 16 edge=.5',
        [own.wire]: 'silver skin=10 size=6 deep=.35',
        [own.wire + 2]: 'leather #2a1a12 size=4',
        '#f4eee6': 'bone flat #c4ccc6',
      },
    },
    ends: {
      of: {
        // Colored silk, and the ball of brass that holds it.
        '*': 'thread',
        ...all(own.gut, 'string'),
        ...all(['#fffaf0', '#fff6e2', '#1d120c'], 'none'),
        '#c39a40': 'brass',
        '#2a1a08': 'hole',
      },
    },
  },
});

export default strings({
  id: 'violin',
  belly: '#6f411e',
  scroll: '#683a1c',
  wire: 7,
  pins: [9, 18, 26, 34],
  holes: [15, 16, 17, 19, 20, 21],
  bridge: [37, 39, 41],
  gut: ['#e3c188', '#33190c', '#ecd09a', '#f3dfb4', '#f8ecd2'],
});
