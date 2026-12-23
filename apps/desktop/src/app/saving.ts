/**
 * Saving a keepsake (`src-tauri/src/keepsakes.rs`). It goes on whatever they do meanwhile: sorting,
 * watching, or opening another box. What is saved is the box as it was when they pressed.
 */

import keepsakePage from 'virtual:keepsake-page';
import { toFolder } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { Channel } from '@tauri-apps/api/core';
import { create } from 'zustand';
import { showPicture, type Told } from './fromPC.ts';
import { ask, showSaved, stopSavingOnPC } from './onPC.ts';
import { troubleOf } from './storage.ts';
import { useApp, whileSaving } from './store.ts';
import { storyOf } from './story.ts';

export interface Saving {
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

/** Asks where, and saves the keepsake folder there. */
export function saveFolder(project: Project): void {
  const { now } = useSaving.getState();
  if (now && now.step !== 'saved') return;
  const boxId = project.projectId;
  useSaving.setState({ now: { step: 'choosing', boxId, done: 0, total: 0 } });
  const ended = save(project);
  whileSaving((of) => {
    if (of && of !== boxId) return Promise.resolve();
    void stopSaving();
    return ended;
  });
}

async function save(project: Project): Promise<void> {
  try {
    const player = await (await fetch(keepsakePage)).text();
    const { title } = project.meta;
    const { page, beside } = toFolder(storyOf(project).keepsake, player, title);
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
    const what = { id: project.projectId, name: title, page, beside, tell };
    if (await ask<boolean>('save_keepsake', what)) set({ step: 'saved' });
    else letGo();
  } catch (err) {
    console.error(err);
    letGo();
    say(whatWentWrong(troubleOf(err)));
  }
}

export async function stopSaving(): Promise<void> {
  if (useSaving.getState().now?.step !== 'saving') return;
  set({ step: 'stopping' });
  await stopSavingOnPC().catch((err) => console.error(err));
}

/** Shows them the folder that was saved. */
export async function showMe(): Promise<void> {
  try {
    await showSaved();
  } catch (err) {
    console.error(err);
    say('That folder isn’t there any more.');
  }
  doneSaving();
}

/** They have read that it is saved. */
export function doneSaving(): void {
  if (useSaving.getState().now?.step === 'saved') letGo();
}

function whatWentWrong(why: ReturnType<typeof troubleOf>): string {
  if (why === 'no room') return 'There isn’t enough room there.';
  if (why === 'gone') return 'A photo in the story couldn’t be found.';
  return 'The keepsake couldn’t be saved. Try again?';
}
