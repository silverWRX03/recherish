import type { Cubic } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import {
  asHandwritten,
  type LinePlan,
  onTheLine,
  type PenLetter,
  penName,
  shortName,
  writeWord,
} from '../src/index.ts';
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

describe('other words in the middle', () => {
  const said = (word: string, ...names: string[]) => {
    const p = box(...names);
    return { ...p, reveal: { ...p.reveal, word } };
  };

  it('are what the line writes, while the photos still say whose they are', () => {
    const p = said('Class of 2026', 'Emma Louise Hathaway');
    expect(penName(p)).toEqual({ text: 'Class of 2026', whole: true });
    expect(shortName(p)).toBe('Emma');
    const { line } = lay(p);
    expect(new Set(line.feet.map(([, f]) => f.name || 'Emma'))).toEqual(new Set(['Emma']));
    expect(lettered(line)).toBeUndefined();
  });

  it('stand under the line when it cannot write them, and never only one of them', () => {
    for (const word of ['The best is still to come, Emma', 'Emma \u2192 college']) {
      expect(penName(said(word, 'Emma')), word).toBeNull();
      expect(lettered(lay(said(word, 'Emma')).line)?.lines.join(' ')).toBe(word);
    }
  });

  it('get their small letters back when they were typed in capitals', () => {
    for (const [typed, written] of [
      ['CLASS OF 2026', 'Class of 2026'],
      ['GO TIGERS!', 'Go Tigers!'],
      ['USA 2026', 'USA 2026'],
      ['Oh, the places', 'Oh, the places'],
    ] as const) {
      expect(penName(said(typed, 'Emma'))?.text, typed).toBe(written);
    }
  });

  it('are told apart on the lid by what becomes of them', () => {
    expect(onTheLine('Well done, Emma!')).toBe('yes');
    expect(onTheLine('Emma \u2764\ufe0f soccer')).toBe('bare');
    expect(onTheLine('The best is still to come, Emma')).toBe('long');
    expect(onTheLine('Emma = 18')).toBe('no');
    expect(onTheLine('\u2764\ufe0f')).toBe('no');
  });
});

describe('the last letter of a word', () => {
  /** Where the pen is highest between two letters, from the end of the one to the start of the other. */
  const between = (text: string) => {
    const word = writeWord(text, 100);
    if (!word) throw new Error(`${text} can be written`);
    return { word, ends: word.curves.map((c) => ({ x: c[4], y: -c[5] })) };
  };

  it('never ends in a stem of its own: with one, an r was an n and Go was Gor', () => {
    for (const text of ['Leo S', 'Olav S', 'Drew S', '24 S', 'Go! S', 'Two S', 'Mr. S']) {
      const { word, ends } = between(text);
      const from = text.indexOf(' ') - (/[.!]/.test(text) ? 1 : 0);
      const gap = word.letters[from] as PenLetter;
      const last = word.letters[from - 1] as PenLetter;
      // From the letter's own top down to the ground it takes some room, or it never was up there.
      const top = ends.slice(last.from, gap.from + 1).filter((q) => q.y > 60);
      const down = ends.slice(gap.from).find((q) => q.y < 20) as { x: number };
      const left = Math.max(...top.map((q) => q.x));
      expect(down.x - left, text).toBeGreaterThan(25);
    }
  });

  it('is an r with a point at its top', () => {
    for (const text of ['Taylor S', 'Mr. S', 'Forever!']) {
      const { word, ends } = between(text);
      const r = word.letters[text.search(/r[ .!]/)] as PenLetter;
      expect(Math.max(...ends.slice(r.from, r.to + 1).map((q) => q.y)), text).toBeGreaterThan(108);
    }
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

describe('letters beside each other', () => {
  /** Points along some of a word's curves, and along the marks that belong to them. */
  const along = (start: readonly [number, number], curves: readonly Cubic[]) => {
    const out: { x: number; y: number }[] = [];
    let [x, y] = start;
    for (const [ax, ay, bx, by, ex, ey] of curves) {
      for (let i = 0; i < 12; i++) {
        const [u, v] = [i / 12, 1 - i / 12];
        out.push({
          x: v ** 3 * x + 3 * v * v * u * ax + 3 * v * u * u * bx + u ** 3 * ex,
          y: v ** 3 * y + 3 * v * v * u * ay + 3 * v * u * u * by + u ** 3 * ey,
        });
      }
      [x, y] = [ex, ey];
    }
    return [...out, { x, y }];
  };
  const nearest = (a: { x: number; y: number }[], b: { x: number; y: number }[]) =>
    Math.min(...a.flatMap((p) => b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  const written = (text: string) => {
    const word = writeWord(text, 100);
    if (!word) throw new Error(`${text} can be written`);
    return word;
  };

  it('leaves the dot of an i free after every capital, as in William and Victor', () => {
    for (const capital of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const word = written(`${capital}i`);
      const dot = word.marks[word.marks.length - 1] as (typeof word.marks)[number];
      const free = nearest(along(dot.start, dot.curves), along(word.start, word.curves));
      expect(free, `${capital}i`).toBeGreaterThan(30);
    }
  });

  it('stands a tall letter clear of the arm before it, as in Ella and Flora', () => {
    for (const pair of ['El', 'Eb', 'Et', 'Ek', 'Fl', 'Th']) {
      const word = written(pair);
      const [first, second] = word.letters as [PenLetter, PenLetter];
      const arms = [
        ...along(word.start, word.curves.slice(first.from, first.to)),
        ...word.marks
          .filter((m) => m.after <= first.to + 1)
          .flatMap((m) => along(m.start, m.curves)),
      ].filter((p) => p.y < -150);
      const own = word.curves.slice(second.from, second.to + 1);
      const before = word.curves[second.from - 1] as Cubic;
      const tall = along([before[4], before[5]], own).filter((p) => p.y < -150);
      expect(nearest(arms, tall), pair).toBeGreaterThan(8);
    }
  });

  it('writes an ampersand in one stroke, with two bowls and an arm', () => {
    const word = written('&');
    expect(word.marks).toEqual([]);
    const line = along(word.start, word.curves);
    // It crosses itself between the bowls: that is what is seen of it from afar.
    const waist = line.filter((p) => p.y < -80 && p.y > -160).map((p) => p.x);
    const head = line.filter((p) => p.y < -160).map((p) => p.x);
    const wide = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    expect(wide(head)).toBeGreaterThan(55);
    expect(wide(line.filter((p) => p.y > -80 && p.x < 140).map((p) => p.x))).toBeGreaterThan(110);
    expect(waist.length).toBeGreaterThan(0);
  });

  it('puts a full stop on the line, not under it', () => {
    const word = written('Jr.');
    const dot = word.marks[word.marks.length - 1] as (typeof word.marks)[number];
    const ys = along(dot.start, dot.curves).map((p) => p.y);
    expect(Math.max(...ys)).toBeLessThan(6);
    expect(Math.min(...ys)).toBeLessThan(-12);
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
