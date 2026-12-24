/** What the builder and a person's own changes both need to know about the piles on the table. */
import { PRINT_LONG_EDGE, type Rng } from '@recherish/engine';
import type { Asset, Node, Project, Transform } from '@recherish/schema';

export const nodeId = (asset: Asset) => `n-${asset.id}`;

/** A print, by its name on the table, and the photo or movie on it. */
export interface Print {
  id: string;
  asset: Asset;
}

/**
 * The prints of these photos and movies. Each has one, `nodeId`. A movie can have more, each with a scene of
 * its own ("Another scene", `scenes.ts`): they stay together, as they lie, and are never counted as photos.
 */
export function printsOf(project: Project, assets: readonly Asset[]): Print[] {
  const movies = new Map<string, string[]>();
  for (const n of project.nodes) {
    if (n.kind === 'video') movies.set(n.assetId, [...(movies.get(n.assetId) ?? []), n.id]);
  }
  return assets.flatMap((asset) => {
    const own = nodeId(asset);
    const scenes = movies.get(asset.id) ?? [];
    return (scenes.includes(own) ? scenes : [own, ...scenes]).map((id) => ({ id, asset }));
  });
}

/** The photos and movies on these prints, each once. */
export const assetsOn = (prints: readonly Print[]): Asset[] => [
  ...new Set(prints.map((p) => p.asset)),
];

/** Room for one print in a chapter's pile. */
export const CELL_W = PRINT_LONG_EDGE * 1.02;
export const CELL_H = PRINT_LONG_EDGE * 0.86;
/** Between one row of piles and the next. */
export const ROW_GAP = 760;

// ---- Beside the story ------------------------------------------------------------------------------

/** Piles outside every chapter, so out of Watch: photos with no date, and photos left out. */
export const UNSURE = 'g-unsure';
export const LEFT_OUT = 'g-out';
export type Aside = typeof UNSURE | typeof LEFT_OUT;

const ASIDE: Record<Aside, { card: string; text: string }> = {
  [UNSURE]: { card: 'card-unsure', text: 'Not sure when' },
  [LEFT_OUT]: { card: 'card-out', text: 'Left out' },
};

/** Prints left out overlap, ten to a row. */
export const SLOT_W = PRINT_LONG_EDGE * 0.55;
const SLOT_H = PRINT_LONG_EDGE * 0.5;
const PER_ROW = 10;
/** From a pile's left edge to its first print: room for its card. */
export const ASIDE_INSET = 360;
/** From the last print of one of these piles to the first of the next. */
export const ASIDE_GAP = 840;

export function isAside(groupId: string): groupId is Aside {
  return groupId === UNSURE || groupId === LEFT_OUT;
}

/** Whether a print lies in "Left out", beside the story. */
export function isLeftOut(node: Node | undefined): boolean {
  return node !== undefined && node.kind !== 'note' && node.groupId === LEFT_OUT;
}

/** The word lying at the left of the pile. */
export function asideCard(pile: Aside): Node {
  return {
    id: ASIDE[pile].card,
    kind: 'note',
    style: 'note',
    text: ASIDE[pile].text,
    groupId: pile,
    transform: { x: -360, y: 0, scale: 1, rotationDeg: pile === UNSURE ? -1.5 : 1.2 },
    quarterTurns: 0,
  };
}

/** Where the nth print left out lies. */
export function asideSlot(k: number, r: Rng): Transform {
  return {
    x: (k % PER_ROW) * SLOT_W + r.range(-20, 20),
    y: Math.floor(k / PER_ROW) * SLOT_H + r.range(-20, 20),
    scale: 0.85,
    rotationDeg: r.range(-6, 6),
  };
}

// ---- Not sure when ---------------------------------------------------------------------------------

/** Room for one print in "Not sure when": they lie spread out, so each can be seen and sorted. */
const SPREAD_W = PRINT_LONG_EDGE * 0.92;
const SPREAD_H = PRINT_LONG_EDGE * 0.8;
/** Around prints that came together, with room above them for the slip of paper on them. */
const BUNDLE_GAP_X = PRINT_LONG_EDGE * 0.34;
const BUNDLE_GAP_Y = PRINT_LONG_EDGE * 0.46;

/** The whole pile is never narrower than this many: a few undated photos are one short row. */
const LEAST_ACROSS = 8;
/** Seen whole, with its card beside it, the pile is about the shape of the window. */
const PILE_ASPECT = 1.8;

const spreadAt = (x: number, y: number, r: Rng): Transform => ({
  x: x + r.range(-12, 12),
  y: y + r.range(-12, 12),
  scale: 0.85,
  rotationDeg: r.range(-4, 4),
});

/**
 * The photos nobody is sure about, spread out. Those that came together lie together, a little apart
 * from the others; then all the rest. In the order they lie, which is the order they are sorted in.
 */
export function spread(
  waiting: readonly Print[],
  r: Rng,
): { print: Print; transform: Transform }[] {
  const came = new Map<number, Print[]>();
  for (const p of waiting) {
    const { bundle } = p.asset;
    if (bundle !== undefined) came.set(bundle, [...(came.get(bundle) ?? []), p]);
  }
  // One by itself came with nobody.
  const bundles = [...came.values()].filter((b) => assetsOn(b).length > 1);
  const together = new Set(bundles.flat());
  const rest = waiting.filter((a) => !together.has(a));

  const shape = { cols: LEAST_ACROSS, off: Number.POSITIVE_INFINITY };
  const widest = LEAST_ACROSS + Math.sqrt(waiting.length) * 4;
  for (let cols = LEAST_ACROSS; cols <= widest; cols++) {
    const { wide, high } = rowsOf(bundles, rest, cols);
    const off = Math.abs(Math.log((wide + ASIDE_INSET) / high / PILE_ASPECT));
    if (off < shape.off - 1e-9) Object.assign(shape, { cols, off });
  }
  return rowsOf(bundles, rest, shape.cols).at.map(({ print, x, y }) => ({
    print,
    transform: spreadAt(x, y, r),
  }));
}

/** Bundles side by side in rows no wider than this many prints, and the rest in full rows under them. */
function rowsOf(bundles: readonly Print[][], rest: readonly Print[], cols: number) {
  const at: { print: Print; x: number; y: number }[] = [];
  let [left, top, tall, wide] = [0, 0, 0, 0];
  const lay = (block: readonly Print[], across: number) => {
    if (left > 0 && left + across * SPREAD_W > cols * SPREAD_W + BUNDLE_GAP_X) {
      [left, top, tall] = [0, top + tall + BUNDLE_GAP_Y, 0];
    }
    block.forEach((print, k) => {
      const y = top + Math.floor(k / across) * SPREAD_H;
      at.push({ print, x: left + (k % across) * SPREAD_W, y });
    });
    left += across * SPREAD_W;
    wide = Math.max(wide, left);
    left += BUNDLE_GAP_X;
    tall = Math.max(tall, Math.ceil(block.length / across) * SPREAD_H);
  };
  for (const b of bundles) lay(b, Math.min(cols, Math.ceil(Math.sqrt(b.length * 1.7))));
  if (rest.length) lay(rest, bundles.length ? Math.min(cols, rest.length) : cols);
  return { at, wide, high: top + tall };
}

/** The kth place to look for room in a pile beside the story, with this many prints in it. */
export function slotIn(pile: Aside, k: number, count: number, r: Rng): Transform {
  if (pile === LEFT_OUT) return asideSlot(k, r);
  const cols = Math.max(LEAST_ACROSS, Math.ceil(Math.sqrt(count * 1.5)));
  return spreadAt((k % cols) * SPREAD_W, Math.floor(k / cols) * SPREAD_H, r);
}

/** Whether a print lying here leaves no room for another one there, in a pile beside the story. */
export function inTheWay(pile: Aside, lying: Transform, slot: Transform): boolean {
  const [dx, dy] = [Math.abs(lying.x - slot.x), Math.abs(lying.y - slot.y)];
  if (pile === LEFT_OUT) return Math.hypot(dx, dy) <= PRINT_LONG_EDGE * 0.28;
  return dx < SPREAD_W * 0.75 && dy < SPREAD_H * 0.75;
}

/** The places in the pile that none of these prints lie on, one after another, without end. */
export function* asideSlots(taken: readonly Transform[], r: Rng): Generator<Transform, never> {
  for (let k = 0; ; k++) {
    const slot = asideSlot(k, r);
    const free = taken.every(
      (t) => Math.hypot(t.x - slot.x, t.y - slot.y) > PRINT_LONG_EDGE * 0.28,
    );
    if (free) yield slot;
  }
}

/** By their files' names. Two phones both have an IMG_0001: those go by what is in the files. */
export function byName(a: Asset, b: Asset): number {
  const names = (a.originalName ?? a.id).localeCompare(b.originalName ?? b.id, 'en', {
    numeric: true,
  });
  return names || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
