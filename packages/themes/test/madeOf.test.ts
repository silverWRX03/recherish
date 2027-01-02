import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { contrast, hueOf } from '../src/dress.ts';
import {
  dressed,
  FAVORITES,
  type Favorite,
  favoritesOf,
  layoutKeepsake,
  madeInstead,
  makingsOf,
  THEMES,
  themeFor,
} from '../src/index.ts';
import { canBe, MATERIALS_BESIDE_PAPER, type MadeOf } from '../src/madeOf.ts';
import { repainted } from '../src/repainted.ts';
import { lineBox } from './lineBox.ts';
import { spelledBox } from './spelledBox.ts';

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

/** What each of them is made of. */
const now = (project: Project) =>
  Object.fromEntries(makingsOf(project).map((m) => [m.favorite.id, m.now]));

describe('what a keepsake is made of', () => {
  it('can be chosen for every favorite, and never for a line that is a look’s own', () => {
    for (const { id } of FAVORITES)
      expect(now(box({ favoriteId: id })), id).toEqual({ [id]: 'paper' });
    for (const { id: themeId } of THEMES)
      expect(now(box({ themeId, madeOf: 'clay' })), themeId).toEqual({});
    expect(MATERIALS_BESIDE_PAPER).toEqual(['clay', 'watercolor', 'real']);
  });

  it('is paper until something else is chosen', () => {
    expect(now(box({ favoriteId: 'soccer' }))).toEqual({ soccer: 'paper' });
    expect(now(box({ favoriteId: 'soccer', madeOf: 'clay' }))).toEqual({ soccer: 'clay' });
    // Of a later version: the box opens, and is paper here.
    expect(now(box({ favoriteId: 'soccer', madeOf: 'chalk' }))).toEqual({ soccer: 'paper' });
    const later = { favoriteId: 'soccer', madeOf: 'clay', madeFor: { soccer: 'chalk' } };
    expect(now(box(later))).toEqual({ soccer: 'paper' });
  });

  it('can be chosen beside parts that are the look’s own, and is said for what they love only', () => {
    for (const { id: themeId } of THEMES) {
      const some = box({ themeId, madeFor: { soccer: 'clay' } }, [
        undefined,
        'soccer',
        undefined,
        'dance',
      ]);
      expect(now(some), themeId).toEqual({ soccer: 'clay', dance: 'paper' });
      expect(makingsOf(some).map((m) => m.favorite.id)).toEqual(['soccer', 'dance']);
      // The only one beside parts without any: it is said for the whole story, as where it draws all of it.
      const one = box({ themeId }, [undefined, 'soccer']);
      const theme = madeInstead(one, 'soccer', 'watercolor');
      expect(theme).toMatchObject({ madeOf: 'watercolor' });
      expect(now({ ...one, theme })).toEqual({ soccer: 'watercolor' });
    }
  });

  it("can't be chosen where nothing they love draws the name", () => {
    expect(now(box({}))).toEqual({});
    expect(now(box({ themeId: 'party' }))).toEqual({});
    // Nor where the photos spell it.
    for (const { id } of THEMES) expect(now(spelledBox(id, 90)), id).toEqual({});
    const danced = { themeId: 'party', favoriteId: 'dance', madeOf: 'clay' };
    expect(now(box(danced))).toEqual({ dance: 'clay' });
  });
});

describe('a style of its own for each thing they love', () => {
  const three = ['softball', 'dance', 'gymnastics', 'softball'];

  it('counts for the one it was chosen for, wherever that comes back, and the others are as the story', () => {
    const madeFor = { softball: 'clay', dance: 'watercolor' };
    expect(now(box({ favoriteId: 'softball', madeFor }, three))).toEqual({
      softball: 'clay',
      dance: 'watercolor',
      gymnastics: 'paper',
    });
    // A box from before has one for everything.
    expect(now(box({ favoriteId: 'softball', madeOf: 'clay' }, three))).toEqual({
      softball: 'clay',
      dance: 'clay',
      gymnastics: 'clay',
    });
  });

  it('asks once for each, in the order they come', () => {
    const all = makingsOf(box({ favoriteId: 'dance' }, [...three, undefined]));
    expect(all.map((m) => m.favorite.id)).toEqual(['softball', 'dance', 'gymnastics']);
  });

  it('keeps only what is not as the rest', () => {
    let story = box({ favoriteId: 'softball' }, three);
    const choose = (id: string, made: 'paper' | MadeOf) => {
      story = { ...story, theme: madeInstead(story, id, made) };
      return story.theme;
    };
    expect(choose('dance', 'real').madeFor).toEqual({ dance: 'real' });
    expect(choose('dance', 'watercolor').madeFor).toEqual({ dance: 'watercolor' });
    expect('madeFor' in choose('dance', 'paper')).toBe(false);
    // Where all of it is clay, paper has to be said.
    story = box({ favoriteId: 'softball', madeOf: 'clay' }, three);
    expect(choose('dance', 'paper').madeFor).toEqual({ dance: 'paper' });
    expect(now(story)).toEqual({ softball: 'clay', dance: 'paper', gymnastics: 'clay' });
  });

  it('is said for the whole story where there is only one', () => {
    const alone = box({ favoriteId: 'softball', madeFor: { softball: 'clay', dance: 'real' } });
    expect(now(alone)).toEqual({ softball: 'clay' });
    const theme = madeInstead(alone, 'softball', 'watercolor');
    // What was chosen for dance is still known when it comes back.
    expect(theme).toMatchObject({ madeOf: 'watercolor', madeFor: { dance: 'real' } });
    expect(now({ ...alone, theme })).toEqual({ softball: 'watercolor' });
    expect('madeOf' in madeInstead(alone, 'softball', 'paper')).toBe(false);
  });
});

describe('several styles in one story', () => {
  /** The plan of a life with these in it, one after the other. */
  const planOf = (loves: readonly string[], madeFor?: Record<string, string>) => {
    const p = lineBox(['Jackson'], 40);
    const story: Project = {
      ...p,
      theme: { ...p.theme, themeId: 'golden-hour', favoriteId: loves[0], madeFor },
      chapters: p.chapters.map((c, i) => ({ ...c, favoriteId: loves[i % loves.length] })),
    } as Project;
    const favoriteFor = favoritesOf(story);
    return layoutKeepsake(story, themeFor('golden-hour'), favoriteFor ? { favoriteFor } : {})
      .line as NonNullable<ReturnType<typeof layoutKeepsake>['line']>;
  };

  it('says of each what it is made of, and paints only the ground of those that are', () => {
    const { madeOf, favorites } = planOf(['softball', 'dance'], { softball: 'clay' });
    expect(madeOf).toEqual({ softball: 'clay' });
    const [clay, paper] = ['softball', 'dance'].map((id) => favorites.find((f) => f.id === id));
    const own = (id: string) => dressed(FAVORITES.find((f) => f.id === id) as Favorite, undefined);
    expect(clay?.ground).toEqual(repainted(own('softball'), 'clay').ground);
    expect(paper?.ground.colors).toEqual(own('dance').ground.colors);
  });

  it('lays the story out as it would be in paper', () => {
    const { curves, acts, titles, drawings } = planOf(['softball', 'dance'], { dance: 'real' });
    const paper = planOf(['softball', 'dance']);
    expect(paper.madeOf).toBeUndefined();
    expect({ curves, acts, titles, drawings }).toEqual({
      curves: paper.curves,
      acts: paper.acts,
      titles: paper.titles,
      drawings: paper.drawings,
    });
  });
});

describe('the real thing', () => {
  const [has, hasNot] = [FAVORITES.filter((f) => f.real), FAVORITES.filter((f) => !f.real)];

  it('is offered to each that was made in it, whatever else is in the story', () => {
    const all = ['paper', ...MATERIALS_BESIDE_PAPER];
    for (const f of has) expect(['paper', ...canBe(f)], f.id).toEqual(all);
    for (const f of hasNot) expect(canBe(f), f.id).toEqual(['clay', 'watercolor']);
    const [one, other] = has.map((f) => f.id);
    const both = box({ favoriteId: one, madeFor: { [one as string]: 'real' } }, [other, undefined]);
    expect(makingsOf(both).map((m) => m.choices)).toEqual([all, all]);
    expect(now(both)).toEqual({ [one as string]: 'real', [other as string]: 'paper' });
    expect(canBe({})).toEqual(['clay', 'watercolor']);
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
    expect(look('body-head')).toMatchObject({
      picture: 'field-hockey/all/body-head',
      hair: `field-hockey/all/body-head-hair-${fav.wears.hair?.worn}`,
    });
    expect(look('body-hips', { figure: 'male' })?.picture).toBe('field-hockey/all/body-hips-male');
    // What has no head has no hair, wherever it lies on that picture.
    const things = Object.keys(fav.pictures).filter((name) => !fav.pictures[name]?.head);
    expect(things.map((name) => look(name)?.hair).filter(Boolean)).toEqual([]);
    expect(things.filter((name) => look(name)).length).toBeGreaterThan(5);
    // Who has something else on his head than she has shows other hair: under a helmet, and round goggles.
    const two = has.find((f) => f.id === 'lacrosse') as Favorite;
    const hairOn = (figure: 'female' | 'male') =>
      Object.values(dressed(two, { figure, hair: { worn: 'long' } }).pictures).flatMap((p) =>
        p.head && typeof p.real === 'object' ? [p.real.hair] : [],
      );
    expect(hairOn('female').filter(Boolean)).toHaveLength(1);
    expect(hairOn('male').filter(Boolean)).toHaveLength(1);
    expect(hairOn('male')).not.toEqual(hairOn('female'));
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
    const { real } = dressed(hockey, { teams }).pictures[
      'body-chest'
    ] as Favorite['pictures'][string];
    expect(typeof real === 'object' && real.tint?.slice(1, 3)).toEqual(['#114422', '#eeeeee']);
  });

  it('has the skin, the hair and the figure that were chosen, and a skin of its own until then', () => {
    const dance = has.find((f) => f.id === 'dance') as Favorite;
    const look = (dress?: Parameters<typeof dressed>[1]) => {
      const { real } = dressed(dance, dress).pictures['body-head'] as Favorite['pictures'][string];
      return typeof real === 'object' ? real : undefined;
    };
    expect(look()).toMatchObject({
      picture: 'dance/all/body-head',
      hair: 'dance/all/body-head-hair-up',
    });
    expect(look()?.tint?.[0]).toBe(dance.real?.skin);
    const him = look({
      figure: 'male',
      skin: '#7a5038',
      hair: { color: '#e0b060', worn: 'medium' },
    });
    expect(him).toMatchObject({
      picture: 'dance/all/body-head-male',
      hair: expect.stringContaining('hair-medium'),
    });
    expect([him?.tint?.[0], him?.tint?.[3]]).toEqual(['#7a5038', '#e0b060']);
    expect(look({ figure: 'male' })?.hair).toContain('hair-short');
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
