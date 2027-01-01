/** The strings on the instruments they are played on, and the two ends of a lane rope: each as on the real thing. */
import { FAVORITES, favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { inZones, zonesOf } from '../src/show/ends.ts';
import { type Layers, type LineSpec, Stage, sightOf } from '../src/show/stage.ts';
import { afterStrung, eachString, laneAt, strungOf } from '../src/show/strung.ts';

const sheet = (id: string) => {
  const fav = FAVORITES.find((f) => f.id === id);
  if (!fav) throw new Error(`there is no ${id}`);
  return fav;
};

/** A story with this favorite, and the first stretch of its line. */
function begun(favorite: string, name = 'Jackson', photos = 24): { stage: Stage; spec: LineSpec } {
  const box = lineBox([name], photos, { favorite });
  const favoriteFor = favoritesOf(box);
  const { keepsake, timeline } = play(
    layoutKeepsake(box, themeFor(box.theme.themeId), favoriteFor ? { favoriteFor } : {}),
  );
  const stage = new Stage({} as Layers, keepsake, timeline, sightOf(1920, 1080));
  const { course } = stage.track;
  const act = stage.stretches[0] as LineSpec['act'];
  const { strokes } = stage.fav(act).line;
  const to = course.points.length / 2 - 1;
  return { stage, spec: { act, index: 0, course, from: 0, to, strokes, color: '#000000' } };
}

/** What the strings of each are like: how much further apart they lie at the bridge than at the nut. */
const STRINGED = {
  violin: [4, 33.5 / 16.25],
  viola: [4, 36 / 17],
  cello: [4, 47 / 22.5],
  'double-bass': [4, 85 / 34],
  guitar: [6, 54 / 36.5],
  'electric-guitar': [6, 52.4 / 35.25],
  'bass-guitar': [4, 57 / 29],
} as const;

describe.each(Object.entries(STRINGED))('the strings of a %s', (id, [many, wider]) => {
  const { opening, line } = sheet(id);
  const { strung, strings } = opening;
  if (!strung || !strings) throw new Error(`nothing says how the strings of a ${id} lie`);
  const lying = { ...strung, held: strings };
  const [bridge, nut] = strings;
  const at = (s: number) => Array.from({ length: many }, (_, n) => laneAt(lying, n, many, s));
  const across = (s: number) => (at(s)[many - 1] as number) - (at(s)[0] as number);

  it('lie as far apart at the bridge and at the nut as real ones', () => {
    expect(eachString(line.strokes)).toHaveLength(many);
    expect(across(bridge) / across(nut) / wider).toBeGreaterThan(0.94);
    expect(across(bridge) / across(nut) / wider).toBeLessThan(1.06);
  });

  it('come closer all the way, equally far from one another, and never cross', () => {
    let was = across(bridge);
    for (let s = bridge + 10; s <= nut; s += 10) {
      expect(across(s)).toBeLessThan(was);
      was = across(s);
      const places = at(s);
      const gaps = places.slice(1).map((p, n) => p - (places[n] as number));
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
      expect(Math.min(...gaps)).toBeGreaterThan(0);
    }
  });

  it('end each at a peg of its own, past the nut and before the line sets off', () => {
    expect(strung.pegs).toHaveLength(many);
    expect(new Set(strung.pegs.map(([, along]) => along)).size).toBeGreaterThanOrEqual(many / 2);
    strung.pegs.forEach(([aside, along], n) => {
      expect(along).toBeGreaterThan(nut);
      expect(along).toBeLessThan(strung.from);
      expect(laneAt(lying, n, many, along)).toBeCloseTo(aside);
    });
    // Those on the left of the head hold the strings on the left.
    const sides = strung.pegs.map(([aside]) => Math.sign(aside));
    expect(sides).toEqual([...sides].sort());
  });

  it('are the line from where the instrument ends, in any story', () => {
    for (const [name, photos] of [
      ['Jackson', 24],
      ['Al', 5],
      ['Bartholomew', 300],
    ] as const) {
      const { stage, spec } = begun(id, name, photos);
      const there = strungOf(stage, spec);
      expect(there).not.toBeNull();
      if (!there) continue;
      const { spec: rest, trim } = afterStrung(stage, spec, there);
      const edge = there.from * (stage.plan.ready / opening.ready);
      const { course } = spec;
      const [o, h] = [course.at(0), course.heading(0)];
      // However far to the side a string lies, it begins at the end of the head, which is straight.
      for (const side of [-60, 0, 60]) {
        const way = Array.from({ length: 12 }, (_, i): [number, number] => {
          const [p, q] = [course.at((rest.from + i) * 12), course.heading((rest.from + i) * 12)];
          return [p.x - q.y * side, p.y + q.x * side];
        });
        const along = trim(way).map(([x, y]) => (x - o.x) * h.x + (y - o.y) * h.y);
        expect(along).toHaveLength(way.length);
        expect(along[0]).toBeCloseTo(edge);
        expect(along.at(-1)).toBeGreaterThan(edge + 50);
      }
      expect(rest.to).toBe(spec.to);
      // No other stretch of it lies on the instrument.
      expect(strungOf(stage, { ...spec, from: 400 })).toBeNull();
    }
  });
});

describe('a lane rope', () => {
  /** The starting block is half a metre wide. */
  const METRE = 392;
  const colors = (strokes: LineSpec['strokes']) => [
    ...new Set(strokes.filter((s) => s.dash && s.color.length === 7).map((s) => s.color)),
  ];

  it.each([
    ['Jackson', 24],
    ['Bartholomew', 300],
    ['Al', 5],
  ])('is red for the last five metres before either wall: %s, %d photos', (name, photos) => {
    const { stage, spec } = begun('swimming', name, photos);
    const metres = (points: number) => (points * spec.course.step) / stage.weight / METRE;
    const stops = metres((spec.course.length - stage.gap) / spec.course.step);
    const all = zonesOf(stage, spec);
    const own = colors(spec.strokes);
    const [first, mark, markBack, last, ...more] = all.filter(
      (z) => String(colors(z.strokes)) !== String(own),
    );
    if (!first || !mark || !markBack || !last) throw new Error('a stretch is missing');
    expect(more).toEqual([]);

    expect(first.a).toBe(0);
    expect(metres(first.b)).toBeCloseTo(5, 0);
    expect(stops - metres(last.a)).toBeCloseTo(5, 0);
    expect(last.b).toBe(spec.to);
    for (const end of [first, last]) expect(colors(end.strokes)).toHaveLength(1);
    expect(colors(first.strokes)).toEqual(colors(last.strokes));
    expect(colors(first.strokes)).not.toEqual(colors(mark.strokes));

    expect(metres((mark.a + mark.b) / 2)).toBeCloseTo(15, 0);
    expect(stops - metres((markBack.a + markBack.b) / 2)).toBeCloseTo(15, 0);
    // A few floats, and not one and not half a metre of them.
    for (const m of [mark, markBack]) {
      expect(metres(m.b - m.a)).toBeGreaterThan(0.15);
      expect(metres(m.b - m.a)).toBeLessThan(0.4);
    }
    expect(colors(mark.strokes)).toEqual(colors(markBack.strokes));
    // In between it has the colors of its lane.
    expect(own.length).toBeGreaterThan(1);
  });

  it.each([
    ['Jackson', 24],
    ['Bartholomew', 300],
    ['Al', 5],
  ])('has no float of two colors, and all are as long: %s, %d photos', (name, photos) => {
    const { stage, spec } = begun('swimming', name, photos);
    const pieces = inZones(stage, spec);
    expect(pieces[0]?.from).toBe(0);
    expect(pieces.at(-1)?.to).toBe(spec.to);
    const long = spec.strokes.find((s) => s.dash)?.dash?.[0] as number;
    pieces.forEach((piece, n) => {
      if (n) expect(piece.from).toBe(pieces[n - 1]?.to);
      const ends = ((piece.to - piece.from) * spec.course.step) / stage.weight;
      for (const { dash, start } of piece.strokes) {
        if (!dash) continue;
        expect((dash[0] as number) / long).toBeGreaterThan(0.93);
        expect((dash[0] as number) / long).toBeLessThan(1.07);
        const period = dash.reduce((a, b) => a + b, 0);
        // One begins right at a seam or after it, and none lies across.
        for (const seam of n < pieces.length - 1 ? [0, ends] : [0]) {
          let at = (((seam - start) % period) + period) % period;
          if (period - at < 0.01) at = 0;
          let begins = 0;
          dash.forEach((d, k) => {
            if (k % 2 === 0) expect(at > begins + 0.01 && at < begins + d - 0.01).toBe(false);
            begins += d;
          });
        }
      }
    });
  });

  it('has its red ends only at the ends of the whole line, not where another part of a life begins', () => {
    const { stage, spec } = begun('swimming');
    const { to } = spec;
    expect(
      zonesOf(stage, { ...spec, from: Math.round(to * 0.3), to: Math.round(to * 0.7) }),
    ).toEqual([]);
    const second = inZones(stage, { ...spec, from: Math.round(to / 2) });
    expect(colors(second[0]?.strokes ?? [])).toEqual(colors(spec.strokes));
    expect(colors(second.at(-1)?.strokes ?? [])).toHaveLength(1);
  });

  it('keeps its own colors where a name is too short for them', () => {
    const { stage, spec } = begun('swimming');
    const short = { ...spec.course, length: 6 * METRE * stage.weight };
    expect(zonesOf(stage, { ...spec, course: short })).toEqual([]);
  });
});
