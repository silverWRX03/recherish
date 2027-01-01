/**
 * What was left on the back of a print, during the story. A voice is heard while its face is seen. For words
 * the print is turned over for everyone, and stays so for as long as they take to read: a line, or a letter.
 */
import { smoothstep } from './math.ts';
import { lettersIn, MOST, SHEET, sheetsOf } from './sheets.ts';

/** How fast a room full of people reads, all ages, from the sofa: letters a second. */
const LETTERS_PER_SEC = 14;
/**
 * And the longest letter there is. Whoever has read a sheet of one is in it, and reads on as in a book: 230 words a
 * minute, which is what grown-ups do. So the longest hold is a little over three minutes, and nothing is left out.
 */
const IN_IT_PER_SEC = 22;
/** Until the eyes have found the first word, on every sheet. */
const FIND_SEC = 0.8;
/** A hand turns a photo over in the same time however long it is then read. */
const TURNS_AS_IN_SEC = 14;

/** How long it takes to read each sheet of a note, in seconds. */
function readingEach(note: string): number[] {
  const each = sheetsOf(note).sheets.map(lettersIn);
  const letters = each.reduce((a, b) => a + b, 0);
  if (letters <= 0) return [];
  const long = Math.min(Math.max((letters - SHEET) / (MOST - SHEET), 0), 1);
  const pace = LETTERS_PER_SEC + (IN_IT_PER_SEC - LETTERS_PER_SEC) * long;
  return each.map((n) => FIND_SEC + n / pace);
}

/** How long it takes to read a note, in seconds. */
export function readingSec(note: string): number {
  return readingEach(note).reduce((a, b) => a + b, 0);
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

/** When a hand turns it over during that hold, and when it turns it back: each from when to when, seconds in. */
export function turnsIn(
  dur: number,
): readonly [readonly [number, number], readonly [number, number]] {
  const hand = Math.min(Math.max(dur, 0), TURNS_AS_IN_SEC);
  const end = (share: number) => dur - (1 - share) * hand;
  return [
    [TURNING * hand, OVER * hand],
    [end(BACK), end(FRONT)],
  ];
}

/** How long a hand takes to lay a sheet aside. */
const ASIDE_SEC = 0.9;

/**
 * When the next sheet of a letter's turn comes, as shares of the time the back is in sight. None for a note on
 * one sheet.
 */
function sheetsIn(note: string): number[] {
  const each = readingEach(note);
  const all = each.reduce((a, b) => a + b, 0);
  let read = 0;
  return each.slice(0, -1).map((sec) => {
    read += sec;
    return read / all;
  });
}

/**
 * Which sheet lies on top, `s` seconds into a turn-over of `dur`, for what `tell` gave as `sheets`. 1.3 is the second,
 * with three tenths of the way behind it to being laid aside.
 */
export function sheetAt(sheets: readonly number[], s: number, dur: number): number {
  const [[, from], [to]] = turnsIn(dur);
  const half = ASIDE_SEC / 2;
  return sheets.reduce((n, share) => {
    const at = from + share * (to - from);
    return n + smoothstep(at - half, at + half, s);
  }, 0);
}

/** The quiet before a voice, after it, and between a movie and what is on its back, in seconds. */
const BREATH_SEC = 0.9;

/** What happens on a print while the camera holds on it, in seconds from when the hold begins. */
export interface Telling {
  /** How long the camera holds at least, for all of it. */
  lasts: number;
  /** When its movie begins, if what is on its back comes after it. */
  movie?: number;
  /** When its message begins. */
  message?: number;
  /** From here on `flipAt` turns it over for its words. */
  turns?: number;
  /** A letter on several sheets: when each but the first is begun (`sheetAt`). */
  sheets?: readonly number[];
}

/**
 * First its movie, then the message on its back, then the words there. `movieSec` and `voiceSec` are how
 * long they last, 0 for none.
 */
export function tell(movieSec: number, voiceSec: number, note: string): Telling {
  const reading = holdToRead(note);
  const later = sheetsIn(note);
  const sheets = later.length ? { sheets: later } : {};
  if (voiceSec <= 0 && (movieSec <= 0 || reading <= 0)) {
    return { lasts: Math.max(movieSec, reading), ...(reading > 0 ? { turns: 0, ...sheets } : {}) };
  }
  const message = movieSec + BREATH_SEC;
  const said = voiceSec > 0 ? message + voiceSec + BREATH_SEC : message;
  const out: Telling = {
    lasts: said,
    ...(movieSec > 0 ? { movie: 0 } : {}),
    ...(voiceSec > 0 ? { message } : {}),
  };
  if (reading <= 0) return out;
  // Its face has been seen all this while, so the hand turns it at once.
  const turns = said - TURNING * Math.min(reading, TURNS_AS_IN_SEC);
  return { ...out, lasts: turns + reading, turns, ...sheets };
}
