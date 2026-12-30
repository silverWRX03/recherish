/** Seen at this share of their size or more, words are drawn as they are. */
const NEAR = 0.45;
/** Dots of the words to one of the screen, at least: a few more than it has, and they are crisp. */
const CRISP = 1.2;
/** Words any smaller can't be read, nor seen to be whole. */
const MOST = 16;

/**
 * How many times smaller to build words that are seen at `size` of their own, and to enlarge them again.
 * The browser draws whatever lies on leaning ground at its full size at least, and then shrinks that
 * without evening it out: seen from far away, thin strokes break up. In steps, so that no words are
 * lettered anew at every moment of a flight; between two steps they have 1.2 to 1.7 dots to one.
 */
export function wordsBuilt(size: number): number {
  if (!(size > 0) || size >= NEAR) return 1;
  return Math.min(Math.max(2 ** (Math.floor(2 * Math.log2(1 / (size * CRISP))) / 2), 1), MOST);
}

/**
 * How many times smaller to build something that is seen at `size` of its own size. The browser
 * keeps every layer of a tilted world at its full built size, however far away it is; a big box seen
 * whole would need more memory than it allows, and pieces of the picture would go missing. Whole
 * doublings only, so nothing is built again at every step of a flight.
 */
export function builtSmaller(size: number, least: number, most = 16): number {
  const k = 2 ** Math.floor(Math.log2(1 / Math.max(size * 1.04, 1e-3)));
  return Math.min(Math.max(k, least), most);
}

/** Seen larger than their size, words are lettered as large as they are seen, up to four times. */
export function lettersBuilt(size: number): number {
  return size > 1 ? Math.max(2 ** (-Math.ceil(2 * Math.log2(size)) / 2), 0.25) : wordsBuilt(size);
}
