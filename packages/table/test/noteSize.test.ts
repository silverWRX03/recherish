/** How large a note is written on a print's back. */
import { expect, it } from 'vitest';
import { noteSize } from '../src/Print.tsx';

const upright = { width: 200, height: 267 };
const wide = { width: 267, height: 200 };

it('a short note is written large, a long one smaller', () => {
  const short = noteSize('We were so proud.', upright);
  const long = noteSize(
    'You put your whole hand in the cake, then looked at us. '.repeat(6),
    upright,
  );
  expect(short).toBeGreaterThan(30);
  expect(long).toBeLessThan(short);
  expect(noteSize('', wide)).toBeLessThanOrEqual(36);
});

it('a long word is never broken in two', () => {
  const word = noteSize('Grandmother', upright);
  expect(word).toBeLessThan(noteSize('Grandma', upright));
  // Every letter as wide as the wide ones are, within the paper.
  expect('Grandmother'.length * word * 0.52).toBeLessThanOrEqual(upright.width);
});

it('a word longer than any line does not make the note tiny', () => {
  expect(noteSize('a'.repeat(60), wide)).toBeGreaterThanOrEqual(17);
});
