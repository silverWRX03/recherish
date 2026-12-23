/**
 * The close-up ground is a patch of tiles that goes with the camera in whole tiles, so it never seems to
 * move. The browser keeps all of it, seen or not, so this says how large it is and where it lies: only as
 * large as the window needs while the camera follows the line, and as wide as its own share where grounds
 * meet. For the second in which the camera pulls away it is larger, and built coarser.
 */
import { type Bounds, clamp, fromPicture, lensFor, STAGE } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { LinePlan } from '@recherish/themes';
import type { Sight } from './stage.ts';

/** One tile in the world's units, and how many times smaller it is built. */
export interface Tile {
  w: number;
  h: number;
  k: number;
}

export interface Patch {
  /** Where it begins, counted in tiles from the world's own middle, and how many there are. */
  x: number;
  y: number;
  cols: number;
  rows: number;
  k: number;
}

/** The lowest the camera follows the line at, and the lowest at which close-up ground can be told from none. */
const FOLLOWS = 0.6;
const LEAVES = 0.24;

const STILL = { x: 0, y: 0, zoom: 1, rotationDeg: 0 };

/** How much of the ground a window sees, with room for a camera that is turned a little. */
function sees({ across, down }: Sight, zoom: number, lean: LinePlan['lean']) {
  const lens = lensFor(zoom, STAGE.height, lean);
  const [far, near] = [-down, down].map((y) => fromPicture(STILL, zoom, lens, across, y)) as [
    Pose,
    Pose,
  ];
  return { w: 2.16 * Math.max(far.x, near.x), h: 1.08 * (near.y - far.y) };
}

/** From the tile it lies in to the last one needed. */
function span(a: number, b: number, size: number) {
  const first = Math.floor(a / size);
  return { first, count: Math.floor(b / size) - first + 1 };
}

/** The patch for a ground that goes from `from` to `to`, wherever the camera is. */
export function patchOf(
  tile: Tile,
  { follow, lean }: Pick<LinePlan, 'follow' | 'lean'>,
  sight: Sight,
  from: number,
  to: number,
): (view: Bounds) => Patch {
  /** In a tall or a wide window everything is smaller, so its tiles may be too: it is never more to keep. */
  const sizeAt = (height: number, k: number) => {
    const tiles = (s: Sight) => {
      const { w, h } = sees(s, (height * 3060) / follow, lean);
      return { cols: Math.ceil(w / tile.w) + 1, rows: Math.ceil(h / tile.h) + 1 };
    };
    const own = tiles(sight);
    const tv = tiles({ across: STAGE.width / 2, down: STAGE.height / 2 });
    const more = (own.cols * own.rows) / (tv.cols * tv.rows);
    return { ...own, k: k * Math.sqrt(Math.max(1, more)) };
  };
  const close = sizeAt(FOLLOWS, tile.k);
  const far = sizeAt(LEAVES, tile.k * 2);
  const all = span(from, to, tile.w).count;
  return (view) => {
    const x = span(clamp(view.minX, from, to), clamp(view.maxX, from, to), tile.w);
    const y = span(view.minY, view.maxY, tile.h);
    const size = x.count <= close.cols && y.count <= close.rows ? close : far;
    const meets = view.minX < from || view.maxX > to;
    const half = Math.floor(size.cols / 2) + 1;
    const cols = Math.min(meets && x.count <= half ? half : size.cols, all);
    const spare = size.rows - y.count;
    return {
      x: x.first - Math.floor((cols - x.count) / 2),
      // What it can't reach is far away, at the top.
      y: y.first - (spare < 0 ? spare : Math.floor(spare / 2)),
      cols,
      rows: size.rows,
      k: size.k,
    };
  };
}
