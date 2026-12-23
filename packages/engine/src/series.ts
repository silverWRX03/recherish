/**
 * Growing up in seconds (ST2): one photo for each birthday, one landing on the other, and at the end the first
 * and the last side by side. The builder finds them (`packages/autobuilder`) and marks them in the box; the
 * story reads them from here, always in the same order.
 */
import { type Node, type Project, takenAt } from '@recherish/schema';

/** `seriesId` of the photos that are the birthdays. */
export const BIRTHDAYS = 'birthdays';
/** `pairId` of the first and the last of them. */
export const THEN_AND_NOW = 'then-and-now';

/** The birthdays from the first to the last. None when the box has too few for it. */
export function birthdaysOf(project: Pick<Project, 'nodes' | 'assets'>): Node[] {
  const marked = project.nodes.filter((n) => n.seriesId === BIRTHDAYS);
  if (!marked.length) return [];
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const day = (n: Node) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    return (asset && takenAt(asset)) ?? '';
  };
  return marked
    .map((n) => ({ n, at: day(n) }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.n.id < b.n.id ? -1 : 1))
    .map(({ n }) => n);
}
