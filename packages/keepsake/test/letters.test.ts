/** Titles are written letter by letter, and only where letters stand apart from each other. */
import { describe, expect, it } from 'vitest';
import { lettersOf } from '../src/show/letters.ts';

describe('the letters of a word', () => {
  it.each([
    ['Emma', ['E', 'm', 'm', 'a']],
    ["O'Brien,", ['O', "'", 'B', 'r', 'i', 'e', 'n', ',']],
    // An accent that was typed as a letter of its own stays on what it belongs to.
    ['Zoe\u0308', ['Z', 'o', 'e\u0308']],
    ['Ελένη', ['Ε', 'λ', 'έ', 'ν', 'η']],
    ['Оля', ['О', 'л', 'я']],
    ['小明', ['小', '明']],
    // A red heart is a black one and "in color"; a family is three people joined.
    ['❤️', ['❤️']],
    ['👨‍👩‍👧!', ['👨‍👩‍👧', '!']],
    ['👍🏽', ['👍🏽']],
  ])('%s is written one by one', (word, letters) => {
    expect(lettersOf(word)).toEqual(letters);
    expect(lettersOf(word).join('')).toBe(word);
  });

  // Side by side in boxes of their own these would not join, and would stand in the wrong order.
  it.each(['محمد', 'שרה', 'प्रिया', 'สมชาย', 'தமிழ்', '\u202bمحمد'])(
    '%s is written whole',
    (word) => {
      expect(lettersOf(word)).toEqual([word]);
    },
  );
});
