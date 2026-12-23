import { describe, expect, it } from 'vitest';
import { asHandwritten, type LinePlan, penName, shortName, writeWord } from '../src/index.ts';
import { HALF, lay, seenAt } from './lay.ts';
import { lineBox } from './lineBox.ts';

const box = (...names: string[]) => lineBox(names, 12, { favorite: 'soccer' });
const lettered = (line: LinePlan) => line.titles.find((t) => t.kind === 'name');

describe('the name at the end', () => {
  it('gets its small letters back when it was typed in capitals', () => {
    for (const [typed, written] of [
      ['CHRISTOPHER', 'Christopher'],
      ['MARY-JANE', 'Mary-Jane'],
      ["O'BRIEN", "O'Brien"],
      ['MOM AND DAD', 'Mom and Dad'],
      ['JOHN SMITH III', 'John Smith III'],
      ['CONNOR MCDONALD', 'Connor McDonald'],
      ['ZOË', 'Zoë'],
      // Initials are not a name shouted.
      ['DJ', 'DJ'],
      ['J.T.', 'J.T.'],
      // And a name with small letters in it was typed as it is meant.
      ['Emma', 'Emma'],
      ['LeBron', 'LeBron'],
      ['MJ Fox', 'MJ Fox'],
    ] as const) {
      expect(asHandwritten(typed), typed).toBe(written);
    }
  });

  it('is written without the little pictures typed into it', () => {
    for (const typed of ['Emma 🎉', '🎓 Emma', 'Emma ❤️', 'Emma 👩🏽‍🎓']) {
      expect(asHandwritten(typed), typed).toBe('Emma');
      expect(lettered(lay(box(typed)).line), typed).toBeUndefined();
    }
  });

  it('is one word of it when all of it would be too small, with the whole of it under that', () => {
    const long = 'Christopher James Wellington III';
    expect(penName(box(long))).toEqual({ text: 'Christopher', whole: false });
    expect(lettered(lay(box(long)).line)?.lines.join(' ')).toBe(long);
    // Nobody is left out, and no family is called "The".
    for (const names of [
      ['Alexandra', 'Christopher', 'Maximilian'],
      ['Alexandra Wells and Christopher Wells'],
      ['The Wellington-Montgomery Family'],
    ]) {
      expect(penName(box(...names)), names.join()).toBeNull();
    }
    expect(penName(box('Alexandra', 'Christopher'))?.whole).toBe(true);
  });

  it.each([
    ['小明'],
    ['Анастасия Александровна'],
    ['Κωνσταντίνος'],
    ['נועה'],
    ['Христофор Александрович Преображенский'],
    ['Christopher James Wellington III'],
    ['Maria del Carmen Fernández de Córdoba y Álvarez de Toledo'],
    ['The Wellington-Montgomery Family Reunion'],
  ])('is inside the last view when it is lettered: %s', (name) => {
    const laid = lay(box(name));
    const title = lettered(laid.line) as LinePlan['titles'][number];
    expect(title.lines.join(' ')).toBe(name);
    const seen = seenAt(laid, 'k-all');
    // About as wide as each kind of letter runs in the faces we have.
    const each = /\p{sc=Han}/u.test(name) ? 1.08 : /\p{sc=Latin}/u.test(name) ? 0.71 : 0.8;
    const wide = Math.max(...title.lines.map((l) => [...l].length)) * each * title.size;
    const high = title.lines.length * title.size;
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const p = seen(title.x + (side * wide) / 2, title.y + (end * high) / 2);
        expect(Math.abs(p.x), name).toBeLessThan(HALF.x);
        expect(Math.abs(p.y), name).toBeLessThan(HALF.y);
      }
    }
    // And large enough to be read across a room.
    expect(title.size * seen(title.x, title.y).scale, name).toBeGreaterThan(30);
  });

  it('is short on the strip under a photo, or not there at all, but never cut off', () => {
    expect(shortName(box('Emma'))).toBe('Emma');
    expect(shortName(box('Christopher'))).toBe('Christopher');
    expect(shortName(box('Emma Louise Hathaway'))).toBe('Emma');
    expect(shortName(box('Ben', 'Jo'))).toBe('Ben & Jo');
    expect(shortName(box('Alexandra', 'Christopher'))).toBe('');
    expect(shortName(box('The Johnson Family'))).toBe('');
    const { line } = lay(box('Emma Louise Hathaway'));
    // No name at all beside a photo that has no age.
    expect(new Set(line.feet.map(([, f]) => f.name || 'Emma'))).toEqual(new Set(['Emma']));
  });
});

describe('a capital P', () => {
  it('ends in its bowl, with nothing along the ground: with a foot it read as an L', () => {
    const word = writeWord('P', 100);
    if (!word) throw new Error('P can be written');
    // Where each of its strokes ends; the ground is y 0 and up is less.
    const ends = word.curves.map((c) => ({ x: c[4], y: c[5] }));
    expect(ends[ends.length - 1]?.y).toBeLessThan(-60);
    const right = Math.max(...ends.map((q) => q.x));
    const low = ends.filter((q) => q.y > -20 && q.x > right * 0.35);
    expect(low).toEqual([]);
  });
});

describe('the name of a part', () => {
  const named = (title: string, favorite: string) => {
    const b = lineBox(['Emma'], 24, { favorite });
    const { line } = lay({ ...b, chapters: b.chapters.map((c) => ({ ...c, title })) });
    return line.titles.filter((t) => t.kind === 'part');
  };

  it.each(['soccer', 'piano'])('is on one line when it is large enough there: %s', (id) => {
    for (const title of ['School days', 'These last years', 'The teenage years']) {
      for (const t of named(title, id)) expect(t.lines).toEqual([title]);
    }
  });

  it.each(['soccer', 'piano'])('is on more lines when it is long, and never tiny: %s', (id) => {
    const title = 'The summer we drove all the way to Alaska and back with Grandpa';
    const usual = named('School days', id)[0]?.size ?? 0;
    for (const t of named(title, id)) {
      expect(t.lines.length).toBeGreaterThan(1);
      expect(t.lines.length).toBeLessThanOrEqual(3);
      expect(t.lines.join(' ')).toBe(title);
      expect(t.size).toBeGreaterThan(usual * 0.35);
    }
  });
});
