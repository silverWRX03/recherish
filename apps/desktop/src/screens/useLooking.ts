/**
 * A quick look through the photos with a moment of their own (Decided #53). One after another comes to the hand, large:
 * "Keep", and the next one comes; "Another", and a different one of the same time is there instead. Nobody has to do
 * it, and nobody has to finish: what was kept is remembered, and the next time it goes on with the others.
 */
import { keepShown, showAnother } from '@recherish/autobuilder';
import { type Placement, placements as placeAll } from '@recherish/engine';
import type { PhotoNode, Project } from '@recherish/schema';
import { toLookThrough } from '@recherish/themes';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../app/store.ts';

interface Hand {
  project: Project;
  turned: ReadonlySet<string>;
  pickUp: (nodeId: string, how: { at?: Placement | undefined; next?: boolean }) => void;
  putDown: () => void;
}

type Seen = PhotoNode['seen'];
/** Those still to come at a press, and what was known about the one in the hand. */
interface Before {
  ids: readonly string[];
  seen: Seen;
}

interface Looking {
  /** Those still to come, the first of them in the hand. */
  ids: readonly string[];
  /** What it was before each press, the last one first: Undo takes them back there. */
  before: readonly Before[];
  /** There is no other one of this time. */
  only: boolean;
}

export function useLooking({ project, turned, pickUp, putDown }: Hand) {
  const commit = useApp((s) => s.commit);
  const [looking, setLooking] = useState<Looking | null>(null);
  const now = looking?.ids[0];

  /** The first of these comes to the hand. */
  const take = useCallback(
    (ids: readonly string[], before: Looking['before'], next: boolean) => {
      const p = useApp.getState().project;
      const [id] = ids;
      if (!p || id === undefined) return putDown();
      pickUp(id, { at: placeAll(p).get(id), next });
      setLooking({ ids, before, only: false });
    },
    [pickUp, putDown],
  );

  // Put down in any other way: that was all.
  useEffect(() => {
    if (now !== undefined && !turned.has(now)) setLooking(null);
  }, [now, turned]);
  // What was said about the one before is taken back by Undo: there it is again.
  useEffect(() => {
    const [last, ...rest] = looking?.before ?? [];
    if (last && seenOf(project, last.ids[0]) === last.seen) take(last.ids, rest, true);
  }, [project, looking, take]);

  const begin = useCallback(() => {
    const p = useApp.getState().project;
    if (!p) return;
    const ids = toLookThrough(p);
    if (ids.length) take(ids, [], false);
    else useApp.getState().setProblem('You wrote on all of these, or picked them.');
  }, [take]);

  const keep = useCallback(() => {
    const p = useApp.getState().project;
    if (!p || !looking || now === undefined) return;
    const next = keepShown(p, now);
    commit('Keep', () => next);
    // Kept already, nothing is said about it now, and there is nothing to take back.
    const last = next === p ? [] : [{ ids: looking.ids, seen: seenOf(p, now) }];
    take(looking.ids.slice(1), [...last, ...looking.before], true);
  }, [commit, looking, now, take]);

  const another = useCallback(() => {
    const p = useApp.getState().project;
    if (!p || !looking || now === undefined) return;
    const other = showAnother(p, now);
    if (!other) return setLooking({ ...looking, only: true });
    commit('Another', () => other.project);
    const last = { ids: looking.ids, seen: seenOf(p, now) };
    take([other.nodeId, ...looking.ids.slice(1)], [last, ...looking.before], true);
  }, [commit, looking, now, take]);

  return { on: looking !== null, only: looking?.only === true, begin, keep, another };
}

function seenOf(project: Project, id: string | undefined): Seen {
  const node = project.nodes.find((n) => n.id === id);
  return node && node.kind !== 'note' ? node.seen : undefined;
}
