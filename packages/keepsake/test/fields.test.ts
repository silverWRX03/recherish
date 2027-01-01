/** A field is as long as the name needs, and a coach finds its goals and its lines where they belong all the same. */
import { FAVORITES, favoritesOf, type LinePlan, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { edgesOf, foulLines, trackOf } from '../src/show/fences.ts';
import { middleOf } from '../src/show/stage.ts';
import { fieldOf, laneLines } from '../src/show/yards.ts';

const NAMES = ['Al', 'Mia', 'Emma', 'Jackson', 'Christopher', 'Mary Ann', 'Alexandria Bell'];

function told(name: string, favorite: string, parts: string[] = []): LinePlan {
  const box = lineBox([name], 24, { favorite, parts });
  const favoriteFor = favoritesOf(box);
  const laid = layoutKeepsake(box, themeFor(box.theme.themeId), favoriteFor ? { favoriteFor } : {});
  return laid.line as LinePlan;
}

const fields = (plan: LinePlan) =>
  plan.acts.map((act) => {
    const fav = plan.favorites[act.favorite] as LinePlan['favorites'][number];
    return { act, fav, marks: fav.ground.marks, ...fieldOf(plan, act, fav.ground.marks) };
  });

/** Where the mouth of a goal is from the end of the name's line, and how far its line lies inside the end of the field. */
const GOALS = {
  soccer: { mouth: -140, inside: 0 },
  hockey: { mouth: 150, inside: 575 },
  'field-hockey': { mouth: 230, inside: 0 },
  lacrosse: { mouth: -110, inside: 1530 },
  // The bar hangs over the end line; the post stands behind that.
  football: { mouth: -420, inside: 0 },
  // The ring hangs five feet and a quarter inside the end line.
  basketball: { mouth: 0, inside: 425 },
} as const;

describe.each(Object.entries(GOALS))('the goal of %s', (id, { mouth, inside }) => {
  it.each(NAMES)('stands on its line under %s', (name) => {
    const plan = told(name, id);
    const u = plan.scale ** 0.6;
    const end = fields(plan).at(-1) as ReturnType<typeof fields>[number];
    expect(Math.abs(plan.finish.x + mouth * u - (end.R - inside * u))).toBeLessThan(8);
  });

  it('does so at the end of a story with two and three favorites', () => {
    for (const parts of [
      ['tennis', id],
      ['golf', 'tennis', id],
    ]) {
      const plan = told('Jackson', id, parts);
      const u = plan.scale ** 0.6;
      const all = fields(plan);
      const end = all.at(-1) as (typeof all)[number];
      expect(end.fav.id).toBe(id);
      expect(Math.abs(plan.finish.x + mouth * u - (end.R - inside * u))).toBeLessThan(8);
    }
  });
});

describe('a football field', () => {
  it.each(NAMES)(
    'has ten yards of end zone at both ends of %s, and 100 yards between them',
    (name) => {
      const plan = told(name, 'football');
      const [field] = fields(plan) as [ReturnType<typeof fields>[number]];
      const lines = field.every(530);
      const ten = field.every(1060);
      expect(lines).toHaveLength(21);
      expect(ten).toHaveLength(11);
      const [first, last] = [lines[0]?.x ?? 0, lines.at(-1)?.x ?? 0];
      const yard = (last - first) / 100;
      expect((first - field.L) / yard).toBeCloseTo(10, 1);
      expect((field.R - last) / yard).toBeCloseTo(10, 1);
      expect(field.middle).toBeCloseTo((first + last) / 2, 0);
      // The short marks for the yards stop at the goal lines too.
      const beside = [first - yard, first + yard, last - yard, last + yard];
      expect(beside.map((x) => field.inZone(x))).toEqual([true, false, false, true]);
    },
  );
});

describe.each(['baseball', 'softball'])('the foul lines of %s', (id) => {
  it.each(NAMES)('run to the fence at right angles to each other, round %s', (name) => {
    const plan = told(name, id);
    const [{ act, marks }] = fields(plan) as [ReturnType<typeof fields>[number]];
    const fence = edgesOf(plan, act);
    const lines = foulLines(plan, act, marks as NonNullable<typeof marks>);
    expect(lines.map((l) => l.to[1]).sort((a, b) => a - b)).toEqual([fence.T, fence.D]);
    const ways = lines.map(({ from, to }) => Math.atan2(to[1] - from[1], to[0] - from[0]));
    expect(Math.abs((ways[0] ?? 0) - (ways[1] ?? 0))).toBeCloseTo(Math.PI / 2, 2);
    for (const { to } of lines) {
      expect(to[0]).toBeGreaterThan(fence.L);
      expect(to[0]).toBeLessThan(fence.R);
    }
  });

  it('have the bare strip before the fence between them, from pole to pole', () => {
    const plan = told('Jackson', id);
    const [{ act, marks }] = fields(plan) as [ReturnType<typeof fields>[number]];
    const own = marks as NonNullable<typeof marks>;
    const { d } = trackOf(plan, act, own) as { d: string };
    for (const { to } of foulLines(plan, act, own)) expect(d).toContain(`${to[0]},${to[1]}`);
    expect(d).not.toMatch(/NaN|undefined/);
  });

  it('are only drawn where the field begins', () => {
    const plan = told('Jackson', id, ['tennis', id]);
    const last = fields(plan).at(-1) as ReturnType<typeof fields>[number];
    expect(last.fav.id).toBe(id);
    expect(foulLines(plan, last.act, last.marks as NonNullable<typeof last.marks>)).toEqual([]);
  });
});

describe('a running track', () => {
  it.each(NAMES)('has eight lanes under %s, and whoever wins has one to themselves', (name) => {
    const plan = told(name, 'track');
    const [{ act, marks }] = fields(plan) as [ReturnType<typeof fields>[number]];
    const lanes = marks?.shapes.find((s) => s.at === 'lanes');
    expect(lanes?.many).toBe(8);
    const { minY, maxY } = plan.field;
    const y = middleOf(plan, act);
    const lines = laneLines(8, minY, maxY, y);
    expect(lines).toHaveLength(9);
    expect(lines[0]).toBeGreaterThanOrEqual(minY);
    expect(lines.at(-1)).toBeLessThanOrEqual(maxY + 0.01);
    const wide = (lines[1] ?? 0) - (lines[0] ?? 0);
    // Half a lane to the line on either side.
    const near = lines.map((l) => Math.abs(l - y)).sort((a, b) => a - b);
    expect(near.slice(0, 2).map((d) => d / wide)).toEqual([
      expect.closeTo(0.5, 3),
      expect.closeTo(0.5, 3),
    ]);
  });

  it('has a finish line right at the tape', () => {
    const track = FAVORITES.find((f) => f.id === 'track');
    const line = track?.ground.marks?.shapes.find((s) => s.at === 'finish');
    const tape = track?.pictures[track.finish.picture ?? '']?.box;
    const x = Number(line?.d?.match(/-?[\d.]+/)?.[0]);
    expect(x).toBeGreaterThan(tape?.[0] ?? 0);
    expect(x).toBeLessThan(0);
  });
});

describe('a cheer floor', () => {
  it.each(NAMES)('is made of nine strips under %s', (name) => {
    const [{ L, R, every, marks }] = fields(told(name, 'cheer')) as [
      ReturnType<typeof fields>[number],
    ];
    const seam = marks?.shapes.find((s) => s.at === 'lines');
    const strips = every(seam?.every ?? 0);
    expect(strips).toHaveLength(9);
    // All of them equally wide, from one edge to the other.
    const wide = (strips[1]?.x ?? 0) - (strips[0]?.x ?? 0);
    expect((R - L) / wide).toBeCloseTo(9, 1);
    expect((seam?.off ?? 0) / (seam?.every ?? 1)).toBe(0.5);
  });
});

describe('a volleyball court', () => {
  it('lies under the ball that ends the story: it came down in, not out', () => {
    const court = FAVORITES.find((f) => f.id === 'volleyball')?.ground.marks?.shapes.find(
      (s) => s.at === 'finish',
    );
    const box = court?.d?.split('Z')[0] ?? '';
    const at = [...box.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const [xs, ys] = [at.map(([x]) => x as number), at.map(([, y]) => y as number)];
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(118);
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.max(...ys)).toBeGreaterThan(0);
    // Twice as long as it is wide.
    const [wide, long] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    expect(long / wide).toBeCloseTo(2, 2);
  });
});

describe('where one favorite follows another', () => {
  const played = FAVORITES.filter((f) => f.ground.marks?.whole).map((f) => f.id);

  it.each(played)('the field of %s keeps to its own part of the ground', (id) => {
    for (const parts of [
      [id, 'chess'],
      ['chess', id],
      ['chess', id, 'art'],
    ]) {
      const plan = told('Jackson', id, parts);
      const mine = fields(plan).filter((f) => f.fav.id === id);
      expect(mine.length, parts.join(' and ')).toBeGreaterThan(0);
      for (const { L, R, middle, every } of mine) {
        for (const { x } of every(530)) {
          expect(x).toBeGreaterThanOrEqual(L);
          expect(x).toBeLessThanOrEqual(R);
        }
        if (middle !== null) expect(middle).toBeGreaterThan(L);
        if (middle !== null) expect(middle).toBeLessThan(R);
      }
    }
  });
});
