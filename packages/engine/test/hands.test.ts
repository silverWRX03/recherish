/** Whose handwriting a note is in: one person one hand, in every note and every look. */
import type { Back } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { HANDS, handOf, handsOf, personOf } from '../src/hands.ts';

const note = (author?: string, writtenAt?: string, words = 'We were so proud.') => ({
  kind: 'photo' as const,
  back: {
    note: words,
    inStory: true,
    ...(author ? { author } : {}),
    ...(writtenAt ? { writtenAt } : {}),
  } as Back,
});

describe('hands', () => {
  it('the same person has the same hand, however they wrote their name', () => {
    const hands = handsOf([note('Mom'), note(' mom '), note('MOM'), note('Dad')]);
    expect(hands.size).toBe(2);
    expect(handOf({ author: 'Mom' }, hands)).toBe(handOf({ author: ' mOm' }, hands));
    expect(personOf('  Aunt   Rosa ')).toBe('aunt rosa');
  });

  it('the family has four different ones', () => {
    const four = ['Mom', 'Dad', 'Grandma', 'Grandpa'];
    // Each alone in a box, so that nobody had to step aside for anybody.
    expect(new Set(four.map((who) => handsOf([note(who)]).get(personOf(who)))).size).toBe(4);
  });

  it('seven people all write differently, and the eighth in another ink', () => {
    const people = [
      'Mom',
      'Dad',
      'Grandma',
      'Grandpa',
      'Aunt Rosa',
      'Uncle Ben',
      'Sam',
      'Nana Jo',
      'Lee',
    ];
    const hands = handsOf(people.map((who, i) => note(who, `2024-01-0${i + 1}T00:00:00.000Z`)));
    const all = people.map((who) => hands.get(personOf(who)) as number);
    expect(new Set(all).size).toBe(people.length);
    expect(all.slice(0, HANDS).every((h) => h >= 0 && h < HANDS)).toBe(true);
    expect(all.slice(HANDS).every((h) => h >= HANDS)).toBe(true);
  });

  it('somebody new never changes the hand of those before', () => {
    const people = ['Mom', 'Dad', 'Grandma', 'Grandpa', 'Aunt Rosa', 'Uncle Ben', 'Sam', 'Nana Jo'];
    const notes = people.map((who, i) => note(who, `2024-02-0${i + 1}T00:00:00.000Z`));
    for (let i = 1; i < notes.length; i++) {
      const [before, after] = [handsOf(notes.slice(0, i)), handsOf(notes.slice(0, i + 1))];
      for (const [who, hand] of before) expect(after.get(who)).toBe(hand);
    }
    // Nor does it matter in which order the box holds them.
    expect([...handsOf([...notes].reverse())].sort()).toEqual([...handsOf(notes)].sort());
  });

  it('a name without words has no hand, and words without a name the usual one', () => {
    const hands = handsOf([note('Mom', undefined, '  '), note()]);
    expect(hands.size).toBe(0);
    expect(handOf({ author: 'Mom' }, hands)).toBeUndefined();
    expect(handOf(undefined, hands)).toBeUndefined();
  });
});
