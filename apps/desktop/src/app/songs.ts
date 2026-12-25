/**
 * The songs that come with the app (`songs/`), the family's own (Decided #33), and which of them a box has.
 * Everything a list of songs needs to know: people pick any of them, in any order (Decided #41). While `songs/`
 * is empty and the family has none, nothing here shows, and keepsakes sound as they did before.
 */
import { gainOf, type SongSheet } from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import { loadSongs, NO_MUSIC, type OurMusic, PICKED_MUSIC, songsFor } from '@recherish/themes';
import { convertFileSrc } from '@tauri-apps/api/core';
import type { Draft } from 'immer';
import { fault } from './faults.ts';
import { bringSound, keptOnPC, troubleOf } from './storage.ts';
import { useApp } from './store.ts';
import { isSaid } from './voices.ts';

declare global {
  interface Window {
    /** Made-up songs for a test: what is in their sheets, by path. */
    __recherishSongs?: Record<string, unknown>;
  }
}

/** Their sheets go into the app; the songs themselves lie beside it. */
const sheets = import.meta.glob('../../../../songs/*/*.json', { eager: true, import: 'default' });

const loaded = new Map<object, OurMusic>();

export function ourMusic(): OurMusic {
  const files = window.__recherishSongs ?? sheets;
  let music = loaded.get(files);
  if (!music) {
    const { problems, ...read } = loadSongs(files);
    for (const problem of problems) fault('songSheet', problem);
    music = read;
    loaded.set(files, music);
  }
  return music;
}

/** What a box is told to. */
export const songsOf = (project: Project): SongSheet[] => songsFor(project, ourMusic());

/** Where the file of one of our songs is ("ours/aria"). Null when the app doesn't have it. */
export function songAddress(key: string): string | null {
  if (!ourMusic().songs.some((s) => s.key === key)) return null;
  return `${keptOnPC ? convertFileSrc('', 'box') : '/'}songs/${key}.m4a`;
}

// ---- A song of their own ----------------------------------------------------------------------------

/** As many as a box's file holds. */
export const MOST_SONGS = 12;
export const NO_MORE_SONGS = `There’s room for ${MOST_SONGS} songs.`;
const FULL = 'This PC is full.';
const NOT_OPENED = 'That song can’t be opened.';
export const SONG_ADDED = 'Your song ends the story. Online, this song may be muted.';

/**
 * Brings in a song they dropped on the table or chose: a file in a browser, what is held in the app. `say` is for
 * what came of it, in a line.
 */
export async function addSong(
  from: File | number,
  say: (line: string) => void = useApp.getState().setProblem,
): Promise<void> {
  const box = useApp.getState().project;
  if (!box) return;
  let asset: Asset;
  try {
    asset = await bringSound(box.projectId, from);
  } catch (err) {
    fault('song', err);
    say(troubleOf(err) === 'no room' ? FULL : NOT_OPENED);
    return;
  }
  const { project, commit } = useApp.getState();
  // They have gone back to the boxes, or to another one.
  if (project?.projectId !== box.projectId) return;
  const songs = project.theme.songs ?? [];
  if (songs.length >= MOST_SONGS && !songs.includes(asset.id)) {
    say(NO_MORE_SONGS);
    return;
  }
  commit('Add a song', (draft) => {
    laySong(draft, asset);
  });
  say(SONG_ADDED);
}

/** The same for all the songs that were let go of on the table at once, one after another. */
export async function addSongs(from: (File | number)[]): Promise<void> {
  const box = useApp.getState().project?.projectId;
  const said: string[] = [];
  for (const one of from) {
    await addSong(one, (line) => said.push(line));
    const now = useApp.getState().project?.projectId;
    if (now !== box || said.includes(NO_MORE_SONGS) || said.includes(FULL)) break;
  }
  // Of several, the one that didn't come in is what they have to hear of.
  const trouble = said.find((line) => line !== SONG_ADDED);
  const some = trouble === NOT_OPENED && from.length > 1;
  const line = some ? 'Not every song could be opened.' : (trouble ?? said[0]);
  if (line) useApp.getState().setProblem(line);
}

/** Lays a song they brought at the end of the story, or of what they picked. Whoever brings one wants music. */
export function laySong(draft: Draft<Project>, asset: Asset) {
  if (!draft.assets.some((a) => a.id === asset.id)) draft.assets.push(asset);
  const others = (draft.theme.songs ?? []).filter((id) => id !== asset.id);
  draft.theme.songs = [...others, asset.id];
  if (draft.theme.music === NO_MUSIC) delete draft.theme.music;
}

/** Takes one out again, and its file with it unless somebody also talks in it. */
export function takeOutSong(draft: Draft<Project>, id: string) {
  put(
    draft,
    (draft.theme.songs ?? []).filter((s) => s !== id),
  );
  if (!isSaid(draft as Project, id)) draft.assets = draft.assets.filter((a) => a.id !== id);
}

// ---- Picking them ------------------------------------------------------------------------------------

/** The songs the story has room for, once that is worked out. */
type Room = ReadonlySet<string> | null;

/**
 * The songs a box is told to, by their names, in order: picked, or suggested by its look. A suggested one that
 * the story has no room for isn't among them: nobody asked for it.
 */
export function chosenSongs(project: Project, room: Room = null): string[] {
  const all = songsOf(project).map((s) => s.id);
  if (!room || howChosen(project) !== 'suggested') return all;
  return all.filter((id) => room.has(id) || !id.includes('/'));
}

/** Writes down the songs of a box. Once the last of the picked ones is gone, there is no music. */
function put(draft: Draft<Project>, songs: string[]) {
  if (songs.length) draft.theme.songs = songs;
  else {
    delete draft.theme.songs;
    if (draft.theme.music === PICKED_MUSIC) draft.theme.music = NO_MUSIC;
  }
}

/** Puts a song at the end of the order, or takes it out of it. From then on just these play. */
export function pickSong(draft: Draft<Project>, id: string, room: Room = null) {
  const now = chosenSongs(draft as Project, room);
  draft.theme.music = PICKED_MUSIC;
  const then = now.includes(id) ? now.filter((s) => s !== id) : [...now, id];
  // With twelve of their own after what is suggested there are more than the file holds. Theirs stay.
  put(draft, then.slice(-MOST_SONGS));
}

/** What the look suggests again, with their own songs after it. */
export function suggestSongs(draft: Draft<Project>) {
  delete draft.theme.music;
  put(
    draft,
    (draft.theme.songs ?? []).filter((id) => !id.includes('/')),
  );
}

export function noMusic(draft: Draft<Project>) {
  draft.theme.music = NO_MUSIC;
  delete draft.theme.songs;
}

/** Which of the three it is: only the songs somebody picked, none, or what is suggested. */
export const howChosen = ({ theme }: Project): 'picked' | 'none' | 'suggested' =>
  theme.music === PICKED_MUSIC ? 'picked' : theme.music === NO_MUSIC ? 'none' : 'suggested';

/** A song in the list they pick from. */
export interface SongRow {
  id: string;
  title: string;
  words: string | undefined;
  /** In seconds. */
  length: number;
  own: boolean;
  /** Its number in the order, from 1, when it is one of those that play. */
  number: number | undefined;
}

/** "Wonderful Tonight.mp3" is called "Wonderful Tonight". */
const nameOf = (asset: Asset) => asset.originalName?.replace(/\.[^.]*$/, '').trim() || 'Your song';

/** All there are: ours, and then every one they brought, also when it isn't picked just now. */
export function songRows(project: Project, room: Room = null): SongRow[] {
  const chosen = chosenSongs(project, room);
  const numberOf = (id: string) => chosen.indexOf(id) + 1 || undefined;
  const own = project.assets.filter(
    (a) => a.type === 'audio' && (project.theme.songs?.includes(a.id) || !isSaid(project, a.id)),
  );
  return [
    ...ourMusic().songs.map(
      ({ key, title, words, length }): SongRow => ({
        id: key,
        title,
        words,
        length,
        own: false,
        number: numberOf(key),
      }),
    ),
    ...own.map(
      (a): SongRow => ({
        id: a.id,
        title: nameOf(a),
        words: undefined,
        length: a.durationSec ?? 0,
        own: true,
        number: numberOf(a.id),
      }),
    ),
  ];
}

/** Whether there is anything to pick from. Until then the app says nothing about music. */
export const hasSongs = (project: Project): boolean => songRows(project).length > 0;

/** How loud one plays by itself, 0..1: as loud as the others, as in a story. */
export function loudnessOfSong(project: Project, id: string): number {
  const loud =
    ourMusic().songs.find((s) => s.key === id) ?? project.assets.find((a) => a.id === id)?.loud;
  return gainOf(loud && { lufs: loud.lufs }).page;
}
