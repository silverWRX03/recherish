import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import streamer from '../../../themes/celebration/line.json' with { type: 'json' };
import celebration from '../../../themes/celebration/theme.json' with { type: 'json' };
import { FAVORITES, loadFavorite, loadTheme, THEMES } from '../src/index.ts';

type Sheet = Record<string, Record<string, unknown>>;

/** Celebration's own line with some things said differently, part by part. */
const sheet = (change: Sheet) => {
  const base = streamer as unknown as Sheet;
  return loadFavorite({
    ...base,
    ...Object.fromEntries(Object.entries(change).map(([k, v]) => [k, { ...base[k], ...v }])),
  });
};
const look = (change: Sheet) => {
  const base = celebration as unknown as Sheet;
  return loadTheme({
    ...base,
    ...Object.fromEntries(Object.entries(change).map(([k, v]) => [k, { ...base[k], ...v }])),
  });
};
const problem = (r: ReturnType<typeof sheet> | ReturnType<typeof look>) => (r.ok ? '' : r.problem);

describe("what is new in a look's line", () => {
  it('changes nothing for a sheet that leaves it out', () => {
    for (const f of FAVORITES) {
      // Only the pencil draws with something of its own.
      expect(f.line.material, f.id).toBe(f.id === 'pencil' ? 'graphite' : 'strokes');
      expect(f.line.free, f.id).toBe(false);
      expect(f.titles.enters, f.id).toBe('letters');
      expect(f.titles.size, f.id).toBe(1);
      expect(f.titles.beside, f.id).toBe(false);
      expect(f.opening.kind, f.id).toBe('words');
      expect(f.prints.back, f.id).toBe('plain');
      expect(f.ground.parts ?? f.ground.dusk ?? f.line.parts ?? f.line.glows, f.id).toBeUndefined();
    }
  });

  it.each<[string, Sheet]>([
    ['a wall', { ground: { surface: 'plaster', dusk: { colors: ['#5a2f45', '#2c1626'] } } }],
    [
      'a map that unfolds',
      {
        ground: { surface: 'map' },
        opening: { kind: 'unfolds' },
        prints: { back: 'postcard', lands: 'dealt' },
      },
    ],
    [
      'a color for each part',
      {
        ground: {
          parts: [
            ['#ffd23f', '#f2b705'],
            ['#3fa7ff', '#1f7fd6'],
          ],
        },
        line: { parts: ['#e5352b', '#2456d6'] },
      },
    ],
    ["a stage's curtain", { curtain: { colors: ['#b3202f', '#4f0a12'], trim: '#e0b04a' } }],
    ['a line that shines where it is new', { line: { fresh: '#ffc652' } }],
    ['a board of squares', { ground: { surface: 'squares', colors: ['#b98652', '#5a3723'] } }],
    ['a line nobody is seen drawing', { runner: { shape: { kind: 'none' } } }],
    ['large round words beside the photos', { titles: { face: 'round', size: 2.4, beside: true } }],
    ['thin words and no drawings', { titles: { face: 'fine' }, drawings: { big: [], small: [] } }],
    ['foil', { line: { material: 'foil', free: true }, prints: { lands: 'popped' } }],
    ['a felt pen', { line: { material: 'marker' }, titles: { enters: 'spaced' } }],
    [
      'two threads that meet and glow',
      {
        line: {
          material: 'strands',
          strokes: [
            { color: '#d9a441', width: 16, offset: -12 },
            { color: '#f0cf85', width: 16, offset: 12 },
          ],
          meets: { at: 0.6, apart: 900 },
          glows: '#ffd98a',
        },
      },
    ],
    [
      'balloons and a mirror ball',
      { finish: { falls: 'balloons', air: 'mirror', confetti: true } },
    ],
    ...['numbers', 'names'].map((kind): [string, Sheet] => [
      `an opening of ${kind}`,
      { opening: { kind } },
    ]),
    ...['lines', 'slowly', 'spaced'].map((enters): [string, Sheet] => [
      `titles that enter ${enters}`,
      { titles: { enters } },
    ]),
  ])('loads %s', (_name, change) => {
    expect(problem(sheet(change))).toBe('');
  });

  it.each<[Sheet, string]>([
    [{ ground: { surface: 'carpet' } }, 'ground → surface'],
    [{ curtain: { colors: ['#b3202f'], trim: '#e0b04a' } }, 'curtain → colors'],
    [{ line: { fresh: 'bright' } }, 'use a color such as #f1b833'],
    [{ ground: { parts: [] } }, 'ground → parts'],
    [{ ground: { parts: [['#ffffff', 'red']] } }, 'use a color such as #f1b833'],
    [{ ground: { dusk: { colors: ['#ffffff'] } } }, 'ground → dusk'],
    [{ line: { material: 'rope' } }, 'line → material'],
    [{ line: { material: 'foil', hum: 8 } }, 'only a line of strokes can hum'],
    [
      { line: { material: 'marker', afar: [{ color: '#112233', width: 40 }] } },
      'only a line of strokes can look different from afar',
    ],
    [
      { line: { material: 'strands', strokes: [{ color: '#d9a441', width: 16 }] } },
      'give each thread a stroke of its own, two or more',
    ],
    [{ line: { meets: { at: 0.5, apart: 900 } } }, 'only threads can meet'],
    [{ titles: { enters: 'spinning' } }, 'titles → enters'],
    [{ opening: { kind: 'unfolds' } }, 'only a map can unfold'],
    [{ prints: { lands: 'thrown' } }, 'prints → lands'],
    [{ prints: { back: 'lined' } }, 'prints → back'],
    [{ opening: { kind: 'song' } }, 'opening → kind'],
    [{ opening: { cover: 'valves' } }, 'there is no "valves" in this sheet'],
    [
      { opening: { view: { at: [0, 0], wide: 2400 }, ready: 0 } },
      'needs a "picture" with some of the line "ready" on it',
    ],
    [{ finish: { falls: 'balloons', confetti: false } }, 'for the balloons to fall'],
    [
      { runner: { across: [-90, 90] }, move: { hop: { height: 0, length: 0, fade: 0 } } },
      'how long each hop is',
    ],
    [
      { opening: { waits: 'steps' }, runner: { shape: { kind: 'none' } } },
      'give the runner "steps" to go through',
    ],
    [
      {
        line: { beads: { picture: 'stick', size: 90, at: 'leaps', goes: 'after' } },
        pictures: {
          stick: { box: [0, 0, 9, 9], shapes: [{ d: 'M0,0 L9,9', stroke: '#ffffff', width: 2 }] },
        },
      },
      'only what stands at "landings" can go again',
    ],
    [
      {
        ground: {
          marks: {
            color: '#ffffff',
            width: 30,
            opacity: 0.4,
            shapes: [{ at: 'half', figure: 'male' }],
          },
        },
      },
      'say in "wears" which figure is drawn at first',
    ],
  ])('turns %j away in plain words', (change, says) => {
    expect(problem(sheet(change))).toMatch(/^This favorite can't be used: /);
    expect(problem(sheet(change))).toContain(says);
  });
});

describe('every look', () => {
  it('has its tiny picture for the menu', () => {
    for (const { id } of THEMES)
      expect(existsSync(new URL(`../../../themes/${id}/look.webp`, import.meta.url)), id).toBe(
        true,
      );
  });
});

describe('what is new in a look', () => {
  it('changes nothing for a look that leaves it out', () => {
    for (const t of THEMES.filter((q) => !q.motion.beat))
      expect(t.motion.between, t.id).toBe('glide');
  });

  it.each<[string, Sheet]>([
    ['evening sun', { world: { light: 'window' }, motion: { chapterTurn: 'sun', ending: 'dusk' } }],
    [
      'cuts on a beat',
      {
        world: { light: 'bright' },
        motion: { between: 'cut', beat: 0.5, chapterTurn: 'race', ending: 'lights-down' },
      },
    ],
    ['stamps', { motion: { chapterTurn: 'stamp', ending: 'whole' } }],
  ])('loads %s', (_name, change) => {
    expect(problem(look(change))).toBe('');
  });

  it.each<[Sheet, string]>([
    [{ motion: { between: 'cut' } }, 'say how many seconds a beat lasts, for the cuts to fall on'],
    [{ motion: { between: 'wipe' } }, 'motion → between'],
    [{ motion: { beat: 0.05 } }, 'motion → beat'],
    [{ motion: { chapterTurn: 'spin' } }, 'motion → chapterTurn'],
    [{ motion: { ending: 'bang' } }, 'motion → ending'],
    [{ world: { light: 'neon' } }, 'world → light'],
  ])('turns %j away in plain words', (change, says) => {
    expect(problem(look(change))).toMatch(/^This look can't be used: /);
    expect(problem(look(change))).toContain(says);
  });
});
