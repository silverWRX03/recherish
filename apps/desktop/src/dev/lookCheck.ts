/**
 * Development only: still pictures for the look check (Phase 1b, milestone 1b.0).
 *
 * `?look=celebration&still=chapter` (or `still=closeup`) holds Watch on one chapter laid out the way
 * the Celebration look would lay it out: a spread on the page with the title set large and the prints
 * with something written on their backs (and each birthday) bigger. This is a sketch for choosing a
 * look, not the layout itself: that comes from the theme, in `packages/themes` (1b.3 and 1b.4).
 */
import {
  type Bounds,
  baseSize,
  fitPose,
  type Placement,
  placementBounds,
  rng,
  STAGE,
  unionBounds,
} from '@recherish/engine';
import type { Node, Pose, Project } from '@recherish/schema';

export type Still = 'chapter' | 'closeup';

export function devStill(): Still | null {
  if (!import.meta.env.DEV || typeof location === 'undefined') return null;
  const s = new URLSearchParams(location.search).get('still');
  return s === 'chapter' || s === 'closeup' ? s : null;
}

/** One cell of the spread's grid, in world units. A print's long edge is 360. */
const CELL = { width: 430, height: 370 };
/** The spread is a long frieze, read left to right like the years. */
const ROWS = 4;

export interface Spread {
  placements: Map<string, Placement>;
  /** The opening of the spread: its title and the first prints. */
  chapter: Pose;
  /** One picked-out print, up close. */
  closeup: Pose;
}

/** The second chapter (the first after "Before"), laid out as a spread. */
export function sketchSpread(project: Project, maxTiltDeg: number): Spread | null {
  const chapters = [...project.chapters].sort((a, b) => a.order - b.order);
  const chapter = chapters[1] ?? chapters[0];
  if (!chapter) return null;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const nodes = project.nodes.filter((n) => n.chapterId === chapter.id);
  const card = nodes.find((n) => n.kind === 'note' && n.style === 'chapter_card');
  const photos = nodes
    .filter((n) => n.kind === 'photo')
    .sort((a, b) => {
      const ta = (a.kind === 'photo' && assets.get(a.assetId)?.capturedAt) || '';
      const tb = (b.kind === 'photo' && assets.get(b.assetId)?.capturedAt) || '';
      return ta.localeCompare(tb);
    });
  const birthday = project.meta.birthday?.slice(5);
  const picked = (n: Node) =>
    Boolean(n.back?.inStory && n.back.note?.trim()) ||
    (n.kind === 'photo' &&
      birthday !== undefined &&
      assets.get(n.assetId)?.capturedAt?.slice(5, 10) === birthday);

  // A dense grid filled column by column: each print takes the first free cell, a picked-out one
  // the first free 2 x 2.
  const taken = new Set<string>();
  const free = (c: number, r: number, w: number, h: number) => {
    if (r + h > ROWS) return false;
    for (let y = r; y < r + h; y++)
      for (let x = c; x < c + w; x++) if (taken.has(`${x},${y}`)) return false;
    return true;
  };
  const take = (c: number, r: number, w: number, h: number) => {
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) taken.add(`${x},${y}`);
  };
  const slot = (w: number, h: number) => {
    for (let c = 0; ; c++) for (let r = 0; r < ROWS; r++) if (free(c, r, w, h)) return { c, r };
  };

  const out = new Map<string, Placement>();
  const r = rng(0x5e7, `spread:${chapter.id}`);
  // Columns as a hand lays them: none quite the same width, each a little higher or lower.
  const colLeft: number[] = [0];
  const colDrop: number[] = [];
  const left = (c: number) => {
    while (colLeft.length <= c + 1) {
      const k = colLeft.length - 1;
      const cr = rng(k, `spread column:${chapter.id}`);
      colLeft.push((colLeft[k] as number) + CELL.width * cr.range(0.93, 1.09));
      colDrop[k] = cr.range(-46, 46);
    }
    return colLeft[c] as number;
  };
  const put = (
    n: Node,
    c: number,
    row: number,
    w: number,
    h: number,
    scale: number,
    tilt: number,
  ) => {
    const asset = n.kind === 'photo' ? assets.get(n.assetId) : undefined;
    const x0 = left(c);
    const x1 = left(c + w);
    const drop = ((colDrop[c] as number) + (colDrop[c + w - 1] as number)) / 2;
    out.set(n.id, {
      id: n.id,
      x: (x0 + x1) / 2 + r.range(-26, 26),
      y: (row + h / 2) * CELL.height + drop + r.range(-20, 20),
      base: baseSize(n, asset),
      scale,
      rotationDeg: r.range(-tilt, tilt),
    });
  };

  if (card) {
    take(0, 0, 3, 2);
    put(card, 0, 0, 3, 2, 1.9, 1.4);
  }
  let withNote: Placement | undefined;
  let anyBig: Placement | undefined;
  /** The column after the first picked-out print: the opening view reaches that far. */
  let firstBigEnd: number | undefined;
  for (const n of photos) {
    const big = picked(n);
    const [w, h] = big ? [2, 2] : [1, 1];
    const at = slot(w, h) as { c: number; r: number };
    take(at.c, at.r, w, h);
    put(n, at.c, at.r, w, h, big ? 2.05 : r.range(0.98, 1.14), big ? 1.6 : 3.2);
    const p = out.get(n.id);
    if (big && n.back?.note?.trim()) withNote ??= p;
    if (big) anyBig ??= p;
    if (big) firstBigEnd ??= at.c + w;
  }

  const opening: Bounds | null = unionBounds(
    [...out.values()]
      .filter((p) => p.x < left(Math.min(Math.max(firstBigEnd ?? 6, 5), 8)))
      .map(placementBounds),
  );
  if (!opening) return null;
  const picked1 = withNote ?? anyBig;
  const close = picked1 ? placementBounds(picked1) : opening;
  return {
    placements: out,
    chapter: fitPose(opening, STAGE, 0.9, 0, maxTiltDeg),
    closeup: fitPose(close, STAGE, 0.6, 0, maxTiltDeg),
  };
}
