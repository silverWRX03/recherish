/**
 * Leaving out many at once: receipts, parking spots, twenty pictures of a whiteboard. "Mark several" on the one in the
 * hand puts it down, marked. Each one pressed after that is marked as well, or no longer, and the lot goes to "Left
 * out" in one move, which is one step for Undo.
 */
import { isLeftOut, LEFT_OUT, putAllIn } from '@recherish/autobuilder';
import type { Node, Project } from '@recherish/schema';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/store.ts';

interface Table {
  project: Project;
  putDown: () => void;
  slide: (what: { ids: readonly string[] }) => void;
}

const canGo = (n: Node | undefined) => n !== undefined && n.kind !== 'note' && !isLeftOut(n);

export function useMarking({ project, putDown, slide }: Table) {
  const commit = useApp((s) => s.commit);
  const [marks, setMarks] = useState<ReadonlySet<string> | null>(null);
  /** Undo may have taken one of them off the table, or left it out again. */
  const marked = useMemo(
    () => marks && new Set(project.nodes.flatMap((n) => (marks.has(n.id) && canGo(n) ? n.id : []))),
    [marks, project.nodes],
  );
  const now = useRef(marked);
  now.current = marked;

  const begin = useCallback(
    (nodeId: string) => {
      setMarks(new Set([nodeId]));
      putDown();
    },
    [putDown],
  );
  const end = useCallback(() => setMarks(null), []);

  /** These were pressed: marked, or no longer marked when all of them were. False when nothing is being marked. */
  const press = useCallback((nodeIds: readonly string[]): boolean => {
    const was = now.current;
    if (!was) return false;
    const nodes = useApp.getState().project?.nodes ?? [];
    const ids = nodeIds.filter((id) => canGo(nodes.find((n) => n.id === id)));
    const off = ids.every((id) => was.has(id));
    const next = new Set(was);
    for (const id of ids) {
      if (off) next.delete(id);
      else next.add(id);
    }
    setMarks(next);
    return true;
  }, []);

  const leaveOut = useCallback(() => {
    const p = useApp.getState().project;
    const ids = [...(now.current ?? [])];
    if (!p || !ids.length) return;
    slide({ ids });
    commit('Leave out', () => putAllIn(p, ids, LEFT_OUT));
    setMarks(null);
  }, [commit, slide]);

  return { marked, begin, end, press, leaveOut };
}
