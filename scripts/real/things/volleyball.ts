import type { Things } from '../things.ts';

export default {
  place: 'day',
  floor: '#5a4fbf',
  of: {},
  pictures: {
    knees: {
      of: {
        '#2b3350': 'knit own size=4 deep=.12 most=.1 #1f2438',
        '#0d1122': 'hole own',
        '#f4f6f9': 'cloth own size=4 deep=.1 most=.13 #eef0f2',
        '#aab3c4': 'thread own much=.3 #a9abb0',
        role2: 'cloth size=4',
      },
    },
    bottle: {
      of: {
        '#d9f3f0': 'plastic own rough=.1 coat=1 #cdeeea',
        '#7fd0ca': 'plastic own rough=.1 coat=1 #8fd6d0',
        role2: 'paint follows rough=.1 coat=1',
        '#2b3350': 'plastic own most=.14 #20273f',
        '#4c567c': 'plastic own flat #3f4869',
        '#f4f6f9': 'plastic own #f1f2f3',
      },
    },
    post: {
      of: {
        '#db3d60': 'leather size=5 deep=.12 rough=.34 role=2 #d8d8d8',
        '#ffffff': 'thread follows much=.5 size=4',
      },
    },
  },
} satisfies Things;
