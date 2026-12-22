/** Parts that are gone from the table: their whole pile was put in another one. */
import type { Chapter, Project } from '@recherish/schema';

/** The project without these parts: no card, no pill, no name. The others keep their order. */
export function withoutParts(project: Project, gone: (part: Chapter) => boolean): Project {
  const away = project.chapters.filter(gone);
  if (!away.length) return project;
  const groups = new Set(away.map((c) => c.groupId));
  const left = project.chapters.filter((c) => !away.includes(c)).sort((a, b) => a.order - b.order);
  return {
    ...project,
    chapters: left.map((c, order) => (c.order === order ? c : { ...c, order })),
    groups: project.groups.filter((g) => !groups.has(g.id)),
    nodes: project.nodes.filter((n) => !groups.has(n.groupId)),
  };
}

/**
 * The builder makes a part for every stretch of dates. When everything in one was put in other piles by
 * hand, and its card was taken away with it, the card doesn't come back with nothing beside it.
 */
export function withoutGhosts(project: Project, before: ReadonlyMap<string, Chapter>): Project {
  const full = new Set(project.nodes.filter((n) => n.kind !== 'note').map((n) => n.groupId));
  return withoutParts(project, (c) => !full.has(c.groupId) && !before.has(c.id));
}
