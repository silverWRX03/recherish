/**
 * App state. The open box is one immutable project; every change is one step that Undo can take
 * back (stored as immer patches, so 500 prints don't mean 500 copies).
 */

import type { Lid } from '@recherish/autobuilder';
import { createProject, type Project } from '@recherish/schema';
import { type Light, SAVE_NOW } from '@recherish/table';
import { lookFor } from '@recherish/themes';
import { applyPatches, type Draft, enablePatches, type Patch, produceWithPatches } from 'immer';
import { create } from 'zustand';
import { bringIn } from './fromPC.ts';
import { allSaved } from './onPC.ts';
import {
  type BoxSummary,
  keepSafe,
  keptOnPC,
  listBoxes,
  loadBox,
  makeBox,
  saveBox,
  saved,
  throwAway,
  troubleOf,
} from './storage.ts';

enablePatches();

declare global {
  interface Window {
    __recherishClosing?: () => void;
  }
}

interface Step {
  label: string;
  /** Steps with the same key in a row become one (typing a note is one step, not one per pause). */
  mergeKey?: string;
  redo: Patch[];
  undo: Patch[];
}

interface AppState {
  screen: 'boxes' | 'table';
  light: Light;
  boxes: BoxSummary[];
  /** A box is being copied onto the shelf. */
  bringing: boolean;
  project: Project | null;
  past: Step[];
  future: Step[];
  problem: string | null;
  refreshBoxes(): Promise<void>;
  newBox(lid: Lid): Promise<Project>;
  openBox(id: string): Promise<void>;
  /** Copies box folders dropped on the shelf onto it, and opens one that came alone (S8). */
  bringIn(held: number): Promise<void>;
  closeBox(): Promise<void>;
  /**
   * Throws the open box away, once the person has said so: into the Recycle Bin, or with `forGood`
   * past it. False when the bin can't take it, and they have to be asked again.
   */
  throwAwayBox(forGood: boolean): Promise<boolean>;
  commit(
    label: string,
    recipe: (draft: Draft<Project>) => Project | undefined,
    mergeKey?: string,
  ): void;
  undo(): void;
  redo(): void;
  setLight(light: Light): void;
  setProblem(text: string | null): void;
}

const LIGHT_KEY = 'recherish.light';
let listing = 0;
/** Said once, not every time they come back to the boxes. */
let unreadableBefore = 0;
let awayBefore = false;
const HISTORY_LIMIT = 200;

export const useApp = create<AppState>((set, get) => ({
  screen: 'boxes',
  light: (localStorage.getItem(LIGHT_KEY) as Light | null) ?? 'day',
  boxes: [],
  bringing: false,
  project: null,
  past: [],
  future: [],
  problem: null,

  async refreshBoxes() {
    const ask = ++listing;
    const { boxes, unreadable, away } = await listBoxes();
    if (ask !== listing) return;
    set({ boxes });
    if (away && !awayBefore) {
      get().setProblem('The drive with your boxes isn’t here.');
    } else if (unreadable > unreadableBefore) {
      get().setProblem(
        unreadable === 1
          ? 'One box can’t be opened just now.'
          : 'Some boxes can’t be opened just now.',
      );
    }
    unreadableBefore = unreadable;
    awayBefore = away;
  },

  async newBox(lid) {
    const project = createProject({
      projectId: crypto.randomUUID(),
      seed: crypto.getRandomValues(new Uint32Array(1))[0] as number,
      ...lid,
      theme: (() => {
        const look = lookFor(lid.occasion);
        return { themeId: look.id, themeVersion: look.version };
      })(),
      now: new Date().toISOString(),
    });
    await makeBox(project).catch((err) => {
      const full = troubleOf(err) === 'no room';
      get().setProblem(full ? 'This PC is full.' : 'The box could not be made.');
      throw err;
    });
    void keepSafe();
    set({ project, screen: 'table', past: [], future: [] });
    return project;
  },

  async openBox(id) {
    try {
      const { project, earlier } = await loadBox(id);
      set({ project, screen: 'table', past: [], future: [] });
      if (earlier) set({ problem: 'Opened an earlier copy of this box.' });
    } catch (err) {
      console.error(err);
      set({
        problem:
          troubleOf(err) === 'newer'
            ? 'This box needs a newer Recherish.'
            : 'This box could not be opened.',
      });
    }
  },

  async bringIn(held) {
    set({ bringing: true });
    try {
      const ids = await bringIn(held);
      if (!ids.length) get().setProblem('Open a box first, then drop photos there.');
      const [only] = ids;
      // They may have opened another one while it was copied.
      if (only && ids.length === 1 && get().screen === 'boxes') await get().openBox(only);
      else await get().refreshBoxes();
    } catch (err) {
      console.error(err);
      const why = troubleOf(err);
      get().setProblem(
        why === 'no room'
          ? 'Not enough room on this PC for this box.'
          : why === 'newer'
            ? 'This box needs a newer Recherish.'
            : 'This box could not be copied.',
      );
      // Those before it may have made it.
      void get().refreshBoxes();
    } finally {
      set({ bringing: false });
    }
  },

  async closeBox() {
    await stopAdding();
    const p = get().project;
    set({ project: null, screen: 'boxes', past: [], future: [] });
    // The box is saved before the shelf is read again (storage.ts keeps them in order).
    if (p) keep(p);
    void get().refreshBoxes();
  },

  async throwAwayBox(forGood) {
    await stopAdding();
    const p = get().project;
    if (!p) return true;
    // Its photos are still being read for the keepsake.
    await stopSaving(p.projectId);
    // Nothing may write it back: the last change is let go with it.
    clearTimeout(timer);
    unsaved = null;
    try {
      await throwAway(p.projectId, forGood);
    } catch (err) {
      console.error(err);
      // It is still here, and so is the last change.
      keep(p);
      if (troubleOf(err) === 'not recycled') return false;
      get().setProblem('This box could not be thrown away.');
      return true;
    }
    set({ project: null, screen: 'boxes', past: [], future: [] });
    void get().refreshBoxes();
    return true;
  },

  commit(label, recipe, mergeKey) {
    const current = get().project;
    if (!current) return;
    const [next, redo, undo] = produceWithPatches(current, recipe);
    if (redo.length === 0) return;
    const past = get().past;
    const last = past.at(-1);
    const step: Step =
      mergeKey && last?.mergeKey === mergeKey && get().future.length === 0
        ? { label, mergeKey, redo: [...last.redo, ...redo], undo: [...undo, ...last.undo] }
        : { label, redo, undo, ...(mergeKey ? { mergeKey } : {}) };
    const kept = step.redo.length > redo.length ? past.slice(0, -1) : past;
    set({ project: next, past: [...kept.slice(-(HISTORY_LIMIT - 1)), step], future: [] });
  },

  undo() {
    const { project, past, future } = get();
    const step = past.at(-1);
    if (!project || !step) return;
    set({
      project: applyPatches(project, step.undo),
      past: past.slice(0, -1),
      future: [...future, step],
    });
  },

  redo() {
    const { project, past, future } = get();
    const step = future.at(-1);
    if (!project || !step) return;
    set({
      project: applyPatches(project, step.redo),
      past: [...past, step],
      future: future.slice(0, -1),
    });
  },

  setLight(light) {
    localStorage.setItem(LIGHT_KEY, light);
    set({ light });
  },

  setProblem(problem) {
    set({ problem });
  },
}));

// Photos still being added: how to stop, and wait until those that have landed are on the table.
let stopAdding: () => Promise<void> = async () => undefined;
export function whileAdding(stop: () => Promise<void>) {
  stopAdding = stop;
}

// A keepsake still being saved: how to stop, and wait until nothing is left of it. `of`: only if it is
// that box's.
let stopSaving: (of?: string) => Promise<void> = async () => undefined;
export function whileSaving(stop: (of?: string) => Promise<void>) {
  stopSaving = stop;
}

// Save quietly a moment after each change. Every save is validated first (storage.ts).
let timer: ReturnType<typeof setTimeout> | undefined;
let unsaved: Project | null = null;

function flush() {
  clearTimeout(timer);
  const project = unsaved;
  unsaved = null;
  if (project) keep(project);
}

function keep(project: Project) {
  saveBox(project).catch((err) => {
    console.error(err);
    useApp
      .getState()
      .setProblem(
        troubleOf(err) === 'no room'
          ? 'This PC is full. Your last change isn’t saved.'
          : 'Your last change could not be saved.',
      );
  });
}

useApp.subscribe((state, prev) => {
  if (!state.project || state.project === prev.project) return;
  if (prev.project && state.project.projectId !== prev.project.projectId) return;
  unsaved = state.project;
  clearTimeout(timer);
  timer = setTimeout(flush, 600);
});

/** Everything, a note still being written too. */
function flushAll() {
  window.dispatchEvent(new Event(SAVE_NOW));
  flush();
}

// Leaving or hiding the window saves at once.
addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushAll();
});

if (keptOnPC) {
  // Closing the app: it waits for the last change (window.rs).
  window.__recherishClosing = async () => {
    // What they made comes first: the window waits only so long.
    await stopAdding();
    flushAll();
    await saved();
    await stopSaving();
    await allSaved();
  };
}
