/**
 * Undated photos that came together (from one folder, or scanned in one sitting), while they wait in
 * "Not sure when". A slip of paper lies on each bundle: take hold of it and they all come along.
 * Nothing about it is kept in the box but which photos came together.
 */
import { UNSURE, under } from '@recherish/autobuilder';
import { type Bounds, type Placement, PRINT_LONG_EDGE, placements, rng } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import type { Slip } from '@recherish/table';

/** Something being dragged, and how far it has come on the table. */
export interface Drag {
  id: string;
  dx: number;
  dy: number;
}

export interface Bundle {
  /** The slip's own name on the table, as every print has one. */
  id: string;
  nodeIds: readonly string[];
  /** Where the slip lies: under the top edge of the first of them. */
  at: { x: number; y: number };
}

/** The bundles still waiting. One print left by itself is no bundle any more. */
export function bundlesOf(project: Project): Bundle[] {
  const came = new Map(project.assets.map((a) => [a.id, a.bundle]));
  const waiting = new Map<number, string[]>();
  for (const n of project.nodes) {
    if (n.kind === 'note' || n.groupId !== UNSURE || under(n) !== undefined) continue;
    const bundle = came.get(n.assetId);
    if (bundle !== undefined) waiting.set(bundle, [...(waiting.get(bundle) ?? []), n.id]);
  }
  if (!waiting.size) return [];
  const placed = placements(project);
  const shows = new Map(project.nodes.map((n) => [n.id, n.kind === 'note' ? n.id : n.assetId]));
  return [...waiting].flatMap(([bundle, nodeIds]) => {
    // Two scenes of one movie are one thing that came.
    if (new Set(nodeIds.map((id) => shows.get(id))).size < 2) return [];
    // The first as a page is read: from the top left.
    const first = nodeIds
      .map((id) => placed.get(id) as Placement)
      .reduce((a, b) => (b.x + b.y * 2 < a.x + a.y * 2 ? b : a));
    const [w, h] = [first.base.width * first.scale, first.base.height * first.scale];
    return [
      { id: `slip-${bundle}`, nodeIds, at: { x: first.x - w * 0.12, y: first.y - h / 2 - 8 } },
    ];
  });
}

/** The room the slips take, as large as they get: a view of the pile keeps them in sight. */
export function slipRoom(bundles: readonly Bundle[]): Bounds[] {
  return bundles.map(({ at }) => ({
    minX: at.x - 150,
    maxX: at.x + 150,
    minY: at.y - 130,
    maxY: at.y,
  }));
}

/** The slips of paper. The one in the hand is where the hand has taken it. */
export function slipsOn(bundles: readonly Bundle[], drag: Drag | null, seed: number): Slip[] {
  return bundles.map(({ id, nodeIds, at }) => {
    const [dx, dy] = drag?.id === id ? [drag.dx, drag.dy] : [0, 0];
    return {
      id,
      nodeIds,
      text: 'Together',
      x: at.x + dx,
      y: at.y + dy,
      rotationDeg: rng(seed, id).range(-3, 2),
    };
  });
}

/**
 * A bundle in the hand: gathered into a small loose stack with the slip across its lower edge, so the
 * photos are still in sight when it is held over the names at the bottom of the window.
 */
export function gathered(
  { nodeIds, at }: Bundle,
  placed: ReadonlyMap<string, Placement>,
  by: { dx: number; dy: number },
  seed: number,
): Placement[] {
  return nodeIds.flatMap((id) => {
    const p = placed.get(id);
    if (!p) return [];
    const r = rng(seed, `in hand:${id}`);
    return [
      {
        ...p,
        x: at.x + by.dx + r.range(-22, 22),
        y: at.y + by.dy - PRINT_LONG_EDGE * 0.4 + r.range(-20, 20),
        rotationDeg: r.range(-7, 7),
      },
    ];
  });
}
