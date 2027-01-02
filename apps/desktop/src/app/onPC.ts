/**
 * Boxes as folders on the PC: the app's side of `src-tauri/src/boxes_on_pc.rs`. Rust does the work
 * and trusts nothing it is told; photos and movies are read at an address of their own
 * (`src-tauri/src/files.rs`).
 */
import type { Plays } from '@recherish/keepsake';
import type { Asset } from '@recherish/schema';
import { Channel, convertFileSrc, invoke } from '@tauri-apps/api/core';
import { fileIn, inBrowser, names, originals, smallCopies } from './inBrowser.ts';
import {
  type CopiedIn,
  type FoundMessage,
  KeepError,
  type Keeper,
  type PartOfMovie,
  type Shelf,
  type Trouble,
  troubleOf,
} from './keeper.ts';
import type { Told } from './smooth.ts';

/** A movie can be gigabytes: it goes over in pieces. */
const PIECE = 4 << 20;

export async function ask<T>(...what: Parameters<typeof invoke>): Promise<T> {
  try {
    return await invoke<T>(...what);
  } catch (err) {
    const { kind, more } = (err ?? {}) as { kind?: Trouble; more?: string };
    throw new KeepError(kind ?? 'failed', more ?? String(err));
  }
}

const address = (id: string, kind: 'original' | 'small', name: string) =>
  `${convertFileSrc('', 'box')}${id}/${kind}/${name}`;

/** The part of a movie as the app is told it: whole thousandths of a second, and never less of it. */
const inThousandths = (part: PartOfMovie) => ({
  name: part.name,
  from: Math.floor(part.startSec * 1000),
  to: Math.ceil(part.endSec * 1000),
  louder: part.louder,
});

type ToPlay = { kind: 'original' | 'small'; name: string };

export const onPC: Keeper = {
  async list() {
    moved ??= moveIn();
    await moved;
    return ask<Shelf>('list_boxes');
  },
  make: (_, text) => ask('make_box', { text }),
  open: (id) => ask('open_box', { id }),
  save: (id, text) => ask('save_box', { id, text }),
  throwAway: (id, forGood) => ask('throw_away', { id, forGood }),
  takeOff: (id) => ask('take_off', { id }),
  async putOriginal(id, name, data) {
    const ticket = await ask<number>('begin_original', { id });
    try {
      for (let at = 0; at < data.size; at += PIECE) {
        const piece = await data.slice(at, at + PIECE).arrayBuffer();
        await ask('add_to_original', piece, { headers: { ticket: String(ticket) } });
      }
    } catch (err) {
      await ask('finish_original', { ticket }).catch(() => undefined);
      throw err;
    }
    await ask('finish_original', { ticket, name });
  },
  original: async (id, name) => address(id, 'original', name),
  async wholePhoto(id, name) {
    // A scan is shown from its working copy: Edge can't open the scan itself.
    const working = () => onPC.smallCopy(id, name.replace(/\.\w+$/, '-full.jpg'));
    let whole = await working();
    if (!whole && /\.tiff?$/.test(name)) {
      await onPC.makeCopiesAgain(id, name, true);
      whole = await working();
    }
    return whole ?? address(id, 'original', name);
  },
  async movie(id, part, anyway) {
    const shown = inThousandths(part);
    const file = await ask<ToPlay | null>('movie_to_play', { id, shown, anyway });
    if (!file) return null;
    // Made again under the same name, it is another movie to Edge only at another address.
    const src = `${address(id, file.kind, file.name)}${anyway ? '?again' : ''}`;
    if (file.kind === 'original') return { src, startSec: 0, endSec: Number.POSITIVE_INFINITY };
    return { src, startSec: shown.from / 1000, endSec: shown.to / 1000 };
  },
  moviesSoon(id, parts) {
    void ask('movies_soon', { id, shown: parts.map(inThousandths) }).catch(() => undefined);
  },
  strip(id, name, { moments, sharp }, tell, stop) {
    const wanted = { moments: moments.map((sec) => Math.round(sec * 1000)), sharp };
    return new Promise((resolve, reject) => {
      const told = new Channel<{ at: number; name: string } | null>((still) => {
        if (!still) resolve();
        else if (!stop.aborted) tell(still.at / 1000, address(id, 'small', still.name));
      });
      ask('strip', { id, asset: name, wanted, tell: told }).catch(reject);
    });
  },
  async sceneStill(id, name, sec) {
    const still = await ask<string | null>('scene_still', {
      id,
      asset: name,
      at: Math.floor(sec * 1000),
    });
    return still && address(id, 'small', still);
  },
  leaveStrip: () => void ask('strip_left').catch(() => undefined),
  async sound(id, shown, anyway) {
    const file = await ask<ToPlay | null>('sound_to_play', { id, shown, anyway });
    return file && `${address(id, file.kind, file.name)}${anyway ? '?again' : ''}`;
  },
  async makeCopiesAgain(id, name, large) {
    try {
      await ask('make_copies_again', { id, name, large });
      return true;
    } catch (err) {
      return troubleOf(err) === 'gone' && 'nowhere';
    }
  },
  keepShown(id, files, all) {
    const shown = files.map(({ name, part, still }) =>
      part ? inThousandths({ name, ...part }) : { name, still },
    );
    return ask<CopiedIn>('keep_shown', { id, shown, all });
  },
  async putSmallCopy(id, name, data) {
    await ask('put_small_copy', await data.arrayBuffer(), { headers: { box: id, name } });
  },
  smallCopy: async (id, name) =>
    (await ask<boolean>('has_small_copy', { id, name })) ? address(id, 'small', name) : null,
  async smallCopyData(id, name) {
    const copy = await fetch(address(id, 'small', name));
    return copy.ok ? copy.blob() : null;
  },
  async speak(id, nodeId, afterSec) {
    const afterMs = afterSec === undefined ? null : Math.round(afterSec * 1000);
    const message = await ask<number>('message_begin', { id, nodeId, afterMs });
    return {
      more: (samples) =>
        ask('message_more', samples.buffer, { headers: { message: String(message) } }),
      done: () => ask<Asset | null>('message_done', { message }),
      leftOff: () => ask('message_left_off', { message }),
    };
  },
  messagesFound: async (id) => {
    type Found = FoundMessage & { afterMs: number | null };
    const found = (await ask<Found[] | null>('messages_found', { id })) ?? [];
    return found.map(({ nodeId, asset, afterMs }) => ({
      nodeId,
      asset,
      ...(typeof afterMs === 'number' ? { afterSec: afterMs / 1000 } : {}),
    }));
  },
  bringSound: (id, held, nodeId) =>
    ask<Asset>('sound_from_file', { id, held, nodeId: nodeId ?? null }),
  closed: (id) => ask('box_closed', { id }),
};

/** Stops the keepsake being saved, and leaves nothing of it. */
export const stopSavingOnPC = () => ask<void>('stop_saving');
/**
 * Whether a TV video of this box was begun and not finished, and how often it was to play. With `story`
 * (`fingerprintOf`), only if it is of that very story; if not, what there is of it is let go.
 */
export const unfinishedVideo = (id: string, story?: string) =>
  ask<Plays | null>('unfinished_video', { id, story: story ?? null });
/** Whether this PC is certainly a laptop. */
export const onLaptop = () => ask<boolean>('on_laptop');
/** Whether there is anything of it to go on with. */
export const videoKept = (id: string) => ask<boolean>('video_kept', { id });
/** Lets go of what there is of it. */
export const forgetVideo = (id: string) => ask<void>('forget_video', { id });
/** They want to close although the video isn't finished. What there is of it is kept. */
export const closeAnyway = () => ask<void>('close_anyway');
/** Opens the keepsake folder that was saved last. A test hears which one instead. */
export const showSaved = () => ask<string | null>('show_saved');

/** Opens Windows' own page about who may use the microphone. A test hears which one instead. */
export const openMicrophoneSettingsOnPC = () => ask<string | null>('open_microphone_settings');

/** Where new boxes go. */
export const whereKept = () => ask<string>('where_kept');
/** Opens that folder in Windows' own window for folders. A test hears which one instead. */
export const showKept = () => ask<string | null>('show_kept');
/** Asks for another folder. Null when none was picked. */
export const keepElsewhere = () => ask<string | null>('keep_elsewhere');
/** Puts what went wrong in a file on the desktop, and answers what it is called there. */
export const saveReport = () => ask<string>('save_report');
/** Notes how smoothly a story played, for that report. */
export const noteWatchOnPC = (watch: Told) => ask<void>('note_watch', { watch });
/** Whether movies are being copied just now. */
export const isCopyingOnPC = () => ask<boolean>('is_copying');
/** The window fills its screen, or the TV's when the keepsake keeps playing and there is one. */
export const fillScreenOnPC = (keep: boolean) => ask<void>('fill_screen', { keep });
/** The window goes back to where it was, and how it was. */
export const giveScreenBackOnPC = () => ask<void>('give_screen_back');
/** Whether the PC and its screen may go to sleep. */
export const stayAwakeOnPC = (on: boolean) => ask<boolean>('stay_awake', { on });
/** The last change is on the disk: the window may close. */
export const allSaved = () => ask<void>('all_saved');
/** Everything there was is on the disk, or can't be: Windows may end the app. */
export const savedForNow = () => ask<void>('saved_for_now');
/** The last change couldn't be saved: the window comes back, and doesn't close. */
export const stayOpen = () => ask<void>('stay_open');

let moved: Promise<void> | undefined;

/**
 * Boxes made before they were folders (milestone 2.0) are still in the window's own storage. Each is
 * moved into a folder, and let go there only when all of it has arrived. One that can't be moved
 * stays where it is, and is tried again next time.
 */
async function moveIn(): Promise<void> {
  for (const id of await names(['boxes'], 'directory')) {
    try {
      const { text } = await inBrowser.open(id);
      await onPC.make(id, text).catch((err) => {
        // It got this far before.
        if (troubleOf(err) !== 'already here') throw err;
      });
      for (const name of await names(originals(id), 'file')) {
        await onPC.putOriginal(id, name, await fileIn(originals(id), name));
      }
      for (const name of await names(smallCopies(id), 'file')) {
        await onPC.putSmallCopy(id, name, await fileIn(smallCopies(id), name));
      }
      await inBrowser.throwAway(id, true);
    } catch (err) {
      console.warn(`box ${id} could not be moved`, err);
    }
  }
}
