/**
 * A long letter on the back of a print is told on several sheets of note paper, one after the other, each in letters
 * that can be read from the sofa. On one sheet 4,000 letters were ten dots high.
 */

/** Letters that stand for a syllable or a whole word, as in Japanese, Chinese and Korean. */
const WHOLE_SYLLABLES = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g;

const weight = (words: string): number =>
  words.length + (words.match(WHOLE_SYLLABLES)?.length ?? 0) * 1.5;

/** How many letters long a note is, to the eye: one that stands for a syllable counts for more. */
export const lettersIn = (note: string): number => weight(note.trim());

/** What a sheet holds: so many lines of so many letters. */
const LINES = 16;
const IN_LINE = 46;
/** One sheet full. */
export const SHEET = LINES * IN_LINE;
/**
 * So many letters are told at most, on whatever they are written. It is as many as a back takes, and three minutes:
 * only a letter in Japanese, Chinese or Korean can be longer to read.
 */
export const MOST = 4000;

export interface Sheets {
  /** The words on each. */
  sheets: readonly string[];
  /** There is more on the back than is told. */
  more: boolean;
}

const linesIn = (words: string): number =>
  words
    .trim()
    .split('\n')
    .reduce((n, line) => n + Math.max(1, Math.ceil(lettersIn(line) / IN_LINE)), 0);

/** To the end of a sentence or of a line, with the spaces after it. */
const SENTENCE = /[\s\S]*?(?:\n\s*|[.!?…]+["'”’)]*\s+|[。！？]+[」』]*\s*|$)/g;
/** Longer ones than this may go on on the next sheet. */
const LONG = IN_LINE * 4;

/** What stays together: sentences, or the words of a long one. What is longer than a line is no word. */
function piecesOf(note: string): string[] {
  const sentences = note.match(SENTENCE)?.filter(Boolean) ?? [];
  return sentences
    .flatMap((s) => (lettersIn(s) > LONG ? (s.match(/\s*\S+\s*/g) ?? []) : [s]))
    .flatMap((word) => (/\S{47}/.test(word) ? (word.match(/.{1,10}/gsu) ?? []) : [word]));
}

/** The pieces on as few sheets as it takes, with at most so many lines on each. */
function laid(pieces: readonly string[], lines: number): string[] {
  const out: string[] = [];
  let sheet = '';
  for (const piece of pieces) {
    if (sheet && linesIn(sheet + piece) > lines) {
      out.push(sheet.trim());
      sheet = '';
    }
    sheet += piece;
  }
  if (sheet.trim()) out.push(sheet.trim());
  return out;
}

/** It is longer than the story tells: the rest of it is only on the back. */
export const isTooLong = (note: string): boolean => lettersIn(note) > MOST;

const known = new Map<string, Sheets>();

/** The sheets a note is told on. Most are on one, as they were written. */
export function sheetsOf(note: string): Sheets {
  if (linesIn(note) <= LINES) return { sheets: [note], more: false };
  const before = known.get(note);
  if (before) return before;
  const pieces = piecesOf(note.trim());
  let letters = 0;
  const kept = pieces.filter((piece) => {
    letters += weight(piece);
    return letters <= MOST;
  });
  const full = laid(kept, LINES);
  // As much on one as on the other: nobody gets a last sheet with "Love, Mom" and nothing else.
  let sheets = full;
  for (let lines = Math.ceil(linesIn(kept.join('')) / full.length); lines < LINES; lines++) {
    const even = laid(kept, lines);
    if (even.length > full.length) continue;
    sheets = even;
    break;
  }
  const out = { sheets, more: isTooLong(note) };
  // Somebody may be writing on it just now.
  if (known.size > 60) known.clear();
  known.set(note, out);
  return out;
}
