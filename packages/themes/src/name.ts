/**
 * The name made of photos (how-it-plays.md, Reveals): the chapters live inside the letters in
 * reading order, each with its card first. The letter shapes are drawn by the app from a font and
 * handed in, so everything here stays pure.
 */
import { CARD_SIZE, PRINT_LONG_EDGE, rng, storyOnly } from '@recherish/engine';
import type { Project, Transform } from '@recherish/schema';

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
}

/**
 * Fills the letters with the chapters in order. When there are more photos than cells, the rest
 * lie on top, inside their own chapter's part of the letters, so every photo is still there to find.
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
  const cardScale = (NAME_CELL * 1.2) / CARD_SIZE.width;
  const places = new Map<string, Transform>();
  let used = 0;
  let before = 0;
  chapters.forEach((ch, i) => {
    const r = rng(seed, `name:${ch.key}`);
    before += size(ch);
    const end =
      i === chapters.length - 1 ? cells.length : Math.round((cells.length * before) / total);
    const start = Math.min(used, cells.length - 1);
    const mine = cells.slice(start, Math.max(end, start + 1)).map(world);
    used = Math.max(end, start + 1);
    const at = (slot: number, spread: number, onTop = false): Transform => {
      const p = mine[slot % mine.length] as { x: number; y: number };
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
      places.set(id, slot < mine.length ? at(slot, 0.06) : at(slot * 7, 0.28, true));
      slot++;
    }
  });
  return {
    places,
    left: -(mask.cols / 2) * NAME_CELL,
    right: (mask.cols / 2) * NAME_CELL,
    top: -(mask.rows / 2) * NAME_CELL,
    bottom: (mask.rows / 2) * NAME_CELL,
  };
}
