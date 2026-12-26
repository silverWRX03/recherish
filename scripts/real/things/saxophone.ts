import type { Things } from '../things.ts';

export default {
  place: 'stage',
  of: {
    '*': 'brass',
    '#17171d': 'lacquer #08080a',
    '#a9abb8': 'none',
  },
  pictures: { note: { of: { '1': 'none' } } },
} satisfies Things;
