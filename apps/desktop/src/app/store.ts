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
import { fault } from './faults.ts';
import { bringIn } from './fromPC.ts';
import type { Trouble } from './keeper.ts';
import { keepNoMore, keepNow } from './keeping.ts';
import { lastChanges } from './lastChange.ts';
import { type NotOpened, short } from './notOpened.ts';
import { allSaved, closeAnyway, savedForNow, stayOpen } from './onPC.ts';
import {
  type BoxSummary,
  boxClosed,
  keepSafe,
  keptOnPC,
  listBoxes,
  loadBox,
  makeBox,
  saveBox,
  takeOff,
  throwAway,
  troubleOf,
} from './storage.ts';

enablePatches();

declare global {
  interface Window {
    __recherishClosing?: () => void;
    /** Windows is about to end the app. True: it is told when everything is saved (`savedForNow`). */
    __recherishSaveNow?: () => boolean;
  }
}

export interface Step {
  label: string;
  /** Steps with the same key in a row become one (typing a note is one step, not one per pause). */
  mergeKey?: string;
  redo: Patch[];
  undo: Patch[];
}

interface AppState {
  screen: 'boxes' | 'table';
  light: Light;
  /** "Copy every photo in", for every box on this PC: otherwise a box gets those its keepsake shows. */
  copyAll: boolean;
  boxes: BoxSummary[];
  /** A box is being copied onto the shelf. */
  bringing: boolean;
  project: Project | null;
  past: Step[];
  future: Step[];
  problem: string | null;
  /** Which photos and movies that is about, when it is about some that couldn't be opened. */
  notOpened: NotOpened[];
  /**
   * The box they pressed that can't be reached: its slip is out. `looked`: they have looked again, in vain.
   * `mayGo`: then it can be taken off the shelf, unless a change of theirs still waits for it.
   */
  cantReach: { id: string; looking: boolean; looked: boolean; mayGo?: boolean } | null;
  /** They are closing the window, and their last change couldn't be saved: what they are asked, since when. */
  notSaved: { words: string; since: number } | null;
  refreshBoxes(): Promise<void>;
  /** Whether that box can be reached now. If so, it opens. */
  lookAgain(): Promise<void>;
  leaveIt(): void;
  /** That box won't be reached any more: it goes off the shelf. Nothing in it is touched. */
  takeOff(): Promise<void>;
  /** `begun`: when, if not now (the made-up boxes of the tests are all from one day). */
  newBox(lid: Lid, begun?: string): Promise<Project>;
  openBox(id: string): Promise<void>;
  /** Copies box folders dropped on the shelf, or chosen, onto it, and opens one that came alone (S8). */
  bringIn(held: number, chosen?: boolean): Promise<void>;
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
  setCopyAll(copyAll: boolean): void;
  setProblem(text: string | null, notOpened?: NotOpened[]): void;
}

const LIGHT_KEY = 'recherish.light';
const COPY_KEY = 'recherish.copyAll';
let listing = 0;
/** Said once, not every time they come back to the boxes. */
let unreadableBefore = 0;
let awayBefore = false;
const HISTORY_LIMIT = 200;
/** Boxes are copied one after the other: the one being copied now, and what is said of one that has to wait. */
let copied = Promise.resolve();
const NEXT_BOX = 'That one comes next.';
const cantList = (err: unknown) => fault('shelf', err);

export const useApp = create<AppState>((set, get) => ({
  screen: 'boxes',
  light: (localStorage.getItem(LIGHT_KEY) as Light | null) ?? 'day',
  copyAll: localStorage.getItem(COPY_KEY) === 'yes',
  boxes: [],
  bringing: false,
  project: null,
  past: [],
  future: [],
  problem: null,
  notOpened: [],
  notSaved: null,
  cantReach: null,

  async refreshBoxes() {
    const ask = ++listing;
    const { boxes, unreadable, away } = await listBoxes();
    if (ask !== listing) return;
    // It is asked again and again while one can't be reached, and nothing on the shelf may flicker for that.
    if (JSON.stringify(boxes) !== JSON.stringify(get().boxes)) set({ boxes });
    // Where they stand on the shelf all the same, each says so itself.
    if (away && !awayBefore && !boxes.some((b) => b.away)) {
      get().setProblem('Your boxes can’t be reached just now.');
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

  async lookAgain() {
    const asked = get().cantReach;
    if (!asked || asked.looking) return;
    const looking = { ...asked, looking: true };
    set({ cantReach: looking });
    await get().refreshBoxes().catch(cantList);
    // They have pressed something else meanwhile.
    if (get().cantReach !== looking) return;
    if (get().boxes.find((b) => b.id === asked.id)?.away) {
      set({ cantReach: { ...asked, looked: true, mayGo: !changes.waitsFor(asked.id) } });
      return;
    }
    set({ cantReach: null });
    await get().openBox(asked.id);
  },

  leaveIt() {
    if (get().cantReach) set({ cantReach: null });
  },

  async takeOff() {
    const { cantReach } = get();
    if (!cantReach?.mayGo) return;
    const { id } = cantReach;
    set({ cantReach: null });
    try {
      // Opening a box saves it, too. That is no change of theirs, and nobody waits for it any more.
      changes.forget(id);
      await takeOff(id);
    } catch (err) {
      fault('takeOff', err);
      get().setProblem('This box could not be removed.');
    }
    await get().refreshBoxes().catch(cantList);
  },

  async newBox(lid, begun = new Date().toISOString()) {
    const project = createProject({
      projectId: crypto.randomUUID(),
      seed: crypto.getRandomValues(new Uint32Array(1))[0] as number,
      ...lid,
      theme: (() => {
        const look = lookFor(lid.occasion);
        return { themeId: look.id, themeVersion: look.version };
      })(),
      now: begun,
    });
    await makeBox(project).catch((err) => {
      const why = troubleOf(err);
      get().setProblem(
        why === 'no room'
          ? 'This PC is full.'
          : why === 'away'
            ? 'Your boxes can’t be reached just now.'
            : 'The box could not be made.',
      );
      throw err;
    });
    void keepSafe();
    set({ project, screen: 'table', past: [], future: [] });
    return project;
  },

  async openBox(id) {
    const cantReach = { id, looking: false, looked: false };
    const isAway = () => get().boxes.some((b) => b.id === id && b.away);
    if (isAway()) return set({ cantReach });
    // What they did last isn't on the disk yet, and what is there is older.
    const newest = changes.newest(id);
    if (newest) {
      set({ project: newest, screen: 'table', past: [], future: [] });
      return;
    }
    try {
      const { project, earlier } = await loadBox(id);
      set({ project, screen: 'table', past: [], future: [] });
      if (earlier) get().setProblem('Opened an earlier copy of this box.');
    } catch (err) {
      fault('open', err);
      const why = troubleOf(err);
      // It was there a moment ago.
      if (why === 'away') await get().refreshBoxes().catch(cantList);
      if (isAway()) return set({ cantReach });
      get().setProblem(
        why === 'newer'
          ? 'This box needs a newer Recherish.'
          : why === 'away'
            ? 'This box can’t be reached just now.'
            : 'This box could not be opened.',
      );
    }
  },

  async bringIn(held, chosen = false) {
    if (get().bringing) get().setProblem(NEXT_BOX);
    while (get().bringing) await copied;
    if (get().problem === NEXT_BOX) get().setProblem(null);
    let done = () => {};
    copied = new Promise((resolve) => {
      done = resolve;
    });
    set({ bringing: true });
    try {
      const ids = await bringIn(held);
      const [only] = ids;
      if (!only) {
        // Ready first, then said: what they let go right after reading it must not be passed over.
        set({ bringing: false });
        get().setProblem(
          chosen
            ? 'That’s no box. Choose the box’s own folder.'
            : 'Open a box first, then drop photos there.',
        );
        return void get().refreshBoxes();
      }
      // They may have opened another one while it was copied.
      if (ids.length === 1 && get().screen === 'boxes') await get().openBox(only);
      else await get().refreshBoxes();
    } catch (err) {
      fault('bringIn', err);
      const why = troubleOf(err);
      get().setProblem(
        why === 'no room'
          ? 'Not enough room on this PC for this box.'
          : why === 'newer'
            ? 'This box needs a newer Recherish.'
            : why === 'away'
              ? 'Your boxes can’t be reached just now.'
              : 'This box could not be copied.',
      );
      // Those before it may have made it.
      void get().refreshBoxes();
    } finally {
      set({ bringing: false });
      done();
    }
  },

  async closeBox() {
    await endMessage();
    await stopAdding();
    // A photo dated a moment ago goes to its place first, or it would be left in "Not sure when".
    window.dispatchEvent(new Event(SAVE_NOW));
    const p = get().project;
    set({ project: null, screen: 'boxes', past: [], future: [] });
    // Which of its photos couldn't be opened is said at its own table.
    if (get().notOpened.length) get().setProblem(null);
    if (!p) return void get().refreshBoxes();
    // The box is saved before the shelf is read again. If it can't be, it goes on being tried.
    changes.keep(p, false);
    const id = p.projectId;
    keepNow(id);
    void changes.write(id).then(() => {
      void get().refreshBoxes();
      // Messages that were replaced or removed can go, once the box is on the disk without them.
      if (!changes.newest(id) && get().project?.projectId !== id) {
        void boxClosed(id).catch((err) => fault('closed', err));
      }
    });
  },

  async throwAwayBox(forGood) {
    await endMessage();
    await stopAdding();
    const p = get().project;
    if (!p) return true;
    // Its photos are still being read for the keepsake.
    await stopSaving(p.projectId);
    // Nothing may write it back: the last change is let go with it.
    throwing = p.projectId;
    keepNoMore(p.projectId);
    const changed = changes.forget(p.projectId);
    try {
      await throwAway(p.projectId, forGood);
    } catch (err) {
      fault('throwAway', err);
      // It is still here, and so is the last change.
      changes.keep(get().project ?? p, changed);
      if (troubleOf(err) === 'not recycled') return false;
      get().setProblem(
        troubleOf(err) === 'away'
          ? 'This box can’t be reached just now.'
          : 'This box could not be thrown away.',
      );
      return true;
    } finally {
      throwing = null;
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
    // Someone is talking: what they said is kept, and nothing is taken from under them.
    if (talking) return void talking();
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
    if (talking) return void talking();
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

  setCopyAll(copyAll) {
    localStorage.setItem(COPY_KEY, copyAll ? 'yes' : 'no');
    set({ copyAll });
  },

  setProblem(problem, notOpened = []) {
    set({ problem, notOpened });
  },
}));

// Someone is leaving a message: how to end it as "Done" does, and wait until it lies on its photo.
let talking: (() => Promise<void>) | null = null;
export function whileTalking(end: (() => Promise<void>) | null) {
  talking = end;
}
/** Whatever ends a message, nothing that was said is lost. */
export async function endMessage(): Promise<void> {
  await talking?.();
}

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

// Every change is saved quietly a moment later, and again when that fails (lastChange.ts). Every save is
// validated first (storage.ts).
let throwing: string | null = null;
/** What the line said when it couldn't be saved. */
let said: string | null = null;

/** `box`: the one it is about, by name when it isn't the one on the table. */
const wordsFor = (why: Trouble | null, box = 'This box') =>
  why === 'no room'
    ? 'This PC is full. Your last change isn’t saved.'
    : why === 'newer'
      ? `${box} needs a newer Recherish.`
      : why === 'away'
        ? `${box} can’t be reached. Your last change waits.`
        : 'Your last change could not be saved.';

const changes = lastChanges(saveBox, {
  failed(why, { projectId, meta }) {
    const { notSaved, project, setProblem } = useApp.getState();
    if (notSaved) return;
    const onTheTable = project?.projectId === projectId;
    said = wordsFor(why, onTheTable ? undefined : `“${short(meta.title)}”`);
    setProblem(said);
  },
  saved(after) {
    const { problem, screen, setProblem, refreshBoxes } = useApp.getState();
    if (after && !changes.trouble()) {
      if (problem === said) setProblem(null);
      said = null;
    }
    // The shelf still shows it as it was.
    if (after && screen === 'boxes') void refreshBoxes();
    closeIfSaved();
  },
});

useApp.subscribe((state, prev) => {
  const { project } = state;
  if (!project || project === prev.project || project.projectId === throwing) return;
  if (prev.project && project.projectId !== prev.project.projectId) return;
  changes.keep(project, prev.project !== null);
});

/** What somebody said doesn't wait a moment to be safe. Removed right after, it doesn't come back either. */
export function saveNow(): void {
  const { project } = useApp.getState();
  if (project) void changes.write(project.projectId);
}

/** Everything, a note still being written too. False when something of theirs isn't saved after `ms`. */
function saveAll(ms = 0): Promise<boolean> {
  window.dispatchEvent(new Event(SAVE_NOW));
  return changes.saveAll(ms);
}

// Leaving or hiding the window saves at once.
addEventListener('pagehide', () => void saveAll());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void saveAll();
});

// ---- Closing the window ------------------------------------------------------------------------------

/** How long it may take before they are asked. The window waits a little longer than this (window.rs). */
const LEAVING_MS = 3000;
/** Two presses of the X this near each other are one: some people press everything twice. */
export const ONE_PRESS_MS = 1000;

/** The window is hidden already. It comes back to ask, or false when it can't. */
async function asksFirst(): Promise<boolean> {
  const why = changes.trouble();
  const words = why === 'no room' ? wordsFor(why) : 'Your last change isn’t saved.';
  const ask = () =>
    useApp.setState({ notSaved: { words, since: performance.now() }, problem: null });
  ask();
  try {
    await stayOpen();
  } catch (err) {
    fault('stayOpen', err);
    useApp.setState({ notSaved: null });
    return false;
  }
  // They see it only now, unless it has been saved and answered meanwhile.
  if (useApp.getState().notSaved) ask();
  closeIfSaved();
  return true;
}

/** "Stay": the window stays, and what isn't saved goes on being tried. */
export function stayHere(): void {
  useApp.setState({ notSaved: null });
}

/** "Close": without the last change. */
export function closeUnsaved(): void {
  const { notSaved } = useApp.getState();
  if (notSaved) useApp.setState({ notSaved: { ...notSaved, since: Number.NEGATIVE_INFINITY } });
  void closeAnyway().catch((err) => fault('close', err));
}

/** It could be saved after all while they were asked: the window closes, as they wanted. */
function closeIfSaved(): void {
  if (useApp.getState().notSaved && !changes.waits()) closeUnsaved();
}

if (keptOnPC) {
  // The PC is being shut down, or a newer Recherish put in the place of this one (shutting_down.rs).
  window.__recherishSaveNow = () => {
    void saveAll(LEAVING_MS).then(savedForNow);
    return true;
  };
  // Closing the app: it waits for the last change (window.rs).
  window.__recherishClosing = async () => {
    const { notSaved } = useApp.getState();
    // Asked once: they have seen it, and pressed "Close" or the X again.
    const anyway = notSaved !== null && performance.now() - notSaved.since > ONE_PRESS_MS;
    // What they made comes first: the window waits only so long.
    const everything = endMessage()
      .then(stopAdding)
      .then(() => saveAll(LEAVING_MS));
    const inTime = await Promise.race([
      everything,
      new Promise<false>((late) => setTimeout(late, LEAVING_MS, false)),
    ]);
    if (!inTime && !anyway && (await asksFirst())) {
      void everything.then(closeIfSaved);
      return;
    }
    await stopSaving();
    await allSaved();
  };
}

/** One change to the box that is open, made in place: one step for Undo. */
export const change = (label: string, how: (draft: Project) => void): void =>
  useApp.getState().commit(label, (draft) => {
    how(draft);
  });
