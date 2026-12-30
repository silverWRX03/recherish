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
      apart: [2, 3, 4, 11],
      of: {
        '#f7efe6': 'lacquer slab 18 edge=.2 rough=.2 #f3e8dc',
        '#ffffff': 'paint own flat rough=.5 #e3edf1',
        '#ead5c4': 'lacquer slab 26 edge=.2 rough=.2 #e6cdb9',
        '#5a4a52': 'steel own slab 24 edge=.3 #453a40',
        '#a5713f': 'bare way=0 size=16 coat=.6 most=.03 #b9834c',
        '#e2b27c': 'bare way=0 size=16 coat=.6 most=.03 #b9834c',
        // What a mirror shows of a bright room.
        '3': 'lacquer slab 24 edge=.05 rough=.08 #c3dbe6',
        '5': 'lacquer slab 24 edge=.05 rough=.08 #c3dbe6',
        '7': 'lacquer slab 24 edge=.05 rough=.08 #c3dbe6',
        '#b7c9d2': 'none',
      },
    },
    pointe: {
      of: {
        '#a45772': 'hole',
        '#f7ddd0': 'cloth sinks own #ecc9b8',
        '#fff2f5': 'string own #fff1f3',
        '#e8c9a4': 'leather own slab 5 edge=.5 size=5 #d8b286',
        '#e58aa8': 'satin own slab 4 edge=.7 rough=.24 coat=.7 #db7896',
      },
    },
  },
} satisfies Things;
