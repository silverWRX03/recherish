/**
 * The last change to each box, until it is on the disk. One that couldn't be saved waits here and is
 * tried again by itself: a virus checker holds the file for a moment, or the drive is away. Only the
 * newest state of a box is ever written, one at a time, so an older one can never land on top of it.
 */
import type { Project } from '@recherish/schema';
import { fault } from './faults.ts';
import { type Trouble, troubleOf } from './keeper.ts';

/** Quietly, a moment after each change. */
const SOON_MS = 600;
/** After it failed: soon, then slower, for as long as it takes. */
const AGAIN_MS = [2_000, 4_000, 8_000, 15_000, 30_000];
/** Between two tries when they are leaving, and there isn't much time. */
const LEAVING_MS = 300;

interface Waiting {
  project: Project;
  /** They changed something. Opening a box saves it too, and nobody misses that. */
  changed: boolean;
  /** What went wrong the last time, and with which state of the box. */
  failed?: { why: Trouble; project: Project };
  tries: number;
  timer?: ReturnType<typeof setTimeout>;
  going?: Promise<void> | undefined;
}

export interface Tells {
  /** Once for each change, however often it is tried. */
  failed(why: Trouble, project: Project): void;
  /** `after`: it had failed before. */
  saved(after: boolean): void;
}

export function lastChanges(save: (project: Project) => Promise<void>, tells: Tells) {
  const waiting = new Map<string, Waiting>();

  /** The box as it is now. It is saved in a moment. */
  function keep(project: Project, changed: boolean): void {
    const id = project.projectId;
    const w = waiting.get(id) ?? { project, changed, tries: 0 };
    w.project = project;
    w.changed ||= changed;
    waiting.set(id, w);
    later(id, w, SOON_MS);
  }

  function later(id: string, w: Waiting, ms: number): void {
    clearTimeout(w.timer);
    w.timer = setTimeout(() => void write(id), ms);
  }

  /** Saves what waits of this box now. It never fails: what couldn't be saved goes on waiting. */
  function write(id: string): Promise<void> {
    const w = waiting.get(id);
    if (!w) return Promise.resolve();
    clearTimeout(w.timer);
    w.going ??= untilNewest(id, w).finally(() => {
      w.going = undefined;
    });
    return w.going;
  }

  async function untilNewest(id: string, w: Waiting): Promise<void> {
    for (;;) {
      const { project } = w;
      try {
        await save(project);
      } catch (err) {
        fault('save', err);
        // Thrown away meanwhile.
        if (waiting.get(id) !== w) return;
        const why = troubleOf(err);
        const told = w.failed?.project === project;
        w.failed = { why, project };
        if (w.project !== project) later(id, w, SOON_MS);
        // A box from a newer Recherish stays as it is on the disk.
        else if (why !== 'newer') {
          later(id, w, AGAIN_MS[Math.min(w.tries++, AGAIN_MS.length - 1)] as number);
        }
        if (!told) tells.failed(why, project);
        return;
      }
      if (waiting.get(id) !== w) return;
      // Changed while it was being written: once more.
      if (w.project !== project) continue;
      clearTimeout(w.timer);
      waiting.delete(id);
      tells.saved(w.failed !== undefined);
      return;
    }
  }

  const lost = () => [...waiting.values()].filter((w) => w.changed);

  /**
   * They are leaving: everything is saved now, and what fails is tried again and again for `ms`. False
   * when a change of theirs still isn't saved.
   */
  async function saveAll(ms = 0): Promise<boolean> {
    const until = Date.now() + ms;
    for (;;) {
      await Promise.all([...waiting.keys()].map(write));
      const left = lost();
      if (!left.length) return true;
      const hopeless = left.every((w) => w.failed?.why === 'newer');
      if (hopeless || Date.now() + LEAVING_MS > until) return false;
      await new Promise((rested) => setTimeout(rested, LEAVING_MS));
    }
  }

  /** Nothing of this box is to be written any more. Says whether a change of theirs goes with it. */
  function forget(id: string): boolean {
    const w = waiting.get(id);
    clearTimeout(w?.timer);
    waiting.delete(id);
    return w?.changed ?? false;
  }

  return {
    keep,
    write,
    saveAll,
    forget,
    /** The box as they left it, when the disk doesn't have that yet. */
    newest(id: string): Project | undefined {
      const w = waiting.get(id);
      return w?.failed?.why === 'newer' ? undefined : w?.project;
    },
    /** Why a change of theirs isn't saved. Null when all of them are, or none has failed yet. */
    trouble: (): Trouble | null => lost().find((w) => w.failed)?.failed?.why ?? null,
    /** Whether a change of theirs still waits. */
    waits: (): boolean => lost().length > 0,
    /** The same of one box. */
    waitsFor: (id: string): boolean => waiting.get(id)?.changed ?? false,
  };
}
