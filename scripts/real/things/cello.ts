import { strings } from './violin.ts';

/** Red as cellos have been varnished since Venice. */
export default strings({
  id: 'cello',
  held: [37],
  belly: '#4b2214',
  scroll: '#4a2214',
  grain: 12,
  gut: ['#d3bb93', '#e0cba7', '#ecdcbe', '#f9f0dd'],
  // The spike it stands on.
  body: {
    '#3c4452': 'steel wider=4',
    '#3d4553': 'none',
    '#b4bdca': 'steel lifted=.012 wider=6',
    '3': 'steel',
    '#a9b3c1': 'steel',
    '#dde4ec': 'steel',
  },
});
