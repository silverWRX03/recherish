/**
 * Words on the back of a photo, during the story. The print is turned over for everyone, and stays so
 * for as long as it takes to read what is there: a line of five words, or a letter.
 */
import { smoothstep } from './math.ts';

/** How fast a room full of people reads, all ages, from the sofa: letters a second. */
const LETTERS_PER_SEC = 14;
/** Until the eyes have found the first word. */
const FIND_SEC = 0.8;
/** A hand turns a photo over in the same time however long it is then read. */
const TURNS_AS_IN_SEC = 14;

/** Letters that stand for a syllable or a whole word, as in Japanese, Chinese and Korean. */
const WHOLE_SYLLABLES = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g;

/** How many letters long a note is, to the eye: one that stands for a syllable counts for more. */
export function lettersIn(note: string): number {
  return note.trim().length + (note.match(WHOLE_SYLLABLES)?.length ?? 0) * 1.5;
}

/** How long it takes to read a note, in seconds. */
export function readingSec(note: string): number {
  const letters = lettersIn(note);
  return letters > 0 ? FIND_SEC + letters / LETTERS_PER_SEC : 0;
}

/** The shortest hold in which the back is in sight for as long as its note takes to read. */
export function holdToRead(note: string): number {
  const sec = readingSec(note);
  // Of a short hold the back is in sight for this share; in a long one, only the turning is taken off.
  const share = BACK - OVER;
  return Math.min(sec / share, sec + (1 - share) * TURNS_AS_IN_SEC);
}

/** Shares of a hold: the front is seen first, the back is round, it leaves again, the front is back. */
const TURNING = 0.16;
const OVER = 0.3;
const BACK = 0.84;
const FRONT = 0.97;

/** The turn-over during a hold of `dur` seconds, `s` seconds in: 0 is the front, 1 the back. */
export function flipAt(s: number, dur: number): number {
  if (dur <= 0) return 0;
  const hand = Math.min(dur, TURNS_AS_IN_SEC);
  const left = 1 - (dur - s) / hand;
  return smoothstep(TURNING, OVER, s / hand) - smoothstep(BACK, FRONT, left);
}
