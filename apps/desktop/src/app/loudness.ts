/**
 * How loud each home movie, message and song in the open box is: measured once by the app
 * (`src-tauri/src/loudness.rs`), in the background, and written into the box's file. Nobody sees it happen,
 * and it is no step that Undo takes back.
 */
import type { Asset, Loud } from '@recherish/schema';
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

/** The assets of the box, or null when it isn't open any more. */
function assetsOf(boxId: string): readonly Asset[] | null {
  const { project } = useApp.getState();
  return project?.projectId === boxId ? project.assets : null;
}

/** Measures what isn't yet, for as long as the box is open. `held`: nothing may change in it just now. */
export function measure(boxId: string, held: () => boolean): () => void {
  /** Null for one that can't be measured: it is tried again when the box is next opened. */
  const known = new Map<string, Loud | null>();
  let open = true;
  let wake: () => void = () => undefined;
  const until = (ms?: number) =>
    new Promise<void>((done) => {
      wake = done;
      if (ms !== undefined) setTimeout(done, ms);
    });
  const unsubscribe = useApp.subscribe(({ project }, before) => {
    if (project?.assets !== before.project?.assets) wake();
  });

  const unwritten = () =>
    (assetsOf(boxId) ?? []).some((asset) => !isMeasured(asset) && known.get(asset.id));

  /** False when it has to wait. */
  const write = async (): Promise<boolean> => {
    if (held() || (await waitsForVideo(boxId))) return false;
    // While that was asked, they may have pressed something.
    if (!open || held()) return false;
    useApp.setState(({ project }) => {
      if (project?.projectId !== boxId) return {};
      return {
        project: produce(project, ({ assets }) => {
          for (const asset of assets) {
            const loud = known.get(asset.id);
            if (loud && !isMeasured(asset)) asset.loud = loud;
          }
        }),
      };
    });
    return true;
  };

  const work = async () => {
    let written = performance.now();
    while (open) {
      const next = assetsOf(boxId)?.find(
        (asset) => asset.type !== 'image' && !isMeasured(asset) && !known.has(asset.id),
      );
      if (next) {
        const loud = await howLoud(boxId, next);
        if (!open) return;
        known.set(next.id, loud);
      }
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

/** A movie measured by an older Recherish, which didn't listen for pauses, is measured once more. */
const isMeasured = ({ type, loud }: Asset) =>
  loud !== undefined && (type !== 'video' || loud.lufs === undefined || loud.pauses !== undefined);

async function howLoud(id: string, asset: Asset): Promise<Loud | null> {
  try {
    const { until, ...loud } = await ask<Loud>('loudness', { id, asset: fileOf(asset) });
    // Where a song dies away matters. Of a movie it matters where somebody stops for a moment.
    if (asset.type === 'audio') return until === undefined ? loud : { ...loud, until };
    return loud.lufs === undefined ? loud : { ...loud, pauses: loud.pauses ?? [] };
  } catch (err) {
    console.warn('could not be measured', asset.id, err);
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
