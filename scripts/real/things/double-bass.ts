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
  },
  head: {
    apart: [...[0, 17, 34, 51].flatMap((n) => [n + 3, n + 12]), 75, 77, 79, 81, 85, 88],
    of: {
      '#8a6420': 'brass',
      '#c39a40': 'brass',
      '#a87339': 'steel',
      ...Object.fromEntries(
        ['#4a2f0a', '#5b3716', '#ecd084', '#fff6d6', '#f1d199'].map((c) => [c, 'none']),
      ),
    },
  },
});
