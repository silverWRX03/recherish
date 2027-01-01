import type { Things } from '../things.ts';

const look = 'rough=.16 #dfe8f7';
/** Keys stand on posts, clear of the round wood: none of them leans with it. */
const key = `silver much=.5 lifted=.022 ${look}`;
const lid = `silver much=.28 lifted=.024 ${look}`;
/** Maple under a red-brown varnish. */
const maple = 'wood #482010 much=.75 size=14 tone=.6 coat=.8 rough=.16';
export default {
  place: 'stage',
  rays: 420,
  of: {
    '*': `silver much=.5 ${look}`,
    '#a7b2c0': `silver much=.3 ${look}`,
    '#86321a': maple,
    '#ae4f29': maple,
    '#521a0c': maple,
    // Sleeves of metal round the wood.
    '#aab5c4': 'silver slab 4 follows edge=1 rough=.14 #dfe8f7',
    // What was drawn as an edge or a shine.
    '#2a0d06': 'none',
    '#f3b083': 'none',
    '#8d98a8': 'none',
    '#ffffff': 'none',
  },
  pictures: {
    keys: {
      dots: 1,
      room: 50,
      of: {
        '*': key,
        '#3c4452': key,
        '#a7b2c0': lid,
        '#86321a': `${maple} way=90`,
        '#ae4f29': `${maple} way=90`,
        '#521a0c': `${maple} way=90`,
        // The seat strap, and the rest for the hand.
        '#6b4426': 'leather #40260f slab 8 edge=.6 size=7',
        '#2c1a0e': 'none',
        '#1a0d05': 'hole',
        '#2a272c': 'lacquer #141215 much=.6 rough=.14 lifted=.03',
        '#08080a': 'none',
        '#5a565e': 'lacquer #141215 much=.6 rough=.14 lifted=.03',
        // Two blades of cane, bound with wire, and a knob of thread.
        '#d9b36a': 'bare #c39a55 way=60 size=12 much=.5',
        '#f0d79a': 'bare #dcbf85 way=60 size=12 slab 2 edge=1',
        '#2f6b4d': 'thread #1f5238 size=9 much=.9',
        '#143a27': 'none',
        '#b58a3a': 'brass',
      },
    },
    bell: {
      of: {
        '*': `silver much=.5 lifted=.04 ${look}`,
        '#a7b2c0': `silver much=.3 lifted=.045 ${look}`,
        // A pale ring at the very end, and the bore inside it.
        '#fbf3e0': 'bone much=.7',
        '#8f7f5c': 'none',
        '#b9a77e': 'bone much=.4',
        '#1a0804': 'hole',
      },
    },
    // Enamel, in the color it is drawn in: silver would be lost on pale boards.
    note: { of: { '*': 'lacquer #143a27 much=.7' } },
  },
} satisfies Things;
