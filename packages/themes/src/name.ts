/**
 * The name made of photos (how-it-plays.md, Reveals): the chapters live inside the letters in
 * reading order, each with its card first. The letter shapes are drawn by the app from a font and
 * handed in, so everything here stays pure.
 */
import { CARD_SIZE, PRINT_LONG_EDGE, rng, storyOnly } from '@recherish/engine';
import type { Project, Transform } from '@recherish/schema';
import { canWrite } from './script.ts';

/** One cell of a word drawn on a grid: which column and row, and which letter it belongs to. */
export interface LetterCell {
  col: number;
  row: number;
  letter: number;
}

/** A word as a grid of cells, in reading order: letter by letter, then top to bottom, left to right. */
export interface LetterMask {
  cols: number;
  rows: number;
  cells: LetterCell[];
}

/** Letter shapes for the name with at most `wanted` cells (about one per photo). */
export type Letters = (wanted: number) => LetterMask;

/** World units per cell: prints overlap a little, as in a real pile. */
export const NAME_CELL = PRINT_LONG_EDGE * 0.9;

/** Who it is for, in one line: the name from "Who is it for?". */
export function nameOf(project: Project): string {
  return project.meta.subjects.join(' & ');
}

/** What stands in the middle: the words chosen for it on the lid, or else the name. */
export function revealWord(project: Project): string {
  return project.reveal.word?.trim() || nameOf(project);
}

/** The longest name there is room for beside the age, in capitals on a strip. */
const STRIP_LETTERS = 11;

/** The longest name the line writes: with more letters than this they are too small on the page. */
const PEN_LETTERS = 24;

/**
 * A name as a hand writes it. One typed all in capitals gets its small letters back, since capitals
 * joined in one stroke are a thicket nobody can read; initials (DJ, J.T.) and numbers (III) stay. Little
 * pictures typed into it are left out: no line can write them.
 */
export function asHandwritten(name: string): string {
  return withSmallLetters(name, false);
}

/** Little pictures typed among the letters, and what holds them together. */
const PICTURES =
  /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]|\u200d|\ufe0f|\u20e3/gu;

/** Words that stay small inside a title. */
const SMALL_WORDS = /^(AND|OF|THE|TO|IN|IS|AT|ON|FOR|A|AN|WITH)$/;
/** Places that are always written in capitals, and are no word shouted. */
const CAPITALS = /^(USA|US|UK|UAE|NYC|LA)$/;

/** `title`: it is no name but words, so that GO is a word and not somebody's initials. */
function withSmallLetters(typed: string, title: boolean): string {
  const plain = typed.replace(PICTURES, '').replace(/\s+/g, ' ').trim();
  if (/\p{Ll}/u.test(plain)) return plain;
  return plain.replace(/[\p{Lu}\p{M}]+/gu, (word, at: number) => {
    const letters = [...word.normalize('NFD').replace(/\p{M}/gu, '')];
    // What follows an apostrophe on its own: KAREN'S.
    if (letters.length === 1 && /\p{Lu}['\u2019]$/u.test(plain.slice(0, at)) && at > 2) {
      return word.toLowerCase();
    }
    if (title && at > 0 && SMALL_WORDS.test(word)) return word.toLowerCase();
    if (letters.length < (title ? 2 : 3) || (title && CAPITALS.test(word))) return word;
    if (!letters.some((c) => 'AEIOUY'.includes(c))) return word;
    if (letters.every((c) => 'IVX'.includes(c))) return word;
    if (word === 'AND' && at > 0) return 'and';
    const [first, ...rest] = [...word.normalize('NFC')] as [string, ...string[]];
    if (/^MC\p{Lu}{3}/u.test(word)) return `Mc${rest[1]}${rest.slice(2).join('').toLowerCase()}`;
    return first + rest.join('').toLowerCase();
  });
}

/** Two people, or "The Johnson family": no one word of it stands for the whole. */
const MORE_THAN_ONE = /[&+,]|(^|\s)(and|y|e|et|und|og|och|en|i|the|our|my)(\s|$)/i;

/** The first of one person's names, when they gave more than one and it can stand on its own. */
function firstName(project: Project): string | null {
  const name = asHandwritten(nameOf(project));
  if (project.meta.subjects.length !== 1 || MORE_THAN_ONE.test(name)) return null;
  const first = name.split(' ')[0] as string;
  return first.length > 2 && first !== name && !first.endsWith('.') ? first : null;
}

/**
 * Whether the line can write it: not when it is `long`, or has a sign in it that isn't one of ours (`no`).
 * Little pictures are left out (`bare`).
 */
export function onTheLine(words: string): 'yes' | 'bare' | 'long' | 'no' {
  const plain = withSmallLetters(words, true);
  if ([...plain].length > PEN_LETTERS) return 'long';
  if (!canWrite(plain)) return 'no';
  return words.search(PICTURES) < 0 ? 'yes' : 'bare';
}

/**
 * What the line writes: the whole name or, when one person's is too long for that, the first of their
 * names. Null when it can write neither.
 */
export function penName(project: Project): { text: string; whole: boolean } | null {
  const chosen = Boolean(project.reveal.word?.trim());
  const text = withSmallLetters(revealWord(project), chosen);
  const fits = (t: string) => ['yes', 'bare'].includes(onTheLine(t));
  if (fits(text)) return { text, whole: true };
  // Of words that were chosen, no one stands for them all.
  const first = chosen ? null : firstName(project);
  return first && fits(first) ? { text: first, whole: false } : null;
}

/**
 * The name on the strip under a photo, which is short: the first name when the whole one would be cut
 * off, and none at all when a couple's or a family's would be. It says who that is, whatever words stand
 * in the middle.
 */
export function shortName(project: Project): string {
  const fits = (name: string) => [...name].length <= STRIP_LETTERS;
  const name = nameOf(project);
  const first = firstName(project);
  return fits(name) ? name : first && fits(first) ? first : '';
}

/** About ten photos per letter are needed for the letters to read from across the room. */
export function canSpell(project: Project): boolean {
  const need = lettersNeed(project);
  const photos = storyOnly(project).nodes.filter((n) => n.kind !== 'note').length;
  return need > 0 && photos >= need;
}

/** How many photos the name takes. */
export function lettersNeed(project: Project): number {
  return revealWord(project).replace(/\s/g, '').length * 10;
}

export interface NameChapter {
  key: string;
  card?: string;
  prints: readonly string[];
}

export interface NamePlan {
  /** Every card and print's place in the world. */
  places: Map<string, Transform>;
  /** The letters' extent. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where each letter begins and ends, in reading order. */
  letters: { left: number; right: number }[];
}

type Spot = { x: number; y: number };

/**
 * Fills the letters with the chapters in order. When there are more photos than cells, the rest
 * lie on top, inside their own chapter's part of the letters, so every photo is still there to find.
 * No card lies on a photo, and no photo on a card's words: the ones on top keep away from the cards.
 */
export function planName(
  chapters: readonly NameChapter[],
  seed: number,
  mask: LetterMask,
): NamePlan {
  const cells = mask.cells.length ? mask.cells : [{ col: 0, row: 0, letter: 0 }];
  const world = (c: LetterCell) => ({
    x: (c.col + 0.5 - mask.cols / 2) * NAME_CELL,
    y: (c.row + 0.5 - mask.rows / 2) * NAME_CELL,
  });
  const size = (ch: NameChapter) => (ch.card ? 1 : 0) + ch.prints.length;
  const total = chapters.reduce((n, ch) => n + size(ch), 0);
  const printScale = (NAME_CELL * 1.12) / PRINT_LONG_EDGE;
  const cardScale = (NAME_CELL * 1.04) / CARD_SIZE.width;
  const places = new Map<string, Transform>();
  let used = 0;
  let before = 0;
  const parts = chapters.map((ch, i) => {
    before += size(ch);
    const end =
      i === chapters.length - 1 ? cells.length : Math.round((cells.length * before) / total);
    const start = Math.min(used, cells.length - 1);
    const mine = cells.slice(start, Math.max(end, start + 1)).map(world);
    used = Math.max(end, start + 1);
    return mine;
  });
  const cards = chapters.flatMap((ch, i) => (ch.card ? [parts[i]?.[0] as Spot] : []));
  chapters.forEach((ch, i) => {
    const r = rng(seed, `name:${ch.key}`);
    const mine = parts[i] as Spot[];
    const away = (cell: number) =>
      mine.filter((p) => cards.every((c) => Math.hypot(p.x - c.x, p.y - c.y) > cell * NAME_CELL));
    const open = [away(1.5), away(0.5)].find((some) => some.length);
    // From one to the next in strides that come past all of them.
    const stride = open && open.length % 7 === 0 ? 11 : 7;
    const at = (slot: number, spread: number, onTop = false): Transform => {
      const among = onTop && open ? open : mine;
      const p = among[slot % among.length] as Spot;
      return {
        x: p.x + r.range(-spread, spread) * NAME_CELL,
        y: p.y + r.range(-spread, spread) * NAME_CELL,
        scale: printScale * (onTop ? 0.9 : 1),
        rotationDeg: r.range(-3, 3),
      };
    };
    let slot = 0;
    if (ch.card) {
      places.set(ch.card, {
        ...at(slot++, 0.04),
        scale: cardScale,
        rotationDeg: r.range(-1.5, 1.5),
      });
    }
    for (const id of ch.prints) {
      // Past the last cell, lie on top of an earlier one in this chapter.
      places.set(id, slot < mine.length ? at(slot, 0.06) : at(slot * stride, 0.28, true));
      slot++;
    }
  });
  return {
    places,
    left: -(mask.cols / 2) * NAME_CELL,
    right: (mask.cols / 2) * NAME_CELL,
    top: -(mask.rows / 2) * NAME_CELL,
    bottom: (mask.rows / 2) * NAME_CELL,
    letters: [...new Set(cells.map((c) => c.letter))].map((letter) => {
      const xs = cells.filter((c) => c.letter === letter).map((c) => world(c).x);
      return { left: Math.min(...xs) - NAME_CELL / 2, right: Math.max(...xs) + NAME_CELL / 2 };
    }),
  };
}
