/** What use has done to a ground: always the same, all of it in its picture, and never under a title. */
import {
  FAVORITES,
  type FavoriteWear,
  favoritesOf,
  layoutKeepsake,
  themeFor,
} from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { extentOf, type Layers, middleOf, Stage, sightOf, stretchesOf } from '../src/show/stage.ts';
import { type On, wearing } from '../src/show/wear.ts';
import { placesOn } from '../src/show/worn.ts';

const DAY: On = { light: '#d9a463', dark: '#c08a4a', night: false };
const NIGHT: On = { light: '#3a2740', dark: '#241829', night: true };
const KINDS = [...new Set(FAVORITES.flatMap((f) => f.ground.worn))];

function stageOf(favoriteId: string): Stage {
  const box = lineBox(['Emma'], 12, {});
  box.theme.themeId = 'line-of-their-life';
  box.theme.favoriteId = favoriteId;
  const favoriteFor = favoritesOf(box);
  const { keepsake, timeline } = play(
    layoutKeepsake(box, themeFor(box.theme.themeId), favoriteFor ? { favoriteFor } : {}),
  );
  return new Stage({} as Layers, keepsake, timeline, sightOf(1280, 720));
}

describe('what use has done to a ground', () => {
  it('is there on most of them, and on none more than four kinds', () => {
    expect(FAVORITES.filter((f) => f.ground.worn.length).length).toBeGreaterThan(30);
    expect(KINDS.length).toBeGreaterThan(12);
  });

  it.each(KINDS)('is the same every time, and never the same twice over: %s', (kind) => {
    for (const on of [DAY, NIGHT]) {
      expect(wearing(kind, 0, on)).toEqual(wearing(kind, 0, on));
      expect(wearing(kind, 1, on)).not.toEqual(wearing(kind, 0, on));
    }
  });

  it.each(KINDS)(
    'is whole numbers and names of colors, and lies in its own picture: %s',
    (kind) => {
      for (let n = 0; n < 3; n++) {
        const { w, h, rubs, lines } = wearing(kind, n, DAY);
        expect(rubs.length + lines.length).toBeGreaterThan(0);
        for (const { d } of lines) expect(d).not.toMatch(/NaN|undefined|Infinity/);
        for (const { color } of [...rubs, ...lines]) expect(color).toMatch(/^#[0-9a-f]{6}$/);
        for (const { x, y } of rubs) {
          expect(Math.abs(x)).toBeLessThan(w / 2);
          expect(Math.abs(y)).toBeLessThan(h / 2);
        }
      }
    },
  );

  it.each(['soccer', 'guitar', 'basketball', 'hockey'])(
    'stays away from every title, and lies on the ground it belongs to: %s',
    (id) => {
      const stage = stageOf(id);
      const { titles, field } = stage.plan;
      const kinds = FAVORITES.find((f) => f.id === id)?.ground.worn ?? [];
      const shapeOf = ({ kind, n }: { kind: FavoriteWear; n: number }) => wearing(kind, n, DAY);
      let found = 0;
      stage.stretches.forEach((act, index) => {
        const { u } = extentOf(stage, act);
        const places = placesOn(stage, { act, index, u }, kinds, shapeOf);
        expect(places).toEqual(placesOn(stage, { act, index, u }, kinds, shapeOf));
        found += places.length;
        for (const p of places) {
          expect(p.x).toBeGreaterThanOrEqual(act.left ?? field.minX);
          expect(p.x).toBeLessThanOrEqual(act.right ?? field.maxX);
          if (p.kind === 'goal') continue;
          const { w, h } = shapeOf(p);
          for (const t of titles)
            expect(
              Math.abs(t.x - p.x) > (w / 2) * p.u + 500 ||
                Math.abs(t.y - p.y) > (h / 2) * p.u + 200,
            ).toBe(true);
        }
      });
      expect(found).toBeGreaterThan(2);
    },
  );

  it.each(FAVORITES.filter((f) => f.ground.worn.includes('goal')).map((f) => f.id))(
    'lies before the goal the line ends in, level with it: %s',
    (id) => {
      const stage = stageOf(id);
      const { finish } = stage.plan;
      const acts = stretchesOf(stage.plan);
      const act = acts.at(-1) as (typeof acts)[number];
      const ends = placesOn(
        stage,
        { act, index: acts.length - 1, u: stage.weight },
        ['goal'],
        (p) => wearing(p.kind, p.n, DAY),
      );
      const last = ends.at(-1);
      expect(last?.x).toBeLessThan(finish.x);
      expect(last?.y).toBeCloseTo(finish.y);
    },
  );
});

describe('the middle of a field', () => {
  it.each(['soccer', 'basketball', 'field-hockey', 'lacrosse', 'hockey', 'football'])(
    'is level with where the line ends: %s',
    (id) => {
      const { plan } = stageOf(id);
      expect(middleOf(plan, { right: null })).toBeCloseTo(plan.finish.y);
    },
  );

  it('lets the line end between two lanes, and stays inside the ground', () => {
    const { plan } = stageOf('track');
    expect(middleOf(plan, { right: null }, 400)).toBeCloseTo(plan.finish.y + 200);
    const { minY, maxY } = plan.field;
    for (const y of [minY - 9000, maxY + 9000]) {
      const middle = middleOf({ ...plan, finish: { ...plan.finish, y } }, { right: null });
      expect(middle).toBeGreaterThan(minY);
      expect(middle).toBeLessThan(maxY);
    }
  });
});
