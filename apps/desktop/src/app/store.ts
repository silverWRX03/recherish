/**
 * App state. The open box is one immutable project; every change is one step that Undo can take
 * back (stored as immer patches, so 500 prints don't mean 500 copies).
 */

import type { Lid } from '@recherish/autobuilder';
import { createProject, type Project } from '@recherish/schema';
import type { Light } from '@recherish/table';
import { lookFor } from '@recherish/themes';
import { applyPatches, type Draft, enablePatches, type Patch, produceWithPatches } from 'immer';
import { create } from 'zustand';
import { type BoxSummary, keepSafe, listBoxes, loadBox, saveBox, throwAway } from './storage.ts';

enablePatches();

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
  project: Project | null;
  past: Step[];
  future: Step[];
  problem: string | null;
  refreshBoxes(): Promise<void>;
  newBox(lid: Lid): Promise<Project>;
  openBox(id: string): Promise<void>;
  closeBox(): void;
  /** Throws the open box away for good. Asked for twice before it gets here. */
  throwAwayBox(): void;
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
const HISTORY_LIMIT = 200;

export const useApp = create<AppState>((set, get) => ({
  screen: 'boxes',
  light: (localStorage.getItem(LIGHT_KEY) as Light | null) ?? 'day',
  boxes: [],
  project: null,
  past: [],
  future: [],
  problem: null,

  async refreshBoxes() {
    const ask = ++listing;
    const boxes = await listBoxes();
    if (ask === listing) set({ boxes });
  },

  async newBox(lid) {
    const project = createProject({
      projectId: crypto.randomUUID(),
      seed: crypto.getRandomValues(new Uint32Array(1))[0] as number,
      subjects: lid.subjects,
      occasion: lid.occasion,
      ...(lid.birthday ? { birthday: lid.birthday } : {}),
      theme: (() => {
        const look = lookFor(lid.occasion);
        return { themeId: look.id, themeVersion: look.version };
      })(),
      now: new Date().toISOString(),
    });
    await saveBox(project);
    void keepSafe();
    set({ project, screen: 'table', past: [], future: [] });
    return project;
  },

  async openBox(id) {
    try {
      const project = await loadBox(id);
      set({ project, screen: 'table', past: [], future: [] });
    } catch (err) {
      console.error(err);
      set({ problem: 'This box could not be opened.' });
    }
  },

  closeBox() {
    const p = get().project;
    set({ project: null, screen: 'boxes', past: [], future: [] });
    // The box is saved before the shelf is read again (storage.ts keeps them in order).
    if (p) void saveBox(p).catch(() => get().setProblem('Your last change could not be saved.'));
    void get().refreshBoxes();
  },

  throwAwayBox() {
    const p = get().project;
    if (!p) return;
    // Nothing may write it back: the last change is let go with it.
    clearTimeout(timer);
    unsaved = null;
    void throwAway(p.projectId).catch((err) => {
      console.error(err);
      get().setProblem('This box could not be thrown away.');
    });
    set({ project: null, screen: 'boxes', past: [], future: [] });
    void get().refreshBoxes();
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

// Save quietly a moment after each change. Every save is validated first (storage.ts).
let timer: ReturnType<typeof setTimeout> | undefined;
let unsaved: Project | null = null;

function flush() {
  clearTimeout(timer);
  const project = unsaved;
  unsaved = null;
  if (project) {
    saveBox(project).catch(() =>
      useApp.getState().setProblem('Your last change could not be saved.'),
    );
  }
}

useApp.subscribe((state, prev) => {
  if (!state.project || state.project === prev.project) return;
  if (prev.project && state.project.projectId !== prev.project.projectId) return;
  unsaved = state.project;
  clearTimeout(timer);
  timer = setTimeout(flush, 600);
});

// Leaving or hiding the window saves at once.
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});
