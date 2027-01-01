import type { Things } from '../things.ts';

export default {
  place: 'day',
  floor: '#2f79b5',
  // The strings, and the seams of the grip.
  apart: [3, 11],
  // As many dots to the racket as before it grew.
  dots: 0.68,
  of: {
    // A frame of carbon, painted and varnished; a grip wound with tape; and strings.
    role2: 'lacquer #d8d8d8',
    role3: 'rubber cut rough=.45',
    '#20242c': 'leather size=4 deep=.15 rough=.5 #14161b',
    '#555d6b': 'rubber follows much=.4 #0a0b0e',
    '#ffffff': 'plastic much=.8 rough=.3 #ece8da',
  },
} satisfies Things;
