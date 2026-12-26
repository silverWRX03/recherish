import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { contrast, hueOf } from '../src/dress.ts';
import { dressed, FAVORITES, type Favorite, madeOfIn, madeOfThese } from '../src/index.ts';
import { canBeMade, MATERIALS_BESIDE_PAPER, type MadeOf, madeFrom } from '../src/madeOf.ts';
import { repainted } from '../src/repainted.ts';

/** Only what is asked here: who draws what, and what of. */
const box = (theme: object, parts: (string | undefined)[] = [undefined]): Project =>
  ({
    theme: { themeId: 'family-table', themeVersion: '1', ...theme },
    reveal: { kind: 'none', at: 'ending' },
    chapters: parts.map((favoriteId, i) => ({
      id: `c${i}`,
      ...(favoriteId ? { favoriteId } : {}),
    })),
  }) as unknown as Project;

describe('what a keepsake is made of', () => {
  it('can be chosen for every favorite, and never for a line that is a look’s own', () => {
    expect(FAVORITES.filter((f) => !canBeMade([f.id]))).toEqual([]);
    expect(canBeMade([])).toBe(false);
    for (const look of ['party', 'golden-hour', 'postcards', 'celebration'])
      expect(canBeMade(['soccer', `${look}-line`]), look).toBe(false);
    expect(MATERIALS_BESIDE_PAPER).toEqual(['clay', 'watercolor', 'real']);
  });

  it('is paper until something else is chosen', () => {
    expect(madeOfIn(box({ favoriteId: 'soccer' }))).toBe('paper');
    expect(madeOfIn(box({ favoriteId: 'soccer', madeOf: 'clay' }))).toBe('clay');
    // Of a later version: the box opens, and is paper here.
    expect(madeOfIn(box({ favoriteId: 'soccer', madeOf: 'chalk' }))).toBe('paper');
    expect(madeFrom([{ id: 'soccer' }], undefined)).toBeUndefined();
  });

  it("can't be chosen where nothing they love draws the name, or a look's own line does in one part", () => {
    expect(madeOfIn(box({}))).toBeUndefined();
    expect(madeOfIn(box({ favoriteId: 'soccer' }, ['guitar', undefined]))).toBe('paper');
    expect(madeOfIn(box({ themeId: 'party' }))).toBeUndefined();
    expect(madeOfIn(box({ themeId: 'party' }, ['soccer', undefined]))).toBeUndefined();
    expect(madeOfIn(box({ themeId: 'party', favoriteId: 'dance', madeOf: 'clay' }))).toBe('clay');
  });
});

describe('the real thing', () => {
  const [has, hasNot] = [FAVORITES.filter((f) => f.real), FAVORITES.filter((f) => !f.real)];

  it('is offered only where everything they love in the story was made in it', () => {
    const [one, other] = has.map((f) => f.id);
    const not = hasNot[0]?.id;
    const all = ['paper', ...MATERIALS_BESIDE_PAPER];
    expect(madeOfThese(box({ favoriteId: one }))).toEqual(all);
    expect(madeOfThese(box({ favoriteId: one }, [other, undefined, one]))).toEqual(all);
    if (not) {
      const but = all.filter((m) => m !== 'real');
      expect(madeOfThese(box({ favoriteId: not }))).toEqual(but);
      expect(madeOfThese(box({ favoriteId: one }, [not, undefined]))).toEqual(but);
      // Chosen before one more favorite came in: it is paper then, and never half of it.
      expect(madeOfIn(box({ favoriteId: one, madeOf: 'real' }, [not, undefined]))).toBe('paper');
    }
    expect(madeOfIn(box({ favoriteId: one, madeOf: 'real' }))).toBe('real');
    expect(madeOfThese(box({}))).toEqual([]);
  });

  it('is told of every picture what to show, or that nothing of it is needed', () => {
    for (const fav of has)
      for (const [name, p] of Object.entries(dressed(fav, undefined).pictures))
        expect(p.real, `${fav.id} ${name}`).toBeDefined();
  });

  it('finds a drawing by its name where all of them share one picture, and who draws in every view', () => {
    const fav = has.find((f) => f.id === 'field-hockey') as Favorite;
    const look = (name: string, dress?: Parameters<typeof dressed>[1]) => {
      const { real } = dressed(fav, dress).pictures[name] as Favorite['pictures'][string];
      return typeof real === 'object' ? real : undefined;
    };
    expect(look('run3')).toMatchObject({
      picture: 'field-hockey/all/run3',
      hair: `field-hockey/all/run3-hair-${fav.wears.hair?.worn}`,
    });
    expect(look('run3', { figure: 'male' })?.picture).toBe('field-hockey/all/run3-male');
    expect(look('goal')).toMatchObject({ picture: 'field-hockey/all/goal' });
    expect(look('goal')?.hair).toBeUndefined();
    // One who points along the line lies in its light whichever way that goes.
    const bell = has.find((f) => f.id === 'saxophone') as Favorite;
    expect(dressed(bell, undefined).pictures.bell?.real).toMatchObject({ turns: 'points' });
  });

  it('has the team’s own colors, and a line in them that is of the same as before', () => {
    const fav = has.find((f) => f.id === 'drum-kit') as Favorite;
    const { line } = fav.real as NonNullable<Favorite['real']>;
    expect('of' in line && line.of['*']).toBeTruthy();
    const hockey = has.find((f) => f.id === 'field-hockey') as Favorite;
    const teams = { [hockey.id]: ['#114422', '#eeeeee'] as [string, string] };
    const { real } = dressed(hockey, { teams }).pictures.run3 as Favorite['pictures'][string];
    expect(typeof real === 'object' && real.tint?.slice(1, 3)).toEqual(['#114422', '#eeeeee']);
  });

  it('has the skin, the hair and the figure that were chosen, and a skin of its own until then', () => {
    const dance = has.find((f) => f.id === 'dance') as Favorite;
    const look = (dress?: Parameters<typeof dressed>[1]) => {
      const { real } = dressed(dance, dress).pictures.dancer as Favorite['pictures'][string];
      return typeof real === 'object' ? real : undefined;
    };
    expect(look()).toMatchObject({ picture: 'dance/her', hair: 'dance/hair-up' });
    expect(look()?.tint?.[0]).toBe(dance.real?.skin);
    const him = look({
      figure: 'male',
      skin: '#7a5038',
      hair: { color: '#e0b060', worn: 'medium' },
    });
    expect(him).toMatchObject({ picture: 'dance/him', hair: 'dance/hair-medium' });
    expect([him?.tint?.[0], him?.tint?.[3]]).toEqual(['#7a5038', '#e0b060']);
    expect(look({ figure: 'male' })?.hair).toBe('dance/hair-short');
  });
});

/** What this one can be made of beside paper. */
const madeFor = (fav: Favorite): MadeOf[] =>
  MATERIALS_BESIDE_PAPER.filter((m) => m !== 'real' || fav.real);

describe('what clay, watercolor and the real thing change', () => {
  const these = FAVORITES;
  const parts = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

  it('is only the ground: who draws, the line, the words and the photos stay as they are', () => {
    for (const fav of these)
      for (const made of ['clay', 'watercolor'] as const) {
        const { ground, titles, ...rest } = repainted(fav, made);
        const { ground: was, titles: words, ...before } = fav;
        expect(rest).toEqual(before);
        // The small words may get a shade deeper, where they would be harder to read.
        expect({ ...titles, accent: '' }).toEqual({ ...words, accent: '' });
        if (made === 'clay' || contrast(fav.ground.colors[0], '#ffffff') >= 1.95)
          expect(titles.accent, fav.id).toBe(words.accent);
        expect(ground.marks).toEqual(was.marks);
      }
  });

  it('is, for the three they have seen and liked, what they saw', () => {
    const of = (id: string, made: MadeOf) =>
      repainted(these.find((f) => f.id === id) as (typeof these)[number], made).ground.colors;
    expect(of('soccer', 'clay')).toEqual(['#4f9a3f', '#428a37']);
    expect(of('soccer', 'watercolor')).toEqual(['#5a9e3b', '#2c813b']);
    expect(of('dance', 'clay')).toEqual(['#f1c9b4', '#e2af99']);
    expect(of('dance', 'watercolor')).toEqual(['#f4d2ae', '#df af8d'.replace(' ', '')]);
    expect(of('guitar', 'clay')).toEqual(['#624070', '#4a2e60']);
    expect(of('guitar', 'watercolor')).toEqual(['#453778', '#292259']);
  });

  it('keeps every place in its own color: a track is red, a turf blue, the ice cold', () => {
    const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    for (const fav of these)
      for (const made of madeFor(fav)) {
        // A real floor is of wood, whatever color it was in paper.
        if (made === 'real' && fav.ground.surface === 'boards') continue;
        fav.ground.colors.forEach((c, i) => {
          const [was, now] = [hueOf(c), hueOf(repainted(fav, made).ground.colors[i] as string)];
          // A gray has no hue to keep.
          if (was.strength > 0.05)
            expect(turn(was.hue, now.hue), `${fav.id} ${made}`).toBeLessThan(40);
        });
      }
  });

  it('leaves a soccer field a soccer field: green, mown in stripes, with its white lines', () => {
    const soccer = these.find((f) => f.id === 'soccer') as (typeof these)[number];
    for (const made of MATERIALS_BESIDE_PAPER) {
      const { ground } = repainted(soccer, made);
      expect(ground.surface).toBe('grass');
      expect(ground.bands).toBe(soccer.ground.bands);
      for (const color of ground.colors) {
        const [r, g, b] = parts(color) as [number, number, number];
        expect(g).toBeGreaterThan(r * 1.15);
        expect(g).toBeGreaterThan(b * 1.15);
      }
    }
  });

  it('leaves the small words on a painted floor as easy to read as they were', () => {
    const dance = these.find((f) => f.id === 'dance') as (typeof these)[number];
    const { ground, titles } = repainted(dance, 'watercolor');
    const was = Math.min(...dance.ground.colors.map((c) => contrast(dance.titles.accent, c)));
    const now = Math.min(...ground.colors.map((c) => contrast(titles.accent, c)));
    expect(now).toBeGreaterThanOrEqual(Math.min(3, was));
  });

  it('leaves every name to be seen from across the room', () => {
    const open = (v: number) => (v / 255) ** 2.2;
    /** The line from so far away that its strings and stitches run into one color. */
    const blended = ({ line }: (typeof these)[number], on: string) => {
      const strokes = (line.afar ?? line.strokes).filter((s) => !s.dash);
      const solid = strokes.filter((s) => s.color.length === 7);
      const wide = Math.max(...solid.map((s) => Math.abs(s.offset) + s.width / 2));
      const all = [0, 0, 0];
      const steps = Array.from({ length: 101 }, (_, n) => ((n - 50) / 50) * wide);
      for (const x of steps) {
        let c = parts(on).map(open);
        for (const s of strokes) {
          if (Math.abs(x - s.offset) >= s.width / 2) continue;
          const much = s.color.length > 7 ? Number.parseInt(s.color.slice(7, 9), 16) / 255 : 1;
          const own = parts(s.color).map(open);
          c = c.map((v, k) => v + ((own[k] as number) - v) * much);
        }
        for (const [k, v] of c.entries()) all[k] = (all[k] as number) + v / steps.length;
      }
      return `#${all
        .map((v) =>
          Math.round(v ** (1 / 2.2) * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
    };
    /** How far apart two colors are but for how light they are: red and slate, pink and peach. */
    const colorsApart = (one: string, other: string) => {
      const [a, b] = [hueOf(one), hueOf(other)];
      const turn = ((a.hue - b.hue) * Math.PI) / 180;
      const both = 2 * a.strength * b.strength * Math.cos(turn);
      return Math.sqrt(a.strength ** 2 + b.strength ** 2 - both);
    };
    const seen = (fav: (typeof these)[number], colors: readonly string[]) =>
      Math.min(
        ...colors.map((on) => {
          const line = blended(fav, on);
          return contrast(line, on) + colorsApart(line, on) * 9;
        }),
      );
    /** Seen clearly, or nearly as clearly as on its own ground. */
    const least = (fav: (typeof these)[number]) =>
      Math.min(2.5, seen(fav, fav.ground.colors) * 0.8);
    // A viola on the lighter clay it had at first: that was too little.
    const viola = these.find((f) => f.id === 'viola') as (typeof these)[number];
    expect(seen(viola, ['#778661', '#5d6a4c'])).toBeLessThan(least(viola));
    /** As it is seen from there: polished in its one color, satin as it is on the whole, and paint white on grass. */
    const SATIN = '#e3749d';
    const inReal = (fav: Favorite): Favorite => {
      const line = fav.real?.line;
      // The sheet's own line as something solid is as it was, or in its color from across the room.
      if (line && 'of' in line && !line.afar) return fav;
      const color = line && 'on' in line ? '#eef0ea' : (line?.afar ?? SATIN);
      return {
        ...fav,
        line: { ...fav.line, afar: [{ color, width: 120, offset: 0 }] },
      } as Favorite;
    };
    for (const fav of these)
      for (const made of madeFor(fav)) {
        const now = repainted(fav, made).ground.colors;
        const line = made === 'real' ? inReal(fav) : fav;
        expect(seen(line, now), `${fav.id} ${made}`).toBeGreaterThan(least(fav));
      }
  });

  it('keeps every word as easy to read on it as large words have to be', () => {
    for (const fav of these)
      for (const made of madeFor(fav)) {
        const { titles, ground } = repainted(fav, made);
        const was = Math.min(...fav.ground.colors.map((c) => contrast(fav.titles.color, c)));
        for (const color of ground.colors)
          expect(contrast(titles.color, color), `${fav.id} ${made} ${color}`).toBeGreaterThan(
            Math.min(3, was),
          );
      }
  });
});
