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

/** The word the photos spell: the name from "Who is it for?". */
export function revealWord(project: Project): string {
  if (project.reveal.word) return project.reveal.word;
  const names = project.meta.subjects;
  return names.length === 1 ? (names[0] as string) : names.join(' & ');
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
  const plain = name
    .replace(
      /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]|\u200d|\ufe0f|\u20e3/gu,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (/\p{Ll}/u.test(plain)) return plain;
  return plain.replace(/[\p{Lu}\p{M}]+/gu, (word, at: number) => {
    const letters = [...word.normalize('NFD').replace(/\p{M}/gu, '')];
    // What follows an apostrophe on its own: KAREN'S.
    if (letters.length === 1 && /\p{Lu}['\u2019]$/u.test(plain.slice(0, at)) && at > 2) {
      return word.toLowerCase();
    }
    if (letters.length < 3 || !letters.some((c) => 'AEIOUY'.includes(c))) return word;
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
  const name = asHandwritten(revealWord(project));
  if (project.reveal.word || project.meta.subjects.length !== 1 || MORE_THAN_ONE.test(name)) {
    return null;
  }
  const first = name.split(' ')[0] as string;
  return first.length > 2 && first !== name && !first.endsWith('.') ? first : null;
}

/**
 * What the line writes: the whole name or, when one person's is too long for that, the first of their
 * names. Null when it can write neither.
 */
export function penName(project: Project): { text: string; whole: boolean } | null {
  // Words chosen for the ending are written just as they were typed.
  const text = project.reveal.word?.trim() || asHandwritten(revealWord(project));
  const fits = (t: string) => [...t].length <= PEN_LETTERS && canWrite(t);
  if (fits(text)) return { text, whole: true };
  const first = firstName(project);
  return first && fits(first) ? { text: first, whole: false } : null;
}

/**
 * The name on the strip under a photo, which is short: the first name when the whole one would be cut
 * off, and none at all when a couple's or a family's would be.
 */
export function shortName(project: Project): string {
  const fits = (name: string) => [...name].length <= STRIP_LETTERS;
  const word = revealWord(project);
  const first = firstName(project);
  return fits(word) ? word : first && fits(first) ? first : '';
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
 * With `clear`, no card lies on a photo: the ones on top keep away from the cards.
 */
export function planName(
  chapters: readonly NameChapter[],
  seed: number,
  mask: LetterMask,
  clear = false,
): NamePlan {
  const cells = mask.cells.length ? mask.cells : [{ col: 0, row: 0, letter: 0 }];
  const world = (c: LetterCell) => ({
    x: (c.col + 0.5 - mask.cols / 2) * NAME_CELL,
    y: (c.row + 0.5 - mask.rows / 2) * NAME_CELL,
  });
  const size = (ch: NameChapter) => (ch.card ? 1 : 0) + ch.prints.length;
  const total = chapters.reduce((n, ch) => n + size(ch), 0);
  const printScale = (NAME_CELL * 1.12) / PRINT_LONG_EDGE;
  const cardScale = (NAME_CELL * (clear ? 1.04 : 1.2)) / CARD_SIZE.width;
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
    const open = clear ? [away(1.5), away(0.5)].find((some) => some.length) : undefined;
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
