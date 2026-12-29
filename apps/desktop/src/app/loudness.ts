/**
 * How loud each home movie, message and song in the open box is, and where the beat of each song of their own is:
 * found once by the app (`src-tauri/src/loudness.rs`), in the background, and written into the box's file. Nobody
 * sees it happen, and it is no step that Undo takes back.
 */
import type { Asset, Beat, Loud, Project } from '@recherish/schema';
import { produce } from 'immer';
import { useEffect, useRef } from 'react';
import { fault } from './faults.ts';
import { ask, unfinishedVideo } from './onPC.ts';
import { useSaving } from './saving.ts';
import { keptOnPC } from './storage.ts';
import { useApp } from './store.ts';

/** What is known by then is written together, this often: each time the whole box is saved. */
const WRITE_EVERY_MS = 10_000;
/** How soon it is tried again when it couldn't be written just then. */
const TRY_AGAIN_MS = 3_000;

const fileOf = (asset: Asset) => asset.path.split('/').at(-1) as string;

/** The box, or null when it isn't open any more. */
function boxOf(boxId: string): Project | null {
  const { project } = useApp.getState();
  return project?.projectId === boxId ? project : null;
}

/** Measures what isn't yet, for as long as the box is open. `held`: nothing may change in it just now. */
export function measure(boxId: string, held: () => boolean): () => void {
  /** Null for one that can't be measured: it is tried again when the box is next opened. */
  const known = new Map<string, Loud | null>();
  const beats = new Map<string, Beat | null>();
  let open = true;
  let wake: () => void = () => undefined;
  const until = (ms?: number) =>
    new Promise<void>((done) => {
      wake = done;
      if (ms !== undefined) setTimeout(done, ms);
    });
  const unsubscribe = useApp.subscribe(({ project }, before) => {
    const now = project?.theme.songs;
    if (project?.assets !== before.project?.assets || now !== before.project?.theme.songs) wake();
  });

  /**
   * What was found of this one and isn't in the box yet. Once it is there it is written, however little it says: an
   * answer without all that is asked for would be written again and again.
   */
  const found = (asset: Asset) => {
    const loud = known.get(asset.id);
    return loud && !isMeasured(asset) && asset.loud !== loud ? loud : undefined;
  };
  const unwritten = () =>
    (boxOf(boxId)?.assets ?? []).some((a) => found(a) || (!a.beat && beats.get(a.id)));

  /** False when it has to wait. */
  const write = async (): Promise<boolean> => {
    if (held() || (await waitsForVideo(boxId))) return false;
    // While that was asked, they may have pressed something.
    if (!open || held()) return false;
    useApp.setState(({ project }) => {
      if (project?.projectId !== boxId) return {};
      return {
        project: produce(project, ({ assets }) => {
          project.assets.forEach((was, i) => {
            const asset = assets[i] as Asset;
            const loud = found(was);
            if (loud) asset.loud = loud;
            const beat = beats.get(was.id);
            if (beat && !was.beat) asset.beat = beat;
          });
        }),
      };
    });
    return true;
  };

  const work = async () => {
    let written = performance.now();
    while (open) {
      const { assets = [], theme } = boxOf(boxId) ?? {};
      // How loud things are comes first: that is quickly found, and heard at once.
      const loudNext = assets.find(
        (asset) => asset.type !== 'image' && !isMeasured(asset) && !known.has(asset.id),
      );
      const next =
        loudNext ?? assets.find((a) => theme?.songs?.includes(a.id) && !a.beat && !beats.has(a.id));
      if (loudNext) known.set(loudNext.id, await howLoud(boxId, loudNext));
      else if (next) beats.set(next.id, await beatOf(boxId, next));
      if (!open) return;
      const wants = unwritten() && (!next || performance.now() - written > WRITE_EVERY_MS);
      if (wants) {
        const done = await write();
        if (done) written = performance.now();
        else if (!next) await until(TRY_AGAIN_MS);
      } else if (!next) {
        await until();
      }
    }
  };
  void work().catch((err) => fault('loudness', err));
  return () => {
    open = false;
    unsubscribe();
    wake();
    void ask('loudness_left', { id: boxId }).catch((err) => fault('loudnessLeft', err));
  };
}

/**
 * What an older Recherish measured is measured once more: it didn't listen for the pauses in a movie, nor for where a
 * song fades.
 */
const isMeasured = ({ type, loud }: Asset) =>
  loud !== undefined &&
  (loud.lufs === undefined || (type === 'video' ? loud.pauses : loud.thins) !== undefined);

async function howLoud(id: string, asset: Asset): Promise<Loud | null> {
  try {
    const { from, thins, until, ...loud } = await ask<Loud>('loudness', {
      id,
      asset: fileOf(asset),
    });
    // Where a song is first heard and dies away matters. Of a movie it matters where somebody stops for a moment.
    if (asset.type === 'audio') {
      return {
        ...loud,
        ...(from === undefined ? {} : { from }),
        ...(thins === undefined ? {} : { thins }),
        ...(until === undefined ? {} : { until }),
      };
    }
    return loud.lufs === undefined ? loud : { ...loud, pauses: loud.pauses ?? [] };
  } catch (err) {
    console.warn('could not be measured', asset.id, err);
    return null;
  }
}

async function beatOf(id: string, asset: Asset): Promise<Beat | null> {
  try {
    const { at, bars } = await ask<Beat>('beats', { id, asset: fileOf(asset) });
    return { at, bars };
  } catch (err) {
    console.warn('its beat could not be found', asset.id, err);
    return null;
  }
}

/**
 * Whether a video of this box is being made, or was broken off and may still be finished. That is only possible
 * while the box sounds exactly as it did (`fingerprintOf`).
 */
async function waitsForVideo(boxId: string): Promise<boolean> {
  const { now } = useSaving.getState();
  if (now && now.step !== 'saved' && now.boxId === boxId) return true;
  return (await unfinishedVideo(boxId).catch(() => null)) !== null;
}

/** While a box is on the table. Nothing is written into it while it is `watched`: the story would jump. */
export function useLoudness(boxId: string, watched: boolean): void {
  const held = useRef(watched);
  held.current = watched;
  useEffect(() => (keptOnPC ? measure(boxId, () => held.current) : undefined), [boxId]);
}
