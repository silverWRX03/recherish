/**
 * The songs that come with the app (`songs/`), which of them a box has, and the family's own (Decided #33).
 * While `songs/` is empty nothing here shows, and keepsakes sound as they did before.
 */
import type { SongSheet } from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import { loadSets, NO_MUSIC, type SongSet, setFor, songsFor } from '@recherish/themes';
import { convertFileSrc } from '@tauri-apps/api/core';
import type { Draft } from 'immer';
import { useCallback, useMemo } from 'react';
import { fault } from './faults.ts';
import { bringSound, keptOnPC, troubleOf } from './storage.ts';
import { useApp } from './store.ts';

declare global {
  interface Window {
    /** Made-up songs for a test: what is in their sheets, by path. */
    __recherishSongs?: Record<string, unknown>;
  }
}

/** Their sheets go into the app; the songs themselves lie beside it. */
const sheets = import.meta.glob('../../../../songs/*/*.json', { eager: true, import: 'default' });

const loaded = new Map<object, readonly SongSet[]>();

export function songSets(): readonly SongSet[] {
  const files = window.__recherishSongs ?? sheets;
  let sets = loaded.get(files);
  if (!sets) {
    const read = loadSets(files);
    for (const problem of read.problems) fault('songSheet', problem);
    sets = read.sets;
    loaded.set(files, sets);
  }
  return sets;
}

/** What a box is told to. */
export const songsOf = (project: Project): SongSheet[] => songsFor(project, songSets());

/** Where the file of one of our songs is ("warm/first-light"). Null when the app doesn't have it. */
export function songAddress(id: string): string | null {
  const [set, song] = id.split('/');
  const known = songSets().find((s) => s.id === set);
  if (!known || !Object.values(known.songs).some((s) => s.id === song)) return null;
  return `${keptOnPC ? convertFileSrc('', 'box') : '/'}songs/${id}.m4a`;
}

// ---- A song of their own ----------------------------------------------------------------------------

/** As many as a box's file holds. */
export const MOST_SONGS = 12;

/** Brings in a song they dropped on the table: a file in a browser, what is held in the app. */
export async function addSong(from: File | number): Promise<void> {
  const { project: box, setProblem } = useApp.getState();
  if (!box) return;
  let asset: Asset;
  try {
    asset = await bringSound(box.projectId, from);
  } catch (err) {
    fault('song', err);
    const full = troubleOf(err) === 'no room';
    setProblem(full ? 'This PC is full.' : 'That song couldn’t be added.');
    return;
  }
  const { project, commit } = useApp.getState();
  // They have gone back to the boxes, or to another one.
  if (project?.projectId !== box.projectId) return;
  const songs = project.theme.songs ?? [];
  if (songs.length >= MOST_SONGS && !songs.includes(asset.id)) {
    setProblem(`There’s room for ${MOST_SONGS} songs.`);
    return;
  }
  commit('Add a song', (draft) => {
    laySong(draft, asset);
  });
  setProblem('Your song ends the story. Online, this song may be muted.');
}

/** Lays a song they brought at the end of the story. Whoever brings one wants to hear music. */
export function laySong(draft: Draft<Project>, asset: Asset) {
  if (!draft.assets.some((a) => a.id === asset.id)) draft.assets.push(asset);
  const others = (draft.theme.songs ?? []).filter((id) => id !== asset.id);
  draft.theme.songs = [...others, asset.id];
  if (draft.theme.music === NO_MUSIC) delete draft.theme.music;
}

/** Takes one out again, and its file with it unless it is also a message on a photo. */
export function takeOutSong(draft: Draft<Project>, id: string) {
  const others = (draft.theme.songs ?? []).filter((s) => s !== id);
  if (others.length) draft.theme.songs = others;
  else delete draft.theme.songs;
  const said = draft.nodes.some((n) => n.back?.voiceAssetId === id);
  if (!said) draft.assets = draft.assets.filter((a) => a.id !== id);
}

/** "Wonderful Tonight.mp3" is called "Wonderful Tonight". */
const nameOf = (asset: Asset | undefined) =>
  asset?.originalName?.replace(/\.[^.]*$/, '').trim() || 'Your song';

// ---- The gear menu ----------------------------------------------------------------------------------

export interface MusicProps {
  current: string | undefined;
  options: { id: string; name: string }[];
  choose: (id: string) => void;
  own: { id: string; name: string }[];
  takeOut: (id: string) => void;
}

/** What the gear menu says about music. Nothing, as long as there is none. */
export function useMusic(project: Project): MusicProps | undefined {
  const commit = useApp((s) => s.commit);
  const choose = useCallback(
    (id: string) =>
      commit('Choose music', (draft) => {
        draft.theme.music = id;
      }),
    [commit],
  );
  const takeOut = useCallback(
    (id: string) =>
      commit('Take the song out', (draft) => {
        takeOutSong(draft, id);
      }),
    [commit],
  );
  return useMemo(() => {
    const sets = songSets();
    const own = (project.theme.songs ?? []).map((id) => ({
      id,
      name: nameOf(project.assets.find((a) => a.id === id)),
    }));
    if (!sets.length && !own.length) return undefined;
    const options = sets.map(({ id, name }) => ({ id, name }));
    return {
      current: project.theme.music === NO_MUSIC ? NO_MUSIC : setFor(project, sets)?.id,
      options: sets.length ? [...options, { id: NO_MUSIC, name: 'None' }] : [],
      choose,
      own,
      takeOut,
    };
  }, [project, choose, takeOut]);
}
