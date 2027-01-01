import type { Things } from '../things.ts';

export default {
  place: 'day',
  floor: '#5a4fbf',
  of: {},
  pictures: {
    // A knitted sleeve round a knee, with a cushion that is sewn through in three places.
    knees: {
      of: {
        '#2b3350': 'knit own size=5 deep=.35 most=.4 rough=.45 coat=.5 #2b3352',
        '#0d1122': 'hole own',
        '#f4f6f9': 'cloth own size=4 deep=.12 most=.4 #d9dbde',
        '#aab3c4': 'cloth own sinks follows much=-.9 size=4 #b9bdc4',
        role2: 'cloth size=4',
      },
    },
    // Soft clear plastic: what is in it shows, and where it ends.
    bottle: {
      dots: 1.5,
      apart: [4],
      of: {
        '#d9f3f0': 'plastic own rough=.08 coat=1 most=.5 #a5cbc7',
        '#7fd0ca': 'paint own follows rough=.08 coat=1 #4fa59f',
        role2: 'paint follows rough=.14 coat=1 #a8a8a8',
        '#ffffff': 'paint own follows rough=.1 #ffffff',
        '#2b3350': 'plastic own most=.5 rough=.25 #262e4b',
        '#4c567c': 'plastic own follows much=.7 #3a4468',
        '#f4f6f9': 'plastic own #e9eaec',
      },
    },
    // Foam in vinyl, wrapped round the post and strapped.
    post: {
      of: {
        '#db3d60': 'leather size=5 deep=.12 rough=.24 most=.6 much=1.5 role=2 #a4a4a4',
        '#ffffff': 'cloth own follows much=.5 size=4 #e6e7e9',
      },
    },
  },
} satisfies Things;
