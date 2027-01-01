import { describe, expect, it } from 'vitest';
import {
  flipAt,
  holdToRead,
  isTooLong,
  lettersIn,
  readingSec,
  sheetAt,
  sheetsOf,
  tell,
} from '../src/index.ts';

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

describe('a very long letter', () => {
  /** As long as a back takes, in a few paragraphs. */
  const LONGEST = `Dear Emma,\n\n${'We drove all night to get there, and you slept the whole way. '
    .repeat(14)
    .trim()}\n\n`
    .repeat(5)
    .slice(0, 3985)
    .concat('\n\nLove,\nMom');
  const ENDLESS = '那天晚上我们开了一整夜的车才到，你一路都睡着。'.repeat(180).slice(0, 4000);
  const LIST = Array.from({ length: 70 }, (_, i) => `${i + 1}. your laugh`).join('\n');
  const plain = (words: string) => words.replace(/\s+/g, ' ').trim();

  it('is never held for much longer than three minutes', () => {
    for (const note of [LONGEST, ENDLESS, 'a'.repeat(4000)])
      expect(holdToRead(note)).toBeLessThan(200);
  });

  it('takes longer the longer it is', () => {
    let before = 0;
    for (let n = 20; n <= 4000; n += 20) {
      const now = readingSec('We drove all night. '.repeat(200).slice(0, n));
      expect(now).toBeGreaterThan(before);
      before = now;
    }
  });

  it('is on several sheets, with no word lost and none cut in two', () => {
    for (const note of [LONGEST, LIST]) {
      const { sheets, more } = sheetsOf(note);
      expect(more).toBe(false);
      expect(sheets.length).toBeGreaterThan(1);
      expect(plain(sheets.join(' '))).toBe(plain(note));
    }
  });

  it('has no sheet that is fuller than can be read from the sofa, nor one that is all but empty', () => {
    for (const note of [LONGEST, LIST, ENDLESS]) {
      const { sheets } = sheetsOf(note);
      const lines = sheets.map((s) =>
        s.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(lettersIn(line) / 46)), 0),
      );
      expect(Math.max(...lines)).toBeLessThanOrEqual(16);
      expect(Math.min(...lines)).toBeGreaterThan(Math.max(...lines) / 2);
    }
  });

  it('has each of its sheets lie there for as long as it takes to read', () => {
    for (const [note, voice] of [
      [LONGEST, 0],
      [LONGEST, 30],
      [LIST, 0],
      [ENDLESS, 0],
    ] as const) {
      const { lasts, turns = 0, sheets = [] } = tell(0, voice, note);
      const told = sheetsOf(note).sheets;
      expect(sheets).toHaveLength(told.length - 1);
      const seen = told.map(() => 0);
      let before = 0;
      for (let s = turns; s <= lasts; s += 0.02) {
        const at = sheetAt(sheets, s - turns, lasts - turns);
        // One after the other, and never back.
        expect(at).toBeGreaterThanOrEqual(before);
        before = at;
        if (at % 1 === 0 && flipAt(s - turns, lasts - turns) > 0.999)
          seen[at] = (seen[at] as number) + 0.02;
      }
      // Grown-ups read some 240 words a minute, and that is 24 letters a second.
      for (const [i, words] of told.entries())
        expect(seen[i], `sheet ${i + 1}`).toBeGreaterThan(lettersIn(words) / 24);
    }
  });

  it('that no story has time for ends where a sentence does, and it is known that there is more', () => {
    const { sheets, more } = sheetsOf(ENDLESS);
    expect(more).toBe(true);
    expect(isTooLong(ENDLESS)).toBe(true);
    expect(ENDLESS.startsWith(sheets.join(''))).toBe(true);
    expect(sheets.at(-1)?.endsWith('。')).toBe(true);
    // As many as a back takes is never too long in our letters.
    expect(isTooLong('a'.repeat(4000))).toBe(false);
  });

  it('changes nothing about a note that is on one sheet', () => {
    for (const note of ['Our first morning home.', ' Two\n\nlines ', LETTER.slice(0, 600)]) {
      expect(sheetsOf(note)).toEqual({ sheets: [note], more: false });
      expect(tell(0, 0, note).sheets).toBeUndefined();
    }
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
