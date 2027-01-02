/** Where the camera looks from to see something on the table, and what lies under a point of it. */
import {
  type Bounds,
  fromPicture,
  lensFor,
  type Placement,
  placementBounds,
  placements,
  printPose,
  type Size,
  toPicture,
  unionBounds,
} from '@recherish/engine';
import type { Pose, Project } from '@recherish/schema';

/** The whole table, a little air around it. */
export function wholeTable(placed: ReadonlyMap<string, Placement>, vp: Size): Pose {
  return inView([...placed.values()], vp) ?? { x: 0, y: 0, zoom: 1, rotationDeg: 0 };
}

/** What stays free at the top: the bar, and in a narrow window the box's name under it. */
const BAR = 84;
const topOf = (vp: Size) => (vp.width <= 1420 ? 122 : BAR);
/** Where the longest name begins there, from the left (`.box-name`, with its levels where they have room), and a little air before it. */
const nameFrom = (vp: Size) => vp.width - (vp.width <= 900 ? vp.width * 0.36 : 620) - 18 - 6;
/** And at the bottom: the row of names, and with something to sort in the hand, the words above it. */
const ROW = 84;
const ROW_AND_WORDS = 138;

/**
 * The view that shows all of these prints as large as they go, between the bar at the top and the
 * names along the bottom. Fitted to the prints themselves as the lens sees them: where a corner of
 * the table is empty, or the far side looks smaller, the rest comes closer. `slips` lie on them.
 */
export function inView(
  prints: readonly Placement[],
  vp: Size,
  { words = false, slips = [] }: { words?: boolean; slips?: readonly Bounds[] } = {},
): Pose | null {
  const all = prints.length ? [...prints.map(placementBounds), ...slips] : [];
  const b = unionBounds(all);
  if (!b) return null;
  const top = topOf(vp);
  const bottom = words ? ROW_AND_WORDS : ROW;
  const wide = vp.width * 0.91;
  const high = Math.max(vp.height - top - bottom, vp.height * 0.4);
  const corners = all.flatMap((q) => [
    [q.minX, q.minY],
    [q.maxX, q.minY],
    [q.minX, q.maxY],
    [q.maxX, q.maxY],
  ]) as [number, number][];
  let pose: Pose = {
    x: (b.minX + b.maxX) / 2,
    y: (b.minY + b.maxY) / 2,
    zoom: Math.min(wide / (b.maxX - b.minX), high / (b.maxY - b.minY)),
    rotationDeg: 0,
  };
  // How far the lens leans depends on the zoom, and the zoom on how it leans: refit until it sits.
  for (let i = 0; i < 8; i++) {
    const lens = lensFor(pose.zoom, vp.height);
    const seen = corners.map(([x, y]) => toPicture(pose, pose.zoom, lens, x, y));
    const xs = seen.map((q) => q.x);
    const ys = seen.map((q) => q.y);
    const [x0, x1, y0, y1] = [least(xs), most(xs), least(ys), most(ys)];
    const k = Math.min(wide / (x1 - x0), high / (y1 - y0));
    const mid = fromPicture(
      pose,
      pose.zoom,
      lens,
      (x0 + x1) / 2,
      (y0 + y1) / 2 - (top - bottom) / 2 / k,
    );
    pose = { ...pose, x: mid.x, y: mid.y, zoom: pose.zoom * k };
  }
  return pose;
}

const least = (n: readonly number[]) => n.reduce((a, b) => Math.min(a, b));
const most = (n: readonly number[]) => n.reduce((a, b) => Math.max(a, b));

/** A print held up to look at, with room under it for what can be done with it. */
export function inHand(p: Placement, vp: Size): Pose {
  const pose = printPose(p, { width: vp.width, height: vp.height * 0.9 });
  return { ...pose, y: pose.y - (vp.height * 0.02) / pose.zoom };
}

/** A print held up to be sorted: a little smaller, so the row of parts stays in sight under it. */
export function toSort(p: Placement, vp: Size): Pose {
  const under = (top: number) => {
    const high = Math.max(vp.height - top - ROW_AND_WORDS, vp.height * 0.4);
    const zoom = Math.min(
      (high * 0.97) / (p.base.height * p.scale),
      (vp.width * 0.8) / (p.base.width * p.scale),
    );
    const down = top + high / 2 - vp.height / 2;
    return { x: p.x, y: p.y - down / zoom, zoom, rotationDeg: p.rotationDeg };
  };
  // A phone's picture is narrow enough to stand beside the box's name, and small enough to need the room.
  const beside = under(BAR);
  const right = vp.width / 2 + (p.base.width * p.scale * beside.zoom) / 2;
  return right <= nameFrom(vp) ? beside : under(topOf(vp));
}

/** What a strip takes at the bottom of the window, with the words under it. */
const STRIP = 262;

/** A home movie held up while its scene is chosen, over its strip. */
export function overStrip(p: Placement, vp: Size): Pose {
  const top = topOf(vp);
  const high = Math.max(vp.height - top - STRIP, vp.height * 0.3);
  const zoom = Math.min(
    (high * 0.97) / (p.base.height * p.scale),
    (vp.width * 0.8) / (p.base.width * p.scale),
  );
  const down = top + high / 2 - vp.height / 2;
  return { x: p.x, y: p.y - down / zoom, zoom, rotationDeg: p.rotationDeg };
}

export function samePose(a: Pose, b: Pose): boolean {
  return (
    Math.abs(a.zoom / b.zoom - 1) < 0.02 &&
    Math.hypot(a.x - b.x, a.y - b.y) * b.zoom < 12 &&
    Math.abs(a.rotationDeg - b.rotationDeg) < 0.1
  );
}

/** Whether the middle of a print can be seen from here, clear of the edges. */
export function sees(camera: Pose, vp: Size, p: Placement): boolean {
  const at = toPicture(camera, camera.zoom, lensFor(camera.zoom, vp.height), p.x, p.y);
  return (
    Math.abs(at.x) < vp.width / 2 - 20 &&
    at.y > topOf(vp) - vp.height / 2 &&
    at.y < vp.height / 2 - ROW / 2
  );
}

// ---- What lies where -------------------------------------------------------------------------------

export interface Lying {
  id: string;
  groupId: string;
  card: boolean;
  x: number;
  y: number;
  bounds: Bounds;
}

/** Everything on the table, to find what is under a hand. */
export function lyingOn(project: Project): Lying[] {
  const placed = placements(project);
  return project.nodes.flatMap((n) => {
    const p = placed.get(n.id);
    const { id, groupId, kind } = n;
    return p
      ? [{ id, groupId, card: kind === 'note', x: p.x, y: p.y, bounds: placementBounds(p) }]
      : [];
  });
}

/**
 * The pile a print was dropped on: the chapter pile (or a pile beside the story) whose prints or
 * card lie under the drop, nearest first, and whether it was the card.
 */
export function pileUnder(
  lying: readonly Lying[],
  nodeId: string,
  at: { x: number; y: number },
): { groupId: string; onCard: boolean } | undefined {
  const card = lying.find((q) => q.card && within(q.bounds, at, 0));
  if (card) return { groupId: card.groupId, onCard: true };
  const piles = new Map<string, Lying[]>();
  for (const q of lying) {
    if (q.id !== nodeId) piles.set(q.groupId, [...(piles.get(q.groupId) ?? []), q]);
  }
  let best: { groupId: string; d: number } | undefined;
  for (const [groupId, all] of piles) {
    const b = unionBounds(all.map((q) => q.bounds));
    if (!b || !within(b, at, 60)) continue;
    const d = Math.min(...all.map((q) => Math.hypot(q.x - at.x, q.y - at.y)));
    if (!best || d < best.d) best = { groupId, d };
  }
  return best && { groupId: best.groupId, onCard: false };
}

/**
 * The pile really under the hand: on one of its prints, or on its card. For a card or a bundle, which
 * take many with them, near is not enough.
 */
export function pileTouched(
  lying: readonly Lying[],
  from: string,
  at: { x: number; y: number },
): string | undefined {
  const under = lying.filter((q) => q.groupId !== from && within(q.bounds, at, 0));
  return (under.find((q) => q.card) ?? under[0])?.groupId;
}

function within(b: Bounds, at: { x: number; y: number }, pad: number): boolean {
  return (
    at.x >= b.minX - pad && at.x <= b.maxX + pad && at.y >= b.minY - pad && at.y <= b.maxY + pad
  );
}
