/** Instruments that play and tools that draw: valves, keys, strings, a pencil that presses and a brush that is dipped. */
import { FAVORITES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { dipAt, dipTimes } from '../src/show/dips.ts';
import { besideBlack, keyDown } from '../src/show/keys.ts';
import { pressing } from '../src/show/made/graphite.ts';
import { downAt } from '../src/show/plays.ts';
import { lastOver, plucked, stringsIn } from '../src/show/strings.ts';

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const sheet = (id: string) => {
  const fav = FAVORITES.find((f) => f.id === id);
  if (!fav) throw new Error(`there is no ${id}`);
  return fav;
};

describe('valves and keys go down with the notes', () => {
  const notes = [[1, 0, 1], [0, 1], [], [0.5]];

  it('is up before the first note, and down a moment after each one begins', () => {
    expect(downAt(notes, -0.1, 0, 0.2)).toBe(0);
    expect(downAt(notes, 0, 0, 0.2)).toBe(0);
    expect(downAt(notes, 0.2, 0, 0.2)).toBe(1);
    expect(downAt(notes, 0.9, 2, 0.2)).toBe(1);
    expect(downAt(notes, 1.5, 0, 0.2)).toBe(0);
    expect(downAt(notes, 1.5, 1, 0.2)).toBe(1);
    expect(downAt(notes, 3.9, 0, 0.2)).toBe(0.5);
  });

  it('plays them over and over, and never jumps', () => {
    expect(downAt(notes, 4.5, 0, 0.2)).toBe(downAt(notes, 8.5, 0, 0.2));
    let was = 0;
    for (const beat of range(0, 12, 0.01)) {
      const now = downAt(notes, beat, 0, 0.2);
      expect(Math.abs(now - was)).toBeLessThan(0.09);
      was = now;
    }
  });
});

describe('the strings of a line', () => {
  /** Only what is a string: the board under them is far wider, and one stroke is so thin that it is none. */
  const strokesOf = (id: string) => {
    const strokes = sheet(id).line.strokes.filter((s) => s.width >= 1);
    const many = strokes.filter((s) => s.width < 60);
    return { many, row: stringsIn(many.map((s) => s.offset)) };
  };

  it('knows six strings on a guitar, one beside the other', () => {
    const { many, row } = strokesOf('guitar');
    const places = [...new Set(many.map((s) => s.offset))].sort((a, b) => a - b);
    expect(places.map(row.of)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(row.gap).toBeCloseTo((places[1] as number) - (places[0] as number));
  });

  it.each(['violin', 'viola', 'cello', 'double-bass'])(
    'knows a string of a %s from its edge and its shine',
    (id) => {
      const { many, row } = strokesOf(id);
      // Each of the four has a shadow and a wire in the same place, and a glint close beside them.
      const wires = [...new Set(many.map((s) => s.offset))].filter(
        (o) => many.filter((s) => s.offset === o).length > 1,
      );
      wires.sort((a, b) => a - b);
      expect(wires.map(row.of)).toEqual([0, 1, 2, 3]);
      for (const { offset } of many) {
        const near = wires.map((w) => Math.abs(w - offset));
        expect(row.of(offset), `${offset}`).toBe(near.indexOf(Math.min(...near)));
      }
    },
  );

  it('swings where it is plucked, stays where it is held, and dies away', () => {
    for (const q of [0, 1]) expect(plucked(0.2, q, 0.3)).toBe(0);
    expect(plucked(0.2, 0.2, 0)).toBe(0);
    expect(plucked(0.2, 0.5, -1)).toBe(0);
    expect(plucked(0.2, 0.5, Number.POSITIVE_INFINITY)).toBe(0);
    const most = (from: number, to: number) =>
      Math.max(...range(from, to, 0.004).map((ago) => Math.abs(plucked(0.2, 0.4, ago))));
    expect(most(0, 0.4)).toBeGreaterThan(0.6);
    expect(most(0, 9)).toBeLessThan(1.6);
    expect(most(2, 2.4)).toBeLessThan(most(0, 0.4) / 3);
  });

  it('sounds when the pick goes over it, and not before the pick began', () => {
    const [far, turns] = [90, 5.2];
    for (const o of [-52.5, 10.5, 52.5])
      for (const t of range(1, 4, 0.13)) {
        const at = lastOver(o, far, turns, t, 0);
        expect(at).toBeLessThanOrEqual(t + 1e-9);
        expect(far * Math.sin(turns * at)).toBeCloseTo(o, 4);
      }
    expect(lastOver(10, far, turns, 0.6, 0.6)).toBe(Number.NEGATIVE_INFINITY);
    expect(lastOver(200, far, turns, 3, 0)).toBe(Number.NEGATIVE_INFINITY);
  });
});

describe('the keys of a piano', () => {
  const { line } = sheet('piano');
  const keys = line.keys;
  if (!keys) throw new Error('the piano has no keys');

  it('goes down as somebody lands on it, and comes up again once they have left', () => {
    expect(keyDown(-1)).toBe(0);
    expect(keyDown(0.02)).toBe(1);
    expect(keyDown(0.5)).toBe(0);
    expect(keyDown(0.5, 1)).toBe(1);
    expect(keyDown(2, 1)).toBe(0);
  });

  it('is cut out where a black key lies over it, as on a real one: seven white keys, five black', () => {
    const cuts = range(0, 13, 1).map((k) => besideBlack(keys, line, k * keys.wide));
    const each = cuts.map(({ left, right }) => `${left > 0 ? 'l' : ''}${right > 0 ? 'r' : ''}`);
    // C is cut on its right, D on both sides, E on its left; then F, G, A and B.
    expect(each).toEqual([...each.slice(0, 7), ...each.slice(0, 7)]);
    const octave = each.slice(0, 7).join(' ');
    expect(`${octave} ${octave}`).toContain('r lr l r lr lr l');
    for (const { left, right } of cuts) expect(left + right).toBeLessThan(keys.wide * 0.75);
  });
});

describe('a pencil', () => {
  it('presses on the way down the page, and hardly at all on the way up', () => {
    expect(pressing(1)).toBe(1);
    expect(pressing(-1)).toBeCloseTo(0.3);
    expect(pressing(0)).toBeGreaterThan(pressing(-0.4));
  });
});

describe('a brush that takes up its paint', () => {
  const dips = sheet('art').opening.dips;
  if (!dips) throw new Error('the brush is never dipped');
  const { water, colors } = dips;
  const times = dipTimes([], colors.length, 5);

  it('stands in the water, is dipped into every color, and is back before the line begins', () => {
    expect(dipAt(water, colors, times, 0)).toMatchObject({ x: water[0], y: water[1], has: 0 });
    expect(dipAt(water, colors, times, 0).wet).toBe(1);
    for (const [i, at] of times.dabs.entries()) {
      const one = dipAt(water, colors, times, at + 0.07);
      expect([one.x, one.y]).toEqual(colors[i]);
      expect(one).toMatchObject({ high: 0, wet: 0 });
      expect(one.has).toBeCloseTo(i + 1, 5);
    }
    expect(dipAt(water, colors, times, 4.6)).toMatchObject({ x: 0, y: 0, high: 0 });
    expect(times.back).toBeLessThan(5);
  });

  it('is dipped on the beat where there is one, and in time without one', () => {
    const beats = [1.2, 1.7, 2.2, 2.7, 3.2, 3.7];
    expect(dipTimes(beats, 6, 5).dabs).toEqual(beats);
    // A song too slow for that: then it is dipped evenly, and still in time.
    const slow = dipTimes([1.2, 2.2, 3.2, 4.2, 5.2, 6.2], 6, 5).dabs;
    expect(slow[5]).toBeLessThan(4.2);
  });

  it('goes from one to the next without a jump', () => {
    let was = dipAt(water, colors, times, 0);
    for (const t of range(0.01, 5, 0.01)) {
      const now = dipAt(water, colors, times, t);
      expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(75);
      was = now;
    }
  });
});
