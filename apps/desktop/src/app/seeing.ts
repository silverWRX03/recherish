/**
 * What a picture is like, from its gray pixels alone: how sharp it is, and a mark to know it by. The app
 * does the same sums in Rust, in whole numbers (`crates/indexer/src/seeing.rs`), and both are tested with
 * the same made-up pictures (`fixtures/shared/seeing.json`). Change both, or neither.
 */

export interface Gray {
  width: number;
  height: number;
  /** How light each pixel is, row by row: 0 is black, 255 is white. */
  light: Uint8Array | Uint8ClampedArray;
}

/** The gray of a picture as a canvas gives it: four numbers for each pixel. */
export function grayOf({
  width,
  height,
  data,
}: Pick<ImageData, 'width' | 'height' | 'data'>): Gray {
  const light = new Uint8Array(width * height);
  for (let i = 0, at = 0; i < light.length; i++, at += 4) {
    const [r, g, b] = [data[at] as number, data[at + 1] as number, data[at + 2] as number];
    light[i] = (54 * r + 183 * g + 19 * b) >> 8;
  }
  return { width, height, light };
}

// ---- How sharp ---------------------------------------------------------------------------------------

/** The picture is judged in squares, this many along its long side. */
const ACROSS = 16;
const SMALLEST_SQUARE = 4;
/** Only the sharpest squares count, one in this many: a portrait's background is meant to be soft. */
const ONE_IN = 16;
/** The long edge of the copy that is judged. A smaller picture looks softer than it is, shown as large. */
const FULL = 1280;
/** Four pixels are taken together, and then three rows or columns with weights 1, 2 and 1: 16 in all. */
const SUMMED = 16 * 16;
/** How much a square must vary to say anything: more than a soft shadow does. */
const TELLS = 12;
/** Less than this and it is one even tone: white sky, or black. */
const EVEN = 0.5;
/** The most that can be grain, as a slope and as a bend. More than that is part of the picture. */
const GRAIN = { slope: 6, bend: 18 };

/**
 * How sharp a picture's sharpest places are: 0 with nothing in it to tell by, about 600 for a good photo,
 * 250 for one that is plainly blurred. How strong an edge is makes no difference, only how suddenly it
 * comes, so a gray day can be as sharp as a bright one. Side to side and up and down are judged apart, and
 * the softer one counts: a hand that shook blurs only one of them.
 *
 * An edge has a slope, and where the slope begins and ends it bends. The narrower the edge, the more it
 * bends for its slope. Grain bends too, so what the evener squares have of it is taken off first.
 */
export function sharpness(gray: Gray): number {
  const { width, height, light } = halved(gray);
  const side = Math.max(SMALLEST_SQUARE, Math.floor(Math.max(width, height) / ACROSS));
  const cols = Math.max(1, Math.floor(width / side));
  const rows = Math.max(1, Math.floor(height / side));
  const across: Square[] = [];
  const down: Square[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const [x0, x1] = [Math.max(col * side, 1), Math.min((col + 1) * side, width - 1)];
      const [y0, y1] = [Math.max(row * side, 1), Math.min((row + 1) * side, height - 1)];
      if (x1 <= x0 || y1 <= y0) continue;
      let [slopeX, bendX, slopeY, bendY] = [0, 0, 0, 0];
      for (let y = y0; y < y1; y++) {
        for (let i = y * width + x0; i < y * width + x1; i++) {
          const nw = light[i - width - 1] as number;
          const n = light[i - width] as number;
          const ne = light[i - width + 1] as number;
          const w = light[i - 1] as number;
          const c = light[i] as number;
          const e = light[i + 1] as number;
          const sw = light[i + width - 1] as number;
          const s = light[i + width] as number;
          const se = light[i + width + 1] as number;
          const [left, right] = [nw + 2 * w + sw, ne + 2 * e + se];
          const [top, bottom] = [nw + 2 * n + ne, sw + 2 * s + se];
          const bentX = left + right - 2 * (n + 2 * c + s);
          const bentY = top + bottom - 2 * (w + 2 * c + e);
          slopeX += (right - left) * (right - left);
          bendX += bentX * bentX;
          slopeY += (bottom - top) * (bottom - top);
          bendY += bentY * bentY;
        }
      }
      const all = (x1 - x0) * (y1 - y0) * SUMMED;
      across.push({ slope: slopeX / all, bend: bendX / all });
      down.push({ slope: slopeY / all, bend: bendY / all });
    }
  }
  const count = Math.ceil((cols * rows) / ONE_IN);
  const [a, d] = [ofTheBest(across, count), ofTheBest(down, count)];
  // Only one of them may have anything to say: the sea is all level lines.
  const sharp = a.enough === d.enough ? Math.min(a.sharp, d.sharp) : a.enough ? a.sharp : d.sharp;
  const long = Math.min(Math.max(gray.width, gray.height), FULL);
  return Math.round((1000 * sharp * long) / FULL);
}

/** One square in one direction: how steep it is, and how much that changes, for each pixel. */
interface Square {
  slope: number;
  bend: number;
}

/**
 * Of the sharpest few squares, the one in the middle: a date printed in the corner can't speak for the
 * whole picture. `enough`: at least half as many as asked for had anything to say.
 */
function ofTheBest(squares: Square[], count: number): { sharp: number; enough: boolean } {
  const varied = squares.filter((q) => q.slope >= EVEN);
  const quarter = (of: (q: Square) => number) =>
    varied.map(of).sort((p, q) => p - q)[varied.length >> 2] ?? 0;
  const grain = {
    slope: Math.min(
      quarter((q) => q.slope),
      GRAIN.slope,
    ),
    bend: Math.min(
      quarter((q) => q.bend),
      GRAIN.bend,
    ),
  };
  const best = varied
    .map((q) => ({ slope: q.slope - grain.slope, bend: Math.max(q.bend - grain.bend, 0) }))
    .filter((q) => q.slope >= TELLS)
    .map((q) => Math.sqrt(q.bend / (q.slope + TELLS)))
    .sort((p, q) => q - p)
    .slice(0, count);
  return { sharp: best[best.length >> 1] ?? 0, enough: best.length * 2 >= count };
}

/** Half as wide and half as high, each pixel the sum of four. That evens out most of the grain. */
function halved({ width, height, light }: Gray): Omit<Gray, 'light'> & { light: Uint16Array } {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0, i = y * 2 * width; x < w; x++, i += 2) {
      out[y * w + x] =
        (light[i] as number) +
        (light[i + 1] as number) +
        (light[i + width] as number) +
        (light[i + width + 1] as number);
    }
  }
  return { width: w, height: h, light: out };
}

// ---- What it looks like ------------------------------------------------------------------------------

const COLS = 9;
const ROWS = 8;
/** A square is lighter than the next when it is by this much, in 16ths: saving it again changes less. */
const LIGHTER = 32;
/** With fewer squares than this that clearly differ from the next, a picture is too plain to be known by. */
const TELLING = 16;
const CLEARLY = 64;

/**
 * What a picture looks like, in 64 yes-or-no answers written as 16 letters: it is made 9 squares wide and 8
 * high, and each is asked if it is lighter than the next. The same picture saved again gives nearly the
 * same answers. None for one too plain to say: a snowy field, a dark room.
 */
export function markOf({ width, height, light }: Gray): string | undefined {
  if (width < COLS || height < ROWS) return undefined;
  const edge = (k: number, of: number, n: number) => Math.floor((k * n) / of);
  let mark = '';
  let four = 0;
  let telling = 0;
  for (let row = 0; row < ROWS; row++) {
    const [y0, y1] = [edge(row, ROWS, height), edge(row + 1, ROWS, height)];
    let before = 0;
    for (let col = 0; col < COLS; col++) {
      const [x0, x1] = [edge(col, COLS, width), edge(col + 1, COLS, width)];
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let i = y * width + x0; i < y * width + x1; i++) sum += light[i] as number;
      }
      const level = Math.floor((sum * 16) / ((x1 - x0) * (y1 - y0)));
      if (col > 0) {
        four = four * 2 + (before - level >= LIGHTER ? 1 : 0);
        if (Math.abs(before - level) >= CLEARLY) telling++;
        if (col % 4 === 0) {
          mark += four.toString(16);
          four = 0;
        }
      }
      before = level;
    }
  }
  return telling >= TELLING ? mark : undefined;
}
