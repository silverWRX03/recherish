/**
 * A photo that is left out and put back again. Out of the story it has no stop, and the story is told from its stops
 * alone: so what it had is written on the print itself while it is out, and it has the same again once it is back.
 */
import type { Node, Project } from '@recherish/schema';
import { asked } from './choose.ts';
import { isLeftOut } from './piles.ts';
import { under } from './stacks.ts';

export interface OutAndBack {
  /** The box with that written on whatever has just gone out, and nothing of it any more on what is back. */
  project: Project;
  /** Those that have just come back, and had a stop. */
  back: ReadonlySet<string>;
  /** Those of them that somebody had seen with a moment of their own. */
  seen: ReadonlySet<string>;
}

/** `project`: the prints lie where they are to lie now, and its stops are still those from before. */
export function outAndBack(project: Project): OutAndBack {
  const { stops, told } = project.camera;
  const stopAt = new Map(
    stops.flatMap((s) => (s.target.kind === 'node' ? [[s.target.nodeId, s]] : [])),
  );
  const inStory = new Set(project.chapters.map((c) => c.groupId));
  // What somebody saw says something only of the look they saw it in.
  const saw = told?.look === project.theme.themeId ? new Set(told.moments) : undefined;
  const back = new Set<string>();
  const seen = new Set<string>();
  let changed = false;
  const nodes = project.nodes.map((n): Node => {
    if (n.kind === 'note') return n;
    if (isLeftOut(n)) {
      const stop = stopAt.get(n.id);
      // What was asked for it is on its back, or it is picked: it comes back with that, and goes with it.
      if (!stop || (stop.asked && asked(n))) return n;
      changed = true;
      return { ...n, hadStop: stop.asked === true || saw === undefined || saw.has(n.id) };
    }
    if (n.hadStop === undefined || !inStory.has(n.groupId)) return n;
    const { hadStop, ...rest } = n;
    if (under(n) === undefined) {
      back.add(n.id);
      if (hadStop) seen.add(n.id);
    }
    changed = true;
    return rest;
  });
  return { project: changed ? { ...project, nodes } : project, back, seen };
}
