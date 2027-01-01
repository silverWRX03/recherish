/**
 * What can be changed while somebody watches (docs/phases/phase-look-over.md, steps 2 and 3): the photo the story is
 * paused at is left out, or another one of its time comes in its place, a home movie is shortened, and Undo takes that
 * back. Nothing is deleted: what is left out lies with the others in "Left out", on the table, and a video's file stays
 * as long as it is.
 */
import { chooseScene, leaveOut, otherOf, showAnother, soundOff } from '@recherish/autobuilder';
import type { Change, Played } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { asWatched } from '@recherish/themes';
import { useCallback, useRef, useState } from 'react';
import { useApp } from '../app/store.ts';
import type { MovieNode } from './SceneStrip.tsx';
import type { Shortened } from './Shorten.tsx';
import { canChoose } from './useScenes.tsx';

/** A change made here, as the box has it, and the print it was about. */
interface Made {
  step: unknown;
  nodeId: string;
}

/**
 * A home movie that is being shortened, and what to do once somebody knows how. `leaving`: the window is about to close
 * or is out of sight. The box has it at once then, nobody waits for the show to be told anew, and the sheet stays.
 */
export interface Shortening {
  node: MovieNode;
  onDone: (how: Shortened, leaving?: boolean) => void;
}

export function useChanges(
  project: Project,
  played: Played,
): {
  changes: (nodeId: string | undefined) => readonly Change[];
  shortening: Shortening | null;
} {
  const commit = useApp((s) => s.commit);
  const undo = useApp((s) => s.undo);
  const past = useApp((s) => s.past);
  const made = useRef<Made[]>([]);
  const [shortening, setShortening] = useState<Shortening | null>(null);

  const changes = useCallback(
    (nodeId: string | undefined): readonly Change[] => {
      const does = (label: string, id: string, how: (p: Project) => Project) => {
        const box = useApp.getState().project ?? project;
        // Whatever else they have just seen stays as it is.
        commit(label, () => how(asWatched(box, played.keepsake)));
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
      if (node?.kind === 'video' && canChoose(project, node)) {
        const { id } = node;
        const shorten = ({ videoPart, silent }: Shortened) => {
          does('Shorten', id, (p) => {
            const was = p.nodes.find((n) => n.id === id);
            const same = was?.kind !== 'video' || silent === (was.silent === true);
            return chooseScene(same ? p : soundOff(p, id), id, videoPart);
          });
          return id;
        };
        all.push({
          label: 'Shorten',
          make: () => undefined,
          ask: (go) => {
            let has: Shortened = { videoPart: node.videoPart, silent: node.silent === true };
            setShortening({
              node,
              onDone: (how, leaving = false) => {
                if (!leaving) setShortening(null);
                const same =
                  how.silent === has.silent &&
                  how.videoPart?.startSec === has.videoPart?.startSec &&
                  how.videoPart?.endSec === has.videoPart?.endSec;
                if (same) return;
                has = how;
                if (leaving) shorten(how);
                else go(() => shorten(how));
              },
            });
          },
        });
      }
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
  return { changes, shortening };
}
