import type { Things } from '../things.ts';

export default {
  place: 'day',
  floor: '#b5683f',
  of: {},
  pictures: {
    // Ash, varnished: its grain runs along it. The grip is wound with leather.
    bat: {
      of: {
        '*': 'wood way=0 size=40 deep=.01 rough=.1 #b98650',
        '#372a25': 'leather follows much=.5 size=5 deep=.25 #17100d',
        '#7a645a': 'leather follows much=.35 size=4 deep=.1 #0c0807',
      },
    },
    mitt: {
      apart: [2],
      of: {
        '1': 'leather size=10 deep=.75 rough=.36 coat=.4 #5e3016',
        '2': 'leather size=8 deep=.4 rough=.4 coat=.4 #34180a',
        // The pocket is a hollow, and the fingers part along grooves.
        '3': 'leather follows sinks much=-.2 size=10 deep=.5 rough=.3 #3c1c0c',
        '6': 'leather follows sinks much=-.9 size=5 #241006',
        '#f0d9a8': 'thread #cdb083',
        '7': 'leather size=6 deep=.3 #a87a48',
      },
    },
  },
} satisfies Things;
