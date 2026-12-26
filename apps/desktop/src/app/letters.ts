/**
 * A name made of photos: the word is drawn once, large, in heavy capitals with even strokes (thin
 * strokes vanish when each cell is one photo), then read back as a grid of cells sized so there's
 * about one cell per photo. The keepsake layout fills the cells (`@recherish/themes`); the font is
 * bundled with the app, so the same name always gives the same cells.
 */
import { type BuildOptions, buildStory } from '@recherish/autobuilder';
import type { Project } from '@recherish/schema';
import { type LetterCell, type LetterMask, type Letters, revealWord } from '@recherish/themes';

export { canSpell, nameOf, revealWord } from '@recherish/themes';

const DRAW_PX = 360;
const FONT = `800 ${DRAW_PX}px "Plus Jakarta Sans Variable", "Segoe UI", sans-serif`;
const SPACING = '0.1em';

/**
 * Loads the letters' font. Call before anything can spell a name: measured in a stand-in font, the
 * letters come out a different shape, and photos would leave holes in them.
 */
export async function loadLetters(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.race([
    // Without them the names come out in a stand-in font. The table and the show still start.
    document.fonts.load(FONT, 'EMMA').catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}
/** A cell counts as part of a letter when this much of it is ink. */
const INKED = 0.42;

interface Drawn {
  width: number;
  height: number;
  /** Summed-area table of ink, (width + 1) × (height + 1). */
  ink: Uint32Array;
  /** Where each letter starts and ends, left to right. */
  edges: number[];
}

const drawn = new Map<string, Drawn>();

function draw(name: string): Drawn {
  const word = name.toLocaleUpperCase();
  const hit = drawn.get(word);
  if (hit) return hit;
  const probe = new OffscreenCanvas(8, 8).getContext('2d') as OffscreenCanvasRenderingContext2D;
  probe.font = FONT;
  probe.letterSpacing = SPACING;
  const m = probe.measureText(word);
  const pad = 8;
  const ascent = Math.ceil(m.actualBoundingBoxAscent);
  const width = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + pad * 2;
  const height = ascent + Math.ceil(m.actualBoundingBoxDescent) + pad * 2;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', {
    willReadFrequently: true,
  }) as OffscreenCanvasRenderingContext2D;
  ctx.font = FONT;
  ctx.letterSpacing = SPACING;
  ctx.fillStyle = '#000';
  ctx.fillText(word, pad, pad + ascent);
  const alpha = ctx.getImageData(0, 0, width, height).data;
  const ink = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += (alpha[(y * width + x) * 4 + 3] as number) > 127 ? 1 : 0;
      ink[(y + 1) * (width + 1) + x + 1] = (ink[y * (width + 1) + x + 1] as number) + row;
    }
  }
  const edges = Array.from(word, (_, i) => pad + probe.measureText(word.slice(0, i)).width);
  edges.push(width - pad);
  const out = { width, height, ink, edges };
  drawn.set(word, out);
  return out;
}

function grid(d: Drawn, cell: number): LetterMask {
  const cols = Math.max(1, Math.floor(d.width / cell));
  const rows = Math.max(1, Math.floor(d.height / cell));
  const ox = (d.width - cols * cell) / 2;
  const oy = (d.height - rows * cell) / 2;
  const w1 = d.width + 1;
  const at = (x: number, y: number) => d.ink[y * w1 + x] as number;
  const cells: LetterCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = Math.round(ox + col * cell);
      const y0 = Math.round(oy + row * cell);
      const x1 = Math.round(ox + (col + 1) * cell);
      const y1 = Math.round(oy + (row + 1) * cell);
      const area = Math.max(1, (x1 - x0) * (y1 - y0));
      const covered = at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0);
      if (covered / area < INKED) continue;
      const mid = (x0 + x1) / 2;
      let letter = 0;
      while (letter < d.edges.length - 2 && mid >= (d.edges[letter + 1] as number)) letter++;
      cells.push({ col, row, letter });
    }
  }
  // Reading order: letter by letter, then top to bottom, left to right.
  cells.sort((a, b) => a.letter - b.letter || a.row - b.row || a.col - b.col);
  return { cols, rows, cells };
}

/** Letter shapes for a word, with as many cells as there are photos but never more. */
export function nameLetters(word: string): Letters {
  return (wanted) => {
    const d = draw(word);
    let lo = 2;
    let hi = Math.max(d.width, d.height);
    if (grid(d, lo).cells.length <= wanted) return grid(d, lo);
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if (grid(d, mid).cells.length <= wanted) hi = mid;
      else lo = mid;
    }
    return grid(d, hi);
  };
}

/** The letters of the box's name, for the keepsake. */
export function lettersFor(project: Project): Letters {
  return nameLetters(revealWord(project));
}

/** The builder: chapters, piles and the story's stops, from the photos on the table. */
export function arrangeStory(project: Project, options: BuildOptions = {}): Project {
  return buildStory(project, options);
}
