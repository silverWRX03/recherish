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
} satisfies Things;
