/**
 * Photos stay where they lie on the PC, and the box gets what its story shows (docs/phases/phase-photos-stay.md). That
 * goes on behind everything else, and something is said of it only when they have to do something.
 */
import type { Project } from '@recherish/schema';
import { useCallback, useEffect, useRef } from 'react';
import type { CopiedIn } from '../app/keeper.ts';
import { keepNow, keepSoon } from '../app/keeping.ts';
import { useApp } from '../app/store.ts';
import { whatIsGone } from '../app/whatToSay.ts';

export function useKeeping(project: Project, busy: boolean, watching: boolean) {
  const copyAll = useApp((s) => s.copyAll);
  /** What was said of this box since it was opened: nobody is told the same thing after every change. */
  const said = useRef<CopiedIn>({ ended: 'done', nowhere: [] });
  const tell = useCallback((copied: CopiedIn) => {
    const { problem, setProblem } = useApp.getState();
    // Whoever reads something else just now hears of it after the next change.
    if (copied.ended === 'stopped' || problem) return;
    const words = whatIsGone(copied, said.current);
    said.current = copied;
    if (words) setProblem(words);
  }, []);
  useEffect(() => {
    if (busy) return;
    // Worked out before the story moves, not in the middle of it: the picture would stop for a moment.
    if (watching) keepNow(project.projectId);
    else keepSoon(project, copyAll, tell);
  }, [project, busy, watching, copyAll, tell]);
}
