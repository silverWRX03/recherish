/**
 * Keeping boxes: every change goes through here, is checked, and waits its turn. Where they are kept
 * is the keeper's business: a folder on the PC, or the browser's own storage (`keeper.ts`).
 */
import { type Project, parseProject } from '@recherish/schema';
import { isTauri } from '@tauri-apps/api/core';
import { fault } from './faults.ts';
import { inBrowser } from './inBrowser.ts';
import {
  type CopiedIn,
  type FoundMessage,
  KeepError,
  type Keeper,
  type Shelf,
  type ShownFile,
} from './keeper.ts';
import { onPC } from './onPC.ts';

export { type BoxSummary, type Shelf, troubleOf } from './keeper.ts';

/** In the app, boxes are folders on the PC. */
export const keptOnPC = isTauri();
const keeper: Keeper = keptOnPC ? onPC : inBrowser;

// What is done to a box happens one thing at a time, and the list of boxes waits for all of it, so it never reads
// half a save. No box waits for another one: that one's drive may be asleep.
const turns = new Map<string, Promise<unknown>>();

function inTurn<T>(id: string, work: () => Promise<T>): Promise<T> {
  const next = saved(id).then(work);
  const over: Promise<unknown> = next
    .catch(() => undefined)
    .then(() => {
      if (turns.get(id) === over) turns.delete(id);
    });
  turns.set(id, over);
  return next;
}

/** When every save of this box asked for so far is done, or has failed. */
const saved = (id: string): Promise<unknown> => turns.get(id) ?? Promise.resolve();

export async function listBoxes(): Promise<Shelf> {
  await Promise.all(turns.values());
  return keeper.list();
}

export async function loadBox(id: string): Promise<{ project: Project; earlier: boolean }> {
  await saved(id);
  const { text, earlier } = await keeper.open(id);
  const result = parseProject(JSON.parse(text));
  if (!result.ok) {
    const why = `box ${id} is not valid:\n${result.problems.join('\n')}`;
    throw result.newer ? new KeepError('newer', why) : new Error(why);
  }
  return { project: result.project, earlier };
}

export function makeBox(project: Project): Promise<void> {
  return inTurn(project.projectId, () => keeper.make(project.projectId, written(project)));
}

export function saveBox(project: Project): Promise<void> {
  return inTurn(project.projectId, () => keeper.save(project.projectId, written(project)));
}

/** Every save is validated first (invariant 4). A project that fails is never written. */
function written(project: Project): string {
  const stamped = { ...project, meta: { ...project.meta, updatedAt: new Date().toISOString() } };
  const result = parseProject(stamped);
  if (!result.ok) {
    fault('invalid', result.problems);
    throw new KeepError('failed', 'invalid project');
  }
  return `${JSON.stringify(result.project, null, 2)}\n`;
}

/**
 * Throws a box away: the box, the copies of photos and movies in it, and its small copies. The files
 * they were copied from are never touched. It goes to the Recycle Bin, or with `forGood` past it (a
 * browser has no bin). Waits its turn behind any save, and whoever lists the boxes waits for it.
 */
export const throwAway = (id: string, forGood: boolean): Promise<void> =>
  inTurn(id, () => keeper.throwAway(id, forGood));

/** Off the shelf goes a box that can't be reached and won't be. Nothing in it is touched. */
export const takeOff = (id: string): Promise<void> => inTurn(id, () => keeper.takeOff(id));

/**
 * The box is closed, all of it is saved, and nothing can be undone any more: messages that were replaced or
 * removed go. Whoever opens it again waits for this.
 */
export const boxClosed = (id: string): Promise<void> => inTurn(id, () => keeper.closed(id));

export async function messagesFound(id: string): Promise<FoundMessage[]> {
  await saved(id);
  return keeper.messagesFound(id);
}

/** As `Keeper.keepShown`, once what was changed last is saved: the box's own file says what is in it. */
export async function keepShown(id: string, shown: ShownFile[], all: boolean): Promise<CopiedIn> {
  await saved(id);
  return keeper.keepShown(id, shown, all);
}

export const {
  putOriginal,
  original,
  wholePhoto,
  movie,
  moviesSoon,
  strip,
  leaveStrip,
  sceneStill,
  sound,
  makeCopiesAgain,
  putSmallCopy,
  smallCopy,
  smallCopyData,
  speak,
  bringSound,
} = keeper;

/** Asks the browser to keep boxes even when space runs low. A folder on the PC needs no asking. */
export async function keepSafe(): Promise<void> {
  if (keptOnPC) return;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not available; the browser decides.
  }
}
