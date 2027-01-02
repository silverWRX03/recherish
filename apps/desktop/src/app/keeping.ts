/**
 * Has what the story shows copied into its box (docs/phases/phase-photos-stay.md, Decided #62). Photos and movies stay
 * where they lie on the PC until then. It is done behind everything else, and nobody waits for it.
 */
import { moviePart, storyOnly } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { notShown, themeFor, withAMoment } from '@recherish/themes';
import type { CopiedIn, ShownFile } from './keeper.ts';
import { keepShown, keptOnPC } from './storage.ts';

/** So long nothing may have changed: what a story shows is worked out anew each time. */
const QUIET_MS = 5000;

/**
 * Everything in the keepsake, in its order: photos with a moment of their own, those that only lie beside the line, and
 * those inside its drawings. A movie that is there with two scenes is named for each. One that only lies beside the line
 * never plays: a box with hundreds of movies would hold gigabytes that nobody sees.
 */
export function shownIn(project: Project): ShownFile[] {
  const files = new Map(project.assets.map((a) => [a.id, a]));
  const left = notShown(project);
  const plays = withAMoment(project);
  const { motion } = themeFor(project.theme.themeId);
  const shown: ShownFile[] = [];
  for (const node of storyOnly(project).nodes) {
    if (node.kind === 'note' || left.has(node.id)) continue;
    const asset = files.get(node.assetId);
    const name = asset?.path.split('/').at(-1);
    if (!asset || !name) continue;
    if (node.kind === 'photo') shown.push({ name });
    else if (plays.has(node.id) || node.videoPart)
      shown.push({ name, part: moviePart(node, asset, motion.moviePart) });
    else shown.push({ name, still: true });
  }
  return shown;
}

interface Waiting {
  project: Project;
  all: boolean;
  tell: ((copied: CopiedIn) => void) | undefined;
  timer: ReturnType<typeof setTimeout>;
}

/** The box as it was told last, for each that hasn't been quiet long enough. */
const waiting = new Map<string, Waiting>();

/**
 * To be told whenever a box was opened or changed. Once it has been left alone for a while, what its story shows is
 * copied in, or with `all` ("Copy every photo in") everything. `tell` hears what came of it, if it wasn't asked for
 * again before that.
 */
export function keepSoon(project: Project, all = false, tell?: (copied: CopiedIn) => void) {
  if (!keptOnPC) return;
  const id = project.projectId;
  clearTimeout(waiting.get(id)?.timer);
  const timer = setTimeout(() => keepNow(id), QUIET_MS);
  waiting.set(id, { project, all, tell, timer });
}

/** The box is closed: what still waits is begun at once. It goes on while another box is open. */
export function keepNow(id: string) {
  const next = waiting.get(id);
  if (!next) return;
  clearTimeout(next.timer);
  waiting.delete(id);
  const { project, all, tell } = next;
  // That it can't be done costs nobody anything now: all of it still plays from where it lies.
  keepShown(id, shownIn(project), all).then(tell, (err) =>
    console.warn('not everything could be copied in', err),
  );
}

/** The box is thrown away. */
export function keepNoMore(id: string) {
  clearTimeout(waiting.get(id)?.timer);
  waiting.delete(id);
}
