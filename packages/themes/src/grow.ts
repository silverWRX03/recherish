/**
 * The titles of the parts in the last view. Everything is small there, and words lettered beside a part can
 * hardly be read from the sofa. So they are larger in it: all by the same, as far as there is room for every
 * one of them, or they would look careless side by side.
 */

/** Letters on the ground: their middle, their size and their turn. */
interface Letters {
  x: number;
  y: number;
  w: number;
  h: number;
  deg: number;
}

/** Larger than this they would be louder than the photos. */
const MOST = 1.75;
/** Less than this is hardly seen: then they stay as they are, and so does everything round them. */
const LEAST = 1.2;
const STEP = 0.05;

/**
 * Where it may grow from: its middle, or as near to that as there is room. From its left edge (-1) it grows
 * to the right only, so wherever it grows from, it still covers the place it had.
 */
const FROM = [0, -0.5, 0.5, -1, 1]
  .flatMap((down) => [0, -0.5, 0.5, -1, 1].map((across) => [across, down] as const))
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** How far its middle has moved, along the words and down from them, when it is `by` times as large. */
const shift = (t: Letters, by: number, [across, down]: readonly [number, number]) => ({
  x: (-across * t.w * (by - 1)) / 2,
  y: (-down * t.h * (by - 1)) / 2,
});

function larger(t: Letters, by: number, to: { x: number; y: number }): Letters {
  const a = (t.deg * Math.PI) / 180;
  return {
    x: t.x + to.x * Math.cos(a) - to.y * Math.sin(a),
    y: t.y + to.x * Math.sin(a) + to.y * Math.cos(a),
    w: t.w * by,
    h: t.h * by,
    deg: t.deg,
  };
}

/**
 * How many times as large all of them can be, and for each how far its middle moves with that; null if there
 * is no room. `free` says whether the title fits there, beside those that have found their place already, and
 * `moves` how much of what is small would have to make way for it: it grows to where that is least.
 */
export function roomToGrow(
  titles: readonly Letters[],
  free: (grown: Letters, others: readonly Letters[], which: number) => boolean,
  moves: (grown: Letters) => number,
): { by: number; to: { x: number; y: number }[]; boxes: Letters[] } | null {
  if (!titles.length) return null;
  for (let n = Math.round((MOST - 1) / STEP); 1 + n * STEP > LEAST - 1e-9; n--) {
    const by = 1 + n * STEP;
    const to: { x: number; y: number }[] = [];
    const boxes: Letters[] = [];
    for (const [which, t] of titles.entries()) {
      let best: { to: { x: number; y: number }; box: Letters } | undefined;
      let least = Number.POSITIVE_INFINITY;
      for (const from of FROM) {
        const at = shift(t, by, from);
        const box = larger(t, by, at);
        if (!free(box, boxes, which)) continue;
        const much = moves(box);
        if (much < least) [best, least] = [{ to: at, box }, much];
        if (much === 0) break;
      }
      if (!best) break;
      to.push(best.to);
      boxes.push(best.box);
    }
    if (boxes.length === titles.length) return { by, to, boxes };
  }
  return null;
}
