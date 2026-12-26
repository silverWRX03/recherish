import { strings } from './violin.ts';

/** Its strings are too strong for pegs of wood: screws of brass hold them. */
export default strings({
  id: 'double-bass',
  belly: '#432813',
  scroll: '#422612',
  grain: 18,
  wire: 9,
  holes: [9, 10, 24, 25, 26, 28, 29, 30],
  bridge: [46, 48, 50],
  gut: ['#b9794a', '#d3a06a', '#e6cda3', '#f5ead3'],
  body: {
    '#43240c': 'bare slab 34 way=0 size=7 wider=22 #a87f5a',
    '#3c4452': 'steel wider=4',
    '#a9b3c1': 'steel',
    '#dde4ec': 'steel wider=10',
    '4': 'lacquer #0b0908',
  },
  head: {
    apart: [0, 17, 34, 51].flatMap((n) => [n, n + 3, n + 4, n + 6, n + 9, n + 12]),
    of: {
      '#8a6420': 'brass',
      '#c39a40': 'brass',
      '#ecd084': 'brass',
      '#a87339': 'steel',
      '#5b3716': 'steel wider=6',
      '#4a2f0a': 'none',
      '#fff6d6': 'none',
      '#f1d199': 'none',
    },
  },
});
