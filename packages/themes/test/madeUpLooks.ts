/** Three made-up looks that between them make every new choice there is, to lay out and to play. */
import streamer from '../../../themes/celebration/line.json' with { type: 'json' };
import celebration from '../../../themes/celebration/theme.json' with { type: 'json' };

type Json = Record<string, unknown>;

const nobody = { size: 150, shape: { kind: 'none' } };
const bare = { kind: 'none', color: '#fff3e0', air: 'none', confetti: false };

const line = (id: string, change: Json) => ({ ...(streamer as Json), id, ...change });
const theme = (light: string, motion: Json) => ({
  ...(celebration as Json),
  world: { ...celebration.world, light },
  motion: { ...celebration.motion, ...motion },
});

const base = streamer as unknown as Record<string, Json>;

export const MADE_UP = {
  /** Sheets of paper, a line of foil and cuts. */
  loud: {
    theme: theme('bright', {
      between: 'cut',
      beat: 1,
      chapterTurn: 'race',
      ending: 'lights-down',
    }),
    line: line('made-up-loud', {
      ground: {
        surface: 'paper',
        colors: ['#f04e3a', '#d93c2b'],
        parts: [
          ['#f04e3a', '#d93c2b'],
          ['#243ebe', '#1a2f9c'],
          ['#ffb820', '#f0a30c'],
        ],
        dusk: { colors: ['#480834', '#0a0c4c'], words: '#fff3e0' },
        around: 'open',
        light: 'day',
      },
      line: {
        material: 'foil',
        strokes: [{ color: '#d3132c', width: 230 }],
        parts: ['#d3132c', '#1f45e0', '#ffb820'],
        free: true,
      },
      runner: nobody,
      prints: { ...base.prints, frame: 'plain', lands: 'popped' },
      titles: {
        ...base.titles,
        face: 'round',
        color: '#fff3e0',
        enters: 'lines',
        size: 2,
        beside: true,
      },
      drawings: { ...base.drawings, big: [], small: [] },
      opening: {
        ...base.opening,
        picture: undefined,
        kind: 'numbers',
        words: ['Come', 'on in.'],
        plain: ['Come', 'on in.'],
      },
      finish: { ...bare, confetti: true, falls: 'balloons', air: 'mirror' },
    }),
  },
  /** A wall, threads that meet, and an evening. */
  quiet: {
    theme: theme('window', { chapterTurn: 'sun', ending: 'dusk' }),
    line: line('made-up-quiet', {
      ground: {
        surface: 'plaster',
        colors: ['#ecd9bd', '#d9bd97'],
        dusk: { colors: ['#5a2f45', '#2c1626'], words: '#ffe2ae' },
        around: 'open',
        light: 'day',
      },
      line: {
        material: 'strands',
        strokes: [
          { color: '#c89545', width: 30, offset: -14 },
          { color: '#e8c078', width: 30, offset: 14 },
        ],
        meets: { at: 0.75, apart: 900 },
        glows: '#ffd98a',
      },
      runner: nobody,
      titles: { ...base.titles, face: 'fine', color: '#6d4a2a', enters: 'slowly' },
      drawings: { ...base.drawings, big: [], small: [] },
      opening: {
        ...base.opening,
        picture: undefined,
        kind: 'names',
        words: ['{Years} years', 'together'],
        plain: [],
      },
      finish: bare,
    }),
  },
  /** A map, a felt pen and postcards. */
  travels: {
    theme: theme('clear', { chapterTurn: 'stamp', ending: 'whole' }),
    line: line('made-up-travels', {
      ground: { surface: 'map', colors: ['#f3ead2', '#e2d4b0'], around: 'open', light: 'day' },
      line: { material: 'marker', strokes: [{ color: '#d0342c', width: 60 }] },
      prints: { ...base.prints, lands: 'dealt', back: 'postcard' },
      titles: { ...base.titles, face: 'fine', color: '#23308f', enters: 'spaced' },
      opening: { ...base.opening, kind: 'unfolds' },
    }),
  },
} as const;
