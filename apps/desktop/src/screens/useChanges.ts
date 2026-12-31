/**
 * What can be changed while somebody watches (docs/phases/phase-look-over.md, step 2): the photo the story is paused at
 * is left out, or another one of its time comes in its place, and Undo takes that back. Nothing is deleted: it lies with
 * the others in "Left out", on the table.
 */
import { leaveOut, otherOf, showAnother } from '@recherish/autobuilder';
import type { Change, Played } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { asWatched } from '@recherish/themes';
import { useCallback, useRef } from 'react';
import { useApp } from '../app/store.ts';

/** A change made here, as the box has it, and the print it was about. */
interface Made {
  step: unknown;
  nodeId: string;
}

export function useChanges(
  project: Project,
  played: Played,
): (nodeId: string | undefined) => readonly Change[] {
  const commit = useApp((s) => s.commit);
  const undo = useApp((s) => s.undo);
  const past = useApp((s) => s.past);
  const made = useRef<Made[]>([]);

  return useCallback(
    (nodeId) => {
      const does = (label: string, id: string, how: (p: Project) => Project) => {
        // Whatever else they have just seen stays as it is.
        commit(label, () => how(asWatched(project, played.keepsake)));
        made.current.push({ step: useApp.getState().past.at(-1), nodeId: id });
      };
      const node = project.nodes.find((n) => n.id === nodeId);
      const print = node && node.kind !== 'note' ? node.id : undefined;
      const other = print === undefined ? undefined : otherOf(project, print);
      // Something changed elsewhere since, such as a voice, is not for this Undo.
      const last = made.current.at(-1);
      const mine = last !== undefined && last.step === past.at(-1);
      const all: Change[] = [];
      if (mine)
        all.push({
          label: 'Undo',
          key: 'Ctrl+Z',
          make: () => {
            made.current.pop();
            undo();
            return last.nodeId;
          },
        });
      if (print) {
        // "Leave out" is always in the same place, so that somebody can go through many with it.
        all.push({
          label: 'Another',
          off: !other,
          gone: print,
          make: () => {
            does('Another', print, (p) => showAnother(p, print)?.project ?? p);
            return other?.id;
          },
        });
        all.push({
          label: 'Leave out',
          key: 'Delete',
          // Without the very last one there would be nothing to watch.
          off: played.timeline.segments.filter((s) => s.kind === 'hold' && s.nodeId).length < 2,
          gone: print,
          make: () => {
            does('Leave out', print, (p) => leaveOut(p, print));
            return undefined;
          },
        });
      }
      return all;
    },
    [project, played, past, commit, undo],
  );
}
