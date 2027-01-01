import { strings } from './violin.ts';

/** Its strings are too strong for pegs of wood: screws of brass hold them. */
export default strings({
  id: 'double-bass',
  held: [37],
  silk: [3, 11, 19, 26],
  belly: '#432813',
  scroll: '#422612',
  grain: 13,
  gut: ['#cdb48c', '#dcc6a2', '#e9d8ba', '#f7edd8'],
  body: {
    '#3c4452': 'steel wider=4',
    '#3d4553': 'none',
    '#b4bdca': 'steel lifted=.012 wider=8',
    '#a9b3c1': 'steel',
    '#dde4ec': 'steel wider=10',
    '4': 'lacquer #0b0908',
    // The board under the strings and what holds them at the other end, which stand free of the belly.
    '24': 'lacquer much=.34 most=.02 lifted=.055 #0b0908 rough=.16',
    '21': 'lacquer much=.3 most=.02 lifted=.045 #0b0908 rough=.16',
    // What the strings are wound on.
    '#a87339': 'steel lifted=.03',
    '#5b3716': 'none',
  },
  head: {
    apart: [...[0, 15, 30, 45].flatMap((n) => [n + 1, n + 10]), 67, 69, 71, 73, 77, 80],
    of: {
      '#8a6420': 'brass',
      '#c39a40': 'brass',
      ...Object.fromEntries(['#4a2f0a', '#ecd084', '#fff6d6', '#f1d199'].map((c) => [c, 'none'])),
    },
  },
});
