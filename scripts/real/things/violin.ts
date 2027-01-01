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
  /** How large the grain of the belly is, and how thick the board under the strings. */
  grain?: number;
  high?: number;
  /** The strings' own ends, by the color they are drawn in: the silk round them keeps its own. */
  gut: readonly string[];
  /** Where in the drawing the slots for the strings are, or the arms of the small screws: dark on dark, or small. */
  held: readonly number[];
  /** Which pieces the silk round the four ends is: said by number, or it would be taken for a shine on the line below it. */
  silk?: readonly number[];
  body?: Of;
  head?: Look;
}

/** What each of the four pegs is drawn with over the strings, six shapes to each: the string wound on it, its head, a pin. */
const PEGS = [0, 6, 12, 18].flatMap((n) => [n + 1, n + 2, n + 5]);
/** The ends of the strings, of the violin, the viola, the cello and the double bass: a little darker than in the light. */
const ENDS = [
  ...['#bfb4a3', '#d0c7b7', '#e2dacb', '#f6f1e6'],
  ...['#bdb2a2', '#cfc6b8', '#e0d9cc', '#f5f1e8'],
  ...['#b9aa98', '#ccbfae', '#dfd5c7', '#f6f0e6'],
  ...['#ae9c88', '#c4b5a2', '#dacebd', '#f2eadd'],
];
/** The two hollows that run down the back of the scroll. */
const HOLLOWS = [41, 44];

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
    // The small screws on the tailpiece that tune a string finely.
    ...all(['#1d2129', '#4f5867', '#d5dce5'], 'none'),
    ...all(['#8b95a5', '#aab4c2'], 'nickel'),
    ...all(['#727c8c', '#a9b3c1', '#3c4452', '#dde4ec', '#ffffff'], 'nickel'),
  },
  pictures: {
    note: { of: { '*': 'gold most=.08' }, bright: 1.1 },
    [own.id]: {
      apart: own.held,
      rays: 360,
      of: {
        // Spruce with its fine straight grain under many coats of varnish, and a dark line let in along the edge.
        '*': `wood much=.2 most=.06 lifted=.016 way=90 size=${own.grain ?? 11} deep=.004 tone=.45 rough=.07 ${own.belly}`,
        '#000000': 'none',
        '#d9a868': 'ink #1c0e06',
        ...all(['#f2c688', '#ecb878', '#f1d199'], 'none'),
        // The board under the strings, and what holds them at the other end, stand free of the belly.
        '#2a252e': `lacquer much=.34 most=.02 lifted=.055 ${EBONY}`,
        '#231f26': `lacquer much=.3 most=.02 lifted=.045 ${EBONY}`,
        // The bridge, of plain maple, and what is cut out of it.
        '#e2bd80': `bare slab ${(own.high ?? 24) * 2.6} edge=.14 way=0 size=9 tone=.5 deep=.01 #a8804f`,
        '#43240c': 'none',
        '#3d1a08': 'ink #4a2a14',
        '#fff0c8': 'none',
        '#1a0a05': `wood slab 10 lifted=.02 way=90 size=8 ${own.inside ?? '#28160d'}`,
        ...own.body,
      },
    },
    scroll: {
      apart: own.head?.apart ?? [...PEGS, ...HOLLOWS],
      rays: 300,
      of: {
        '*': `lacquer much=.7 lifted=.012 ${own.scroll}`,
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
          `lacquer much=.7 lifted=.012 ${own.scroll}`,
        ),
        ...all(['#3a1105', '#230d07', '#260705', '#140704'], 'none'),
        // The hollows that run down the back of the scroll.
        ...all(
          ['#3a1107', '#230d09', '#260707', '#140706'],
          `lacquer follows sinks much=-1.1 wider=3 ${own.scroll}`,
        ),
        '#262129': `lacquer much=.8 ${EBONY}`,
        ...all(['#1a0f08', '#4a4350'], 'none'),
        ...all(['#e9dcc0', '#8a6a2c'], 'gold wider=2'),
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
        '#6d5f47': 'bone slab 7 wider=5',
        ...all(['#a9b3c1', '#727c8c', '#dde4ec', '#ffffff'], 'silver wider=2'),
        '#262129': 'ebony slab 16 edge=.5',
        // Silver wire is wound round the stick, and leather where the thumb lies.
        ...all(
          ['#3d4553', '#747e8e', '#a7b1bf', '#dbe2ea'],
          'silver skin=10 size=6 deep=.35 way=90',
        ),
        ...all(['#0a0605', '#1a1412', '#2d2420', '#54463f'], 'leather #2a1a12 size=4'),
        ...all(['#260a05', '#1c0804', '#1e0704', '#120503'], 'none'),
        '#f4eee6': 'bone flat #c4ccc6',
      },
    },
    ends: {
      // Dark silk beside the dark line round it would be taken for a part of that line.
      apart: [5, 15, 25, 35],
      of: {
        // Colored silk, and the ball of brass that holds it.
        '*': 'thread',
        ...all(own.silk ?? [2, 10, 18, 25], 'thread'),
        ...all(ENDS, 'string'),
        ...all(
          ['#fffaf0', '#fff6e2', '#1d120c', '#33190c', '#26120a', '#200b06', '#150a06'],
          'none',
        ),
        '#c39a40': 'brass',
        '#2a1a08': 'hole',
      },
    },
  },
});

export default strings({
  id: 'violin',
  held: [28],
  belly: '#6f411e',
  scroll: '#683a1c',
  gut: ['#dcc79e', '#e6d4b0', '#efe1c4', '#faf3e2'],
});
