/**
 * Saving a keepsake as a folder (`src-tauri/src/keepsakes.rs`) or a TV video (`filming.rs`). It goes on
 * whatever they do meanwhile: sorting, watching, or opening another box. What is saved is the box as it
 * was when they pressed.
 */

import keepsakePage from 'virtual:keepsake-page';
import { toFolder, toVideo } from '@recherish/keepsake';
import { type Project, together } from '@recherish/schema';
import { Channel } from '@tauri-apps/api/core';
import { create } from 'zustand';
import { showPicture, type Told } from './fromPC.ts';
import { ask, showSaved, stopSavingOnPC } from './onPC.ts';
import { troubleOf } from './storage.ts';
import { useApp, whileSaving } from './store.ts';
import { storyOf } from './story.ts';

export type SavedAs = 'folder' | 'video';

export interface Saving {
  as: SavedAs;
  /** Choosing where, being written, on its way to nothing, and all there. */
  step: 'choosing' | 'saving' | 'stopping' | 'saved';
  boxId: string;
  done: number;
  total: number;
}

export const useSaving = create<{ now: Saving | null }>(() => ({ now: null }));

const set = (change: Partial<Saving>) =>
  useSaving.setState(({ now }) => (now ? { now: { ...now, ...change } } : {}));
const letGo = () => useSaving.setState({ now: null });
const say = (words: string) => useApp.getState().setProblem(words);

/** Asks where, and saves the keepsake there. */
export function saveKeepsake(project: Project, as: SavedAs): void {
  const { now } = useSaving.getState();
  if (now && now.step !== 'saved') return;
  const boxId = project.projectId;
  useSaving.setState({ now: { as, step: 'choosing', boxId, done: 0, total: 0 } });
  const ended = save(project, as);
  whileSaving((of) => {
    if (of && of !== boxId) return Promise.resolve();
    void stopSaving();
    return ended;
  });
}

async function save(project: Project, as: SavedAs): Promise<void> {
  try {
    const { keepsake } = storyOf(project);
    const { title, subjects } = project.meta;
    const tell = new Channel<Told>((told) => {
      if (told.kind === 'show') {
        void showPicture(told.number, told.movie, told.seconds);
        return;
      }
      const { now } = useSaving.getState();
      if (now?.step === 'choosing') set({ step: 'saving' });
      // Several are made at once, and may be told of out of turn.
      set({ done: Math.max(now?.done ?? 0, told.done), total: told.total });
    });
    // A TV shows the name of a video in small letters, often cut short: "Emma", not "For Emma".
    const name = as === 'video' ? together(subjects) : title;
    const what = { id: project.projectId, name, tell };
    const saved =
      as === 'video'
        ? await ask<boolean>('make_video', { ...what, video: toVideo(keepsake) })
        : await ask<boolean>('save_keepsake', {
            ...what,
            ...toFolder(keepsake, await (await fetch(keepsakePage)).text(), title),
          });
    if (saved) set({ step: 'saved' });
    else letGo();
  } catch (err) {
    console.error(err);
    letGo();
    say(whatWentWrong(troubleOf(err), as));
  }
}

export async function stopSaving(): Promise<void> {
  if (useSaving.getState().now?.step !== 'saving') return;
  set({ step: 'stopping' });
  await stopSavingOnPC().catch((err) => console.error(err));
}

/** Shows them what was saved. */
export async function showMe(): Promise<void> {
  const as = useSaving.getState().now?.as;
  try {
    await showSaved();
  } catch (err) {
    console.error(err);
    say(`That ${as ?? 'folder'} isn’t there any more.`);
  }
  doneSaving();
}

/** They have read that it is saved. */
export function doneSaving(): void {
  if (useSaving.getState().now?.step === 'saved') letGo();
}

function whatWentWrong(why: ReturnType<typeof troubleOf>, as: SavedAs): string {
  if (why === 'no room') return 'There isn’t enough room there.';
  if (why === 'gone') return 'A photo in the story couldn’t be found.';
  if (as === 'video') return 'The video couldn’t be made. Try again?';
  return 'The keepsake couldn’t be saved. Try again?';
}
