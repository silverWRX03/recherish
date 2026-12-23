/** A stack of photos that are nearly the same: moved as one, and fanned out to see them all. */
import { othersOf, under } from '@recherish/autobuilder';
import { type Placement, PRINT_LONG_EDGE } from '@recherish/engine';
import { type Project, takenAt } from '@recherish/schema';

/** A little air between the prints of a fan. */
const APART = PRINT_LONG_EDGE * 1.1;
/** The one on top is a little larger than the others, so it is seen which it is. */
const ON_TOP = 1.14;

/** The photos of a stack: the one on top, then the others as they were taken. Just the one for no stack. */
export function stackOf(project: Project, id: string): string[] {
  const top = under(project.nodes.find((n) => n.id === id)) ?? id;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const others = othersOf(project, top).map((n) => {
    const asset = assets.get(n.assetId);
    return { id: n.id, at: (asset && takenAt(asset)) ?? '', name: asset?.originalName ?? '' };
  });
  others.sort((a, b) => a.at.localeCompare(b.at) || a.name.localeCompare(b.name));
  return [top, ...others.map((o) => o.id)];
}

/** Fanned out around the place where the stack lies: in one row, or in more when there are many. */
export function fannedOut(
  ids: readonly string[],
  placed: ReadonlyMap<string, Placement>,
): Map<string, Placement> {
  const at = placed.get(ids[0] as string);
  if (!at) return new Map();
  const perRow = ids.length <= 5 ? ids.length : Math.ceil(Math.sqrt(ids.length * 1.8));
  const rows = Math.ceil(ids.length / perRow);
  const step = APART * at.scale;
  return new Map(
    ids.flatMap((id, k): [string, Placement][] => {
      const p = placed.get(id);
      if (!p) return [];
      const row = Math.floor(k / perRow);
      const inRow = Math.min(perRow, ids.length - row * perRow);
      return [
        [
          id,
          {
            ...p,
            x: at.x + ((k % perRow) - (inRow - 1) / 2) * step,
            y: at.y + (row - (rows - 1) / 2) * step,
            scale: at.scale * (k ? 1 : ON_TOP),
            // As laid down by hand, not in a grid.
            rotationDeg: k ? ((k * 47) % 5) - 2 : 0,
          },
        ],
      ];
    }),
  );
}

/** These prints, and whatever lies under them. */
export function withOthers(project: Project, ids: Iterable<string>): Set<string> {
  const all = new Set(ids);
  for (const n of project.nodes) if (all.has(under(n) ?? '')) all.add(n.id);
  return all;
}

/**
 * What lies under a print comes along when that one is moved. `was` is how they lay before; a stack that is
 * fanned out stays as it is.
 */
export function bringOthers(
  project: Project,
  was: ReadonlyMap<string, Placement>,
  now: Map<string, Placement>,
  fanned: ReadonlyMap<string, Placement>,
): void {
  for (const n of project.nodes) {
    const top = under(n);
    if (top === undefined || fanned.has(n.id)) continue;
    const [from, to, p] = [was.get(top), now.get(top), was.get(n.id)];
    if (!from || !to || !p || from === to) continue;
    now.set(n.id, {
      ...p,
      x: p.x + to.x - from.x,
      y: p.y + to.y - from.y,
      rotationDeg: p.rotationDeg + to.rotationDeg - from.rotationDeg,
    });
  }
}
