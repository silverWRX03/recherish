import { strings } from './violin.ts';

/** Red as cellos have been varnished since Venice. */
export default strings({
  id: 'cello',
  belly: '#4b2214',
  scroll: '#4a2214',
  grain: 16,
  wire: 9,
  pins: [7, 15, 22, 30],
  holes: [9, 10, 24, 25, 26, 28, 29, 30],
  bridge: [46, 48, 50],
  gut: ['#c98a45', '#dfae6b', '#efcf98', '#fbeccb'],
  // The spike it stands on.
  body: {
    '#43240c': 'bare slab 34 way=0 size=7 wider=16 #a87f5a',
    '#3c4452': 'steel wider=4',
    '3': 'steel',
    '#a9b3c1': 'steel',
    '#dde4ec': 'steel',
  },
});
