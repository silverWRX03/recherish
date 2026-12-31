/** What each handwriting looks like, and that nothing is lost in it. */
import { HANDS } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { noteSize } from '../src/Print.tsx';
import { writingFor } from '../src/writing.ts';

const people = Array.from({ length: HANDS * 2 }, (_, i) => `person ${i}`);
const hands = new Map(people.map((who, i) => [who, i]));
const look = (author: string | undefined, note = 'Hello') => {
  const { style } = writingFor({ note, ...(author ? { author } : {}) }, hands);
  return `${style.fontFamily}|${style.color}`;
};
const letters = (author: string, note: string) =>
  String(writingFor({ author, note }, hands).style.fontFamily).split(',')[0];

describe('handwriting', () => {
  it('fourteen people can be told apart, and the usual hand from all of them', () => {
    expect(new Set([look(undefined), ...people.map((who) => look(who))]).size).toBe(
      people.length + 1,
    );
  });

  it('is the same object for the same hand, so nothing is drawn again for it', () => {
    const [who] = people;
    expect(writingFor({ author: who, note: 'one' }, hands)).toBe(
      writingFor({ author: who, note: 'two' }, hands),
    );
  });

  it('a hand that lacks a letter writes none of the note, and keeps its ink', () => {
    // French and Spanish are written by all; Polish not by the joined letters.
    expect(letters('person 0', 'Où est-il né ? ¡Mañana!')).toBe('"Cedarville Cursive"');
    expect(letters('person 0', 'Zażółć gęślą jaźń')).toBe('"Kalam"');
    expect(look('person 0', 'Zażółć').split('|')[1]).toBe(look('person 0').split('|')[1]);
    expect(letters('person 2', 'Zażółć gęślą jaźń')).toBe('"Patrick Hand"');
  });

  it('every hand fits its words on the paper', () => {
    const paper = { width: 267, height: 200 };
    const words = 'You put your whole hand in the cake, then looked at us. '.repeat(3).trim();
    for (const author of people) {
      const writing = writingFor({ author, note: words }, hands);
      const size = noteSize(words, paper, { writing });
      expect(size, author).toBeGreaterThan(9);
      const lines = Math.ceil((words.length * size * writing.wide) / paper.width);
      expect(lines * size * 1.4, author).toBeLessThan(paper.height);
    }
  });
});
