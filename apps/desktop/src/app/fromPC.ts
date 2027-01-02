/**
 * Adding photos and movies straight from the PC, in the app: the page's side of
 * `src-tauri/src/adding.rs`. What was dropped or chosen is held there under a number. The page asks
 * the person what they want and says so; it never learns or names a path.
 */
import type { Asset } from '@recherish/schema';
import { Channel, convertFileSrc, invoke } from '@tauri-apps/api/core';
import type { Came } from './bundles.ts';
import type { Importing, ImportResult } from './importer.ts';
import { ask, onPC } from './onPC.ts';
import { type Still, stillOf, thumbName } from './smallCopies.ts';

/** Something being dragged over the window, and what was let go on it. */
export interface Drag {
  over: boolean;
  held?: number;
  /** Where on the page it was let go. */
  x?: number;
  y?: number;
  /** How many sound files it is. None when there is anything else among it. */
  sounds?: number;
}

declare global {
  interface Window {
    __recherishDrag?: (drag: Drag) => void;
  }
}

/** Hears about drags until the function it gives back is called. */
export function onDrag(hear: (drag: Drag) => void): () => void {
  window.__recherishDrag = hear;
  return () => {
    if (window.__recherishDrag === hear) delete window.__recherishDrag;
  };
}

/** Opens Windows' own chooser. Null when nothing was chosen. */
export const choose = (what: 'photos' | 'folders' | 'song') =>
  ask<number | null>('choose', { what });
export const letGo = (held: number) => ask<void>('let_go', { held });

/** What was let go of over the window: the number it is held under, and how many sounds it is when it is only those. */
export interface Held {
  held: number;
  sounds: number;
}

/** Let go of on the shelf while a box was about to open: it is for that one, and its table takes it. */
const forTheNext: Held[] = [];
export const keepForTheNext = (held: Held) => void forTheNext.push(held);
export const keptForTheNext = () => forTheNext.splice(0);

/** Copies the boxes among what was dropped onto the shelf. Empty when none of it was a box. */
export const bringIn = (held: number) => ask<string[]>('bring_in', { held });

/** Whether there is room for what is written, and how much that is. */
interface Takes {
  room: 'fits' | 'big' | 'only photos' | 'none';
  bytes: number;
}

/** What was found. By itself it says what is written when everything stays where it lies. */
interface Looked extends Takes {
  files: number;
  boxes: boolean;
  online: { photos: number; movies: number; bytes: number; zips: number; zipBytes: number };
  /** And this, when all of it is copied in. */
  copied?: Takes;
  /** Some of it is on a stick, a card or a disc, and is gone with that. */
  onStick?: boolean;
  /** The same of a large drive that hangs on a cable. */
  onDrive?: boolean;
  songs: number;
}

/** What came of it, as the app says it: the photos, and where each of them came from, in the same order. */
type Added = Omit<ImportResult, 'came' | 'songs'> & {
  assets: Asset[];
  came: Omit<Came, 'asset'>[];
};

/** What the app says while it adds photos, or saves a keepsake (`Told` in adding.rs). */
export type Told =
  | { kind: 'done'; id?: string; done: number; total: number }
  | { kind: 'show'; number: number; movie: boolean; seconds?: number }
  /** About so many seconds more, for a TV video. */
  | { kind: 'left'; seconds: number }
  /** So many movies couldn't be played, and are in the keepsake as photos. */
  | { kind: 'asPhotos'; movies: number };

/**
 * Adds what is held to a box, asking first where the person has a say (S4, V6). It stays where it lies (Decided #62),
 * unless they want it copied in: always (`how.copyIn`), or from a stick.
 */
export async function addFromPC(
  boxId: string,
  held: number,
  known: ReadonlySet<string>,
  how: Importing,
): Promise<ImportResult> {
  const stop = () => void letGo(held);
  const none = { came: [], notOpened: [], duplicates: 0, songs: 0 };
  how.stop.addEventListener('abort', stop);
  try {
    const look = (download: boolean) => ask<Looked>('look_through', { held, id: boxId, download });
    let found = await look(false);
    const nothing = (why: ImportResult['ended']): ImportResult => ({ ...none, ended: why });
    if (found.boxes) return nothing('a box');

    // Nobody can say what is in a zip before it is here.
    let skipped = false;
    if (found.online.zips > 0) {
      const yes = await how.ask({
        words: 'Some of this is still online. Download it?',
        more: `About ${size(found.online.zipBytes)}.`,
        yes: 'Download',
        no: 'Skip',
      });
      if (how.stop.aborted) return nothing('stopped');
      if (yes) found = await look(true);
      else skipped = true;
    }
    const { photos, movies } = found.online;
    if (photos + movies > 0) {
      const what = counted(photos, movies);
      const is = photos + movies === 1 ? 'is' : 'are';
      const it = photos + movies === 1 ? 'it' : 'them';
      const yes = await how.ask({
        words: `${what} ${is} still online. Download ${it}?`,
        more: `About ${size(found.online.bytes)}.`,
        yes: 'Download',
        no: 'Skip',
      });
      if (how.stop.aborted) return nothing('stopped');
      if (!yes) {
        found = await ask<Looked>('leave_out', { held, movies: false, id: boxId });
        skipped = true;
      }
    }
    // They know why there is nothing to add.
    if (skipped && found.files === 0) return nothing('stopped');
    let copyIn = how.copyIn ?? false;
    const { onStick, onDrive } = found;
    if (!copyIn && (onStick || onDrive) && found.copied && found.copied.room !== 'none') {
      copyIn = await how.ask({
        words: `These are on a ${onStick ? 'stick' : 'USB drive'}. Copy them in?`,
        more: `About ${size(found.copied.bytes)}.`,
        yes: 'Copy them',
        no: 'Leave them',
      });
      if (how.stop.aborted) return nothing('stopped');
    }
    const { room, bytes } = (copyIn && found.copied) || found;
    if (room === 'none') return nothing('no room');
    if (room === 'only photos') {
      const yes = await how.ask({
        words: 'There’s only room for the photos.',
        more: 'The movies need more than this PC has free.',
        yes: 'Add photos',
        no: 'Not now',
      });
      if (!yes || how.stop.aborted) return nothing('stopped');
      found = await ask<Looked>('leave_out', { held, movies: true, id: boxId });
    } else if (room === 'big') {
      const yes = await how.ask({
        words: `These need about ${size(bytes)} of space.`,
        yes: 'Add them',
        no: 'Not now',
      });
      if (!yes || how.stop.aborted) return nothing('stopped');
    }

    const tell = new Channel<Told>((told) => {
      if (told.kind === 'show') void showPicture(told.number, told.movie, told.seconds);
      else if (told.kind === 'done') {
        how.onCount?.(told.done, told.total);
        if (told.id) void landed(boxId, told.id, how);
      }
    });
    const adding = { held, id: boxId, known: [...known], copyIn, tell };
    const { assets, came, ...result } = await ask<Added>('add_held', adding);
    const { songs } = found;
    return { ...result, songs, came: assets.map((asset, i) => ({ asset, ...came[i] })) };
  } catch (err) {
    // Stopped between two steps: what was held is let go of already.
    if (how.stop.aborted) return { ...none, ended: 'stopped' };
    throw err;
  } finally {
    how.stop.removeEventListener('abort', stop);
    stop();
  }
}

/** A print lands on the pile. */
async function landed(boxId: string, assetId: string, how: Importing) {
  const url = await onPC.smallCopy(boxId, thumbName(assetId, 160)).catch(() => null);
  if (url) how.onPhoto?.(url);
}

/**
 * Edge can open a few things the app itself can't yet: a movie, to take a still from, and some newer
 * photos. The picture goes back as a JPEG; an empty one means it won't open here either.
 */
export async function showPicture(number: number, movie: boolean, recorded: number | undefined) {
  const url = `${convertFileSrc('', 'box')}arriving/${number}`;
  let picture = new ArrayBuffer(0);
  let seconds = 0;
  try {
    const still = movie ? await stillOf(url, recorded) : await photoFrom(url);
    if (still) {
      seconds = still.durationSec;
      const jpeg = await still.picture.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
      picture = await jpeg.arrayBuffer();
    }
  } catch (err) {
    console.warn('no picture to be had', err);
  }
  await invoke('give_picture', picture, {
    headers: { number: String(number), seconds: String(seconds) },
  });
}

async function photoFrom(url: string): Promise<Still> {
  const answer = await fetch(url);
  const bitmap = await createImageBitmap(await answer.blob());
  const picture = new OffscreenCanvas(bitmap.width, bitmap.height);
  picture.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { picture, width: picture.width, height: picture.height, durationSec: 0 };
}

/** "38 photos", "1 movie", "38 photos and 2 movies". */
export function counted(photos: number, movies: number): string {
  const some = (n: number, one: string) =>
    `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
  const parts = [photos && some(photos, 'photo'), movies && some(movies, 'movie')];
  return parts.filter(Boolean).join(' and ');
}

/** "12 GB", "340 MB": as people say it, never less than 1 MB. */
export function size(bytes: number): string {
  const mb = bytes / 2 ** 20;
  if (mb < 1000) return `${Math.max(1, Math.round(mb))} MB`;
  const gb = mb / 1024;
  return `${gb < 10 ? Math.round(gb * 10) / 10 : Math.round(gb)} GB`;
}
