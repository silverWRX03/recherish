/**
 * Saving a keepsake as a folder (`src-tauri/src/keepsakes.rs`) or a TV video (`filming.rs`). It goes on
 * whatever they do meanwhile: sorting, watching, or opening another box. What is saved is the box as it
 * was when they pressed.
 */

import keepsakePage from 'virtual:keepsake-page';
import { fingerprintOf, type Plays, realInside, toFolder, toVideo } from '@recherish/keepsake';
import { type Project, together } from '@recherish/schema';
import { SAVE_NOW } from '@recherish/table';
import { Channel } from '@tauri-apps/api/core';
import { create } from 'zustand';
import { fault } from './faults.ts';
import { showPicture, type Told } from './fromPC.ts';
import { roughly } from './howLong.ts';
import type { Trouble } from './keeper.ts';
import { loadLetters } from './letters.ts';
import {
  ask,
  closeAnyway,
  forgetVideo,
  onLaptop,
  showSaved,
  stopSavingOnPC,
  unfinishedVideo,
  videoKept,
} from './onPC.ts';
import { keptOnPC, troubleOf } from './storage.ts';
import { ONE_PRESS_MS, useApp, whileSaving } from './store.ts';
import { storyOf } from './story.ts';

declare global {
  interface Window {
    /** The window's X was pressed while something is being saved. False when there is nothing to ask. */
    __recherishAskClose?: () => boolean;
  }
}

export type SavedAs = 'folder' | 'video';

/** From so many minutes on, nobody waits beside it. */
const LONG = 10;

export interface Saving {
  as: SavedAs;
  /** Choosing where, being written, on its way to nothing, and all there. */
  step: 'choosing' | 'saving' | 'stopping' | 'saved';
  boxId: string;
  done: number;
  total: number;
  /** About how long a video still takes, once that is known (`howLong.ts`). */
  minutes: number | null;
  /** They are told to leave the PC on. */
  leave: boolean;
  /** It is a laptop for certain, which goes to sleep when it is closed. */
  laptop: boolean;
  /** So many movies couldn't be played, and went along as photos. */
  asPhotos: number;
}

/** What broke off by itself, perhaps in the middle of the night. */
export interface BrokeOff {
  /** The box as it was when they pressed. */
  project: Project;
  as: SavedAs;
  plays: Plays;
  why: Trouble;
  /** There is something of the video to go on with. */
  kept: boolean;
}

interface Asking {
  now: Saving | null;
  /** Until they have answered: it may be hours before anybody is there to read it. */
  broke: BrokeOff | null;
  /** The open box has a video that was begun and not finished, and perhaps some of it is there. */
  unfinished: { plays: Plays; kept: boolean } | null;
  /** Since when they are asked whether to close although it isn't finished. */
  closing: number | null;
}

export const useSaving = create<Asking>(() => ({
  now: null,
  broke: null,
  unfinished: null,
  closing: null,
}));

const set = (change: Partial<Saving>) =>
  useSaving.setState(({ now }) => (now ? { now: { ...now, ...change } } : {}));
const letGo = () => useSaving.setState({ now: null, closing: null });
const say = (words: string) => useApp.getState().setProblem(words);

/** How often a video plays, and whether it goes where it was to go the last time. */
interface How {
  plays?: Plays;
  again?: boolean;
}

/** Asks where, and saves the keepsake there. */
export function saveKeepsake(project: Project, as: SavedAs, how: How = {}): void {
  const { now } = useSaving.getState();
  if (now && now.step !== 'saved') return;
  const boxId = project.projectId;
  useSaving.setState({
    now: {
      as,
      step: 'choosing',
      boxId,
      done: 0,
      total: 0,
      minutes: null,
      // It may well be long: whoever goes to bed at once has to know.
      leave: as === 'video',
      laptop: false,
      asPhotos: 0,
    },
    broke: null,
  });
  if (as === 'video') {
    dontAsk();
    void onLaptop().then(
      (laptop) => set({ laptop }),
      (err) => fault('laptop', err),
    );
  }
  const ended = save(project, as, how);
  whileSaving((of) => {
    if (of && of !== boxId) return Promise.resolve();
    letBe();
    void stopSaving();
    return ended;
  });
}

async function save(
  project: Project,
  as: SavedAs,
  { plays = 'once', again = false }: How,
): Promise<void> {
  try {
    const { keepsake } = storyOf(project);
    const { title, subjects } = project.meta;
    const tell = new Channel<Told>((told) => {
      if (told.kind === 'show') {
        void showPicture(told.number, told.movie, told.seconds);
        return;
      }
      if (told.kind === 'asPhotos') {
        set({ asPhotos: told.movies });
        return;
      }
      const { now } = useSaving.getState();
      if (now?.step === 'choosing') set({ step: 'saving' });
      if (told.kind === 'left') {
        const before = now?.minutes ?? null;
        const minutes = roughly(told.seconds);
        // Said beside a time, it stays until the end.
        const said = before !== null && now?.leave === true;
        set({ minutes, leave: said || minutes >= LONG });
        return;
      }
      // Several are made at once, and may be told of out of turn.
      set({ done: Math.max(now?.done ?? 0, told.done), total: told.total });
    });
    // A TV shows the name of a video in small letters, often cut short: "Emma", not "For Emma".
    // Told apart from the one that plays once, should both lie on the same stick.
    const many = plays === 'hour' ? ' (about an hour)' : '';
    const name = as === 'video' ? together(subjects) + many : title;
    const what = { id: project.projectId, name, tell };
    let saved: boolean;
    if (as === 'video') {
      const video = toVideo(keepsake);
      const story = await fingerprintOf(video);
      saved = await ask<boolean>('make_video', { ...what, story, video, plays, again });
    } else {
      const page = await (await fetch(keepsakePage)).text();
      const real = await realInside(keepsake.line);
      const folder = toFolder(keepsake, page, title, real);
      saved = await ask<boolean>('save_keepsake', { ...what, ...folder });
    }
    if (!saved) letGo();
    else {
      set({ step: 'saved' });
      // It was finished while they were asked.
      useSaving.setState({ closing: null });
    }
  } catch (err) {
    fault(as, err);
    const kept = as === 'video' && (await videoKept(project.projectId).catch(() => false));
    letGo();
    useSaving.setState({ broke: { project, as, plays, why: troubleOf(err), kept } });
  }
}

export async function stopSaving(): Promise<void> {
  if (useSaving.getState().now?.step !== 'saving') return;
  set({ step: 'stopping' });
  await stopSavingOnPC().catch((err) => fault('stop', err));
}

/** Shows them what was saved. */
export async function showMe(): Promise<void> {
  const as = useSaving.getState().now?.as;
  try {
    await showSaved();
  } catch (err) {
    fault('show', err);
    say(`That ${as ?? 'folder'} isn’t there any more.`);
  }
  doneSaving();
}

/** They have read that it is saved. */
export function doneSaving(): void {
  if (useSaving.getState().now?.step === 'saved') letGo();
}

// ---- What isn't finished ----------------------------------------------------------------------------

/** "Keep going": the window stays, and the saving goes on. */
export function keepGoing(): void {
  useSaving.setState({ closing: null });
}

/** "Close": the window closes. What there is of a video is kept for the next time; of a folder, nothing. */
export function closeAllTheSame(): void {
  void closeAnyway().catch((err) => fault('close', err));
}

/** They try again. What there is of a video is gone on with. */
export function tryAgain(): void {
  const { broke } = useSaving.getState();
  if (!broke) return;
  const { as, plays, why } = broke;
  let { project } = broke;
  if (why === 'gone') {
    // They may have taken the missing photo off the table.
    window.dispatchEvent(new Event(SAVE_NOW));
    const open = useApp.getState().project;
    if (open?.projectId === project.projectId) project = open;
  }
  // Where there wasn't room, or nothing may be put, they choose another place.
  saveKeepsake(project, as, { plays, again: why !== 'no room' && why !== 'shut' });
}

/** "Not now". What there is of a video stays, and is asked about when its box is opened again. */
export function letBe(): void {
  const { broke } = useSaving.getState();
  if (!broke) return;
  useSaving.setState({ broke: null });
  if (broke.project.projectId === useApp.getState().project?.projectId) dontAsk();
}

/** Goes on with the video that was broken off. The story is the box as it is now. */
export function finishVideo(): void {
  window.dispatchEvent(new Event(SAVE_NOW));
  const { project } = useApp.getState();
  const plays = useSaving.getState().unfinished?.plays ?? 'once';
  if (project) saveKeepsake(project, 'video', { plays, again: true });
}

/** They don't want it any more. */
export function leaveVideo(): void {
  dontAsk();
  const { project } = useApp.getState();
  if (project) void forgetVideo(project.projectId).catch((err) => fault('forgetVideo', err));
}

/** Counts up whenever what is being looked for no longer matters. */
let looking = 0;

/** Until a box is opened again. */
function dontAsk(): void {
  looking++;
  useSaving.setState({ unfinished: null });
}

/** Looks once, when a box is opened, whether a video of it was broken off. The box doesn't wait for it. */
async function lookForUnfinished(project: Project): Promise<void> {
  const mine = looking;
  const { projectId } = project;
  try {
    if (!(await unfinishedVideo(projectId))) return;
    // A name spelled in stand-in letters would look like another story.
    await loadLetters();
    // Laying out the story of a large box takes a moment: the photos come first.
    await new Promise((rested) => requestIdleCallback(rested, { timeout: 3000 }));
    if (mine !== looking) return;
    const story = await fingerprintOf(toVideo(storyOf(project).keepsake));
    if (mine !== looking) return;
    const plays = await unfinishedVideo(projectId, story);
    const kept = plays !== null && (await videoKept(projectId));
    if (mine === looking) useSaving.setState({ unfinished: plays && { plays, kept } });
  } catch (err) {
    fault('unfinished', err);
  }
}

if (keptOnPC) {
  // They have answered this one, and are asked about their last change instead.
  useApp.subscribe(({ notSaved }) => {
    if (notSaved && useSaving.getState().closing !== null) keepGoing();
  });
  useApp.subscribe(({ project }, before) => {
    if (project?.projectId === before.project?.projectId) return;
    dontAsk();
    if (project) void lookForUnfinished(project);
  });

  // The window asks the page before it closes (window.rs).
  window.__recherishAskClose = () => {
    // They are asked about their last change already, and press the X again.
    if (useApp.getState().notSaved) return false;
    const { now, closing } = useSaving.getState();
    const making = now?.step === 'choosing' || now?.step === 'saving';
    if (!making) return false;
    if (closing === null) useSaving.setState({ closing: performance.now() });
    // Asked once: they have seen it, and press the X again.
    else if (performance.now() - closing > ONE_PRESS_MS) closeAllTheSame();
    return true;
  };
}

/** Why it broke off, and what they can do about it. */
export function whyItBroke({ as, why, kept }: BrokeOff): string {
  if (why === 'no room') return 'That place is too full. Choose another.';
  if (why === 'shut') return 'Nothing can be saved there. Choose another.';
  if (why === 'pc full') return 'This PC is too full. Make some room.';
  if (why === 'gone') return 'A photo in the story couldn’t be found.';
  if (as === 'folder') return 'The keepsake couldn’t be saved.';
  return kept ? 'The video couldn’t be finished.' : 'The video couldn’t be made.';
}
