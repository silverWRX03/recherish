import type { Things } from '../things.ts';

const silk = 'satin rough=.24 coat=.7';
export default {
  place: 'room',
  of: {
    // Her bodice, and the net of the tutu.
    '#f3b6c8': `${silk} own #e08aa6`,
    '#f6bacb': 'cloth own slab 10 edge=.5 size=3 deep=.12 #eb9fb6',
    '#ffe6ee': `${silk} own #f3c2d0`,
    '#ffeef3': 'cloth own slab 14 edge=.6 size=3 deep=.12 #f6c6d4',
    '#eda6bb': 'cloth own flat size=3 deep=.12 #dd8ca6',
    '#d9799a': `${silk} own #c4597b`,
    '#ffe3ea': 'silver own',
    '#e58aa8': `${silk} own #d9708f`,
    '#c9718f': `${silk} own #c05f80`,
    // His shirt, tights and slippers.
    '#b03a62': 'knit own size=3 deep=.1 #a8375c',
    '#84284a': 'knit own size=3 deep=.1 #7f2747',
    '#46305c': 'knit own size=3 deep=.08 #433058',
    '#35234a': 'knit own size=3 deep=.08 #342449',
    '#23162f': 'leather own size=5 #221730',
  },
  pictures: {
    mirror: {
      stands: true,
      apart: [2, 3, 4, 5, 11],
      of: {
        '#f7efe6': 'lacquer slab 18 edge=.2 rough=.2 #f3e8dc',
        // What a mirror shows of a bright room, and the light that lies across it.
        '#ffffff': 'paint own flat rough=.3 #b9ced8',
        '#ead5c4': 'lacquer slab 26 edge=.2 rough=.2 #e6cdb9',
        '#5a4a52': 'steel own slab 24 edge=.3 #453a40',
        '#a5713f': 'bare way=0 size=16 deep=.04 tone=.5 rough=.4 coat=.3 round #a9794c',
        '#e2b27c': 'bare way=0 size=16 deep=.04 tone=.5 rough=.4 coat=.3 round #a9794c',
        '3': 'glass own slab 4 edge=.04 rough=.06 #86a4b3',
        '5': 'glass own slab 4 edge=.04 rough=.06 #86a4b3',
        '7': 'glass own slab 4 edge=.04 rough=.06 #86a4b3',
        '#b7c9d2': 'none',
      },
    },
    // Satin over a stiff box, linen inside, a sole of leather under the middle of the foot, and ribbons lying flat.
    pointe: {
      apart: [4, 6, 14],
      of: {
        '#f3b6c8': `${silk} own most=.3 #e08aa6`,
        '#c46f8d': 'cloth sinks own size=3 deep=.15 #a5506f',
        '#dd8ba5': `${silk} own #cd6f8e`,
        '#f7ddd0': 'cloth own flat size=3 deep=.2 #dcb9a8',
        '#fff2f5': 'string own #fff1f3',
        '#e8c9a4': 'leather own slab 4 edge=.4 size=5 #c79d6e',
        '#b08a5c': 'leather own flat #9a734a',
        '#cf7493': 'satin own slab 2 edge=.3 rough=.24 coat=.7 #b35676',
        '#eb9ab4': 'satin own slab 3 edge=.3 rough=.2 coat=.8 #cb6a8a',
        // A boy's: soft leather, two elastics crossed over the instep, and a sole in two parts.
        '#2d2833': 'leather own most=.3 size=5 deep=.2 rough=.45 coat=.3 #1e1c22',
        '#1b1820': 'hole own',
        '#4a4552': 'leather own #4a4552',
        '#57505f': 'cloth own slab 3 edge=.3 #3a3640',
        '#d5cbc1': 'cloth own flat size=3 deep=.2 #b5aba1',
        '#857a80': 'leather own slab 4 edge=.4 size=5 #665d62',
        '#17141c': 'leather own flat #1d1a22',
      },
    },
  },
} satisfies Things;
