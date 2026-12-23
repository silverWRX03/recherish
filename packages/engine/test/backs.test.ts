import { describe, expect, it } from 'vitest';
import { flipAt, holdToRead, lettersIn, readingSec, tell } from '../src/index.ts';

const LETTER = `Dear Emma,\n\n${'We drove all night to get there, and you slept the whole way. '.repeat(30)}`;

/** For how long the back is all the way round, in seconds. */
function inSight(dur: number): number {
  let n = 0;
  for (let s = 0; s <= dur; s += 0.01) if (flipAt(s, dur) > 0.999) n++;
  return n * 0.01;
}

describe('words on a back', () => {
  it('stay in sight for as long as they take to read, however many there are', () => {
    for (const note of [
      'Our first morning home.',
      'We drove all night to get there, and you slept the whole way with your hand in mine.',
      LETTER.slice(0, 400),
      LETTER,
      '那天晚上我们开了一整夜的车才到，你一路都睡着，小手一直握着我的手。',
    ])
      expect(inSight(holdToRead(note)), note.slice(0, 30)).toBeGreaterThan(readingSec(note) - 0.1);
  });

  it('ask for nothing when there are none', () => {
    for (const note of ['', '  \n ']) expect(holdToRead(note)).toBe(0);
  });

  it('count a letter that stands for a syllable for more', () => {
    expect(lettersIn('夏天')).toBe(5);
    expect(lettersIn('été ')).toBe(3);
  });
});

describe('the turn-over', () => {
  it('begins and ends on the front, and shows the back in between', () => {
    for (const dur of [3, 8, 14, 40, 290]) {
      expect(flipAt(0, dur)).toBe(0);
      expect(flipAt(dur / 2, dur)).toBe(1);
      expect(flipAt(dur, dur)).toBe(0);
    }
  });

  it('takes no longer in a long hold than a hand does', () => {
    const until = (dur: number) => {
      let s = 0;
      while (flipAt(s, dur) < 0.999) s += 0.01;
      return s;
    };
    expect(until(290)).toBeCloseTo(until(14), 1);
    expect(until(290)).toBeLessThan(4.3);
  });

  it('is nothing in a hold of no length', () => {
    expect(flipAt(0, 0)).toBe(0);
  });
});

describe('what is told on a print', () => {
  const NOTE = 'We drove all night to get there.';

  it('is what it was, for a movie alone or words alone', () => {
    expect(tell(0, 0, '')).toEqual({ lasts: 0 });
    expect(tell(8, 0, '')).toEqual({ lasts: 8 });
    expect(tell(8, 0, '  ')).toEqual({ lasts: 8 });
    expect(tell(0, 0, NOTE)).toEqual({ lasts: holdToRead(NOTE), turns: 0 });
  });

  it('leaves a voice time to begin and to end, face up', () => {
    const photo = tell(0, 30, '');
    expect(photo.lasts).toBeCloseTo(31.8);
    expect(photo).toEqual({ lasts: photo.lasts, message: 0.9 });
    expect(tell(8, 30, '')).toEqual({ lasts: 39.8, movie: 0, message: 8.9 });
  });

  it('turns to the words when all has been heard, and leaves them as long as they take to read', () => {
    for (const note of [NOTE, LETTER]) {
      for (const [movie, voice] of [
        [0, 5],
        [0, 300],
        [8, 0],
        [8, 40],
      ] as const) {
        const { lasts, turns = 0 } = tell(movie, voice, note);
        const flip = (s: number) => flipAt(s - turns, lasts - turns);
        const heard = movie + (voice ? 0.9 + voice : 0);
        expect(flip(heard)).toBe(0);
        expect(flip(heard + 0.89)).toBe(0);
        // Nobody waits for it either.
        expect(flip(heard + 1.5)).toBeGreaterThan(0);
        expect(flip(lasts)).toBe(0);
        let seen = 0;
        for (let s = heard; s <= lasts; s += 0.01) if (flip(s) > 0.999) seen += 0.01;
        expect(seen).toBeGreaterThan(readingSec(note) - 0.1);
      }
    }
  });
});
