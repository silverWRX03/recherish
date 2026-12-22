/**
 * Boxes as folders on the PC: the app's side of `src-tauri/src/boxes_on_pc.rs`. Rust does the work
 * and trusts nothing it is told; photos and movies are read at an address of their own
 * (`src-tauri/src/files.rs`).
 */
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { fileIn, inBrowser, names, originals, smallCopies } from './inBrowser.ts';
import { KeepError, type Keeper, type Shelf, type Trouble, troubleOf } from './keeper.ts';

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
    if (!whole && /\.tiff?$/.test(name) && (await onPC.makeCopiesAgain(id, name))) {
      whole = await working();
    }
    return whole ?? address(id, 'original', name);
  },
  async makeCopiesAgain(id, name) {
    try {
      await ask('make_copies_again', { id, name });
      return true;
    } catch {
      return false;
    }
  },
  async putSmallCopy(id, name, data) {
    await ask('put_small_copy', await data.arrayBuffer(), { headers: { box: id, name } });
  },
  smallCopy: async (id, name) =>
    (await ask<boolean>('has_small_copy', { id, name })) ? address(id, 'small', name) : null,
};

/** Where new boxes go. */
export const whereKept = () => ask<string>('where_kept');
/** Asks for another folder. Null when none was picked. */
export const keepElsewhere = () => ask<string | null>('keep_elsewhere');
/** The last change is on the disk: the window may close. */
export const allSaved = () => ask<void>('all_saved');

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
