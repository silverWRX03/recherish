/**
 * Messages in a browser, for development and the browser tests; the app has `src-tauri/src/messages.rs`.
 *
 *   boxes/<projectId>/media/recording/<number>/<n>        what is being said, a piece at a time
 *   boxes/<projectId>/media/recording/<number>/note.json  on which photo, until the box is saved with it
 */
import type { Asset } from '@recherish/schema';
import { dir, fileIn, names, originals, read, writeFile } from './inBrowser.ts';
import { type FoundMessage, KeepError, type Keeper, type Speaking } from './keeper.ts';
import { fingerprint } from './sha256.ts';

const RATE = 48_000;
const NOTE = 'note.json';
const ENDING = /\.(wav|mp3|m4a|m4b|aac|ogg|oga|opus|flac|weba)$/i;

const recording = (id: string) => ['boxes', id, 'media', 'recording'];

/** A WAV with so many bytes of one voice, 48,000 times a second in 16 bits: what it says before them. */
function headOf(bytes: number): ArrayBuffer {
  const head = new DataView(new ArrayBuffer(44));
  const words = (at: number, text: string) => {
    for (const [i, c] of [...text].entries()) head.setUint8(at + i, c.charCodeAt(0));
  };
  words(0, 'RIFF');
  head.setUint32(4, 36 + bytes, true);
  words(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  words(36, 'data');
  head.setUint32(40, bytes, true);
  return head.buffer;
}

const seconds = (long: number) => Math.floor(long * 1000) / 1000;

async function keep(id: string, sound: Blob, ending: string): Promise<Asset> {
  const contentHash = await fingerprint(sound);
  const own = `a${contentHash.slice(0, 20)}`;
  await writeFile(await dir(originals(id)), `${own}.${ending}`, sound);
  const path = `media/originals/${own}.${ending}`;
  return { id: own, type: 'audio', path, dateSource: 'unknown', contentHash };
}

type Where = Pick<FoundMessage, 'nodeId' | 'afterSec'>;

/** Puts the pieces together, and remembers what came of it until the box is saved. */
async function finish(id: string, number: string, where: Where): Promise<Asset | null> {
  const folder = [...recording(id), number];
  const pieces = (await names(folder, 'file')).filter((n) => n !== NOTE);
  pieces.sort((a, b) => Number(a) - Number(b));
  const said = await Promise.all(pieces.map((n) => fileIn(folder, n)));
  const bytes = said.reduce((n, p) => n + p.size, 0);
  if (!bytes) {
    await forget(id, number);
    return null;
  }
  const wav = new Blob([headOf(bytes), ...said], { type: 'audio/wav' });
  const asset = { ...(await keep(id, wav, 'wav')), durationSec: seconds(bytes / 2 / RATE) };
  const there = await dir(folder);
  await writeFile(there, NOTE, JSON.stringify({ ...where, asset }));
  for (const n of pieces) await there.removeEntry(n);
  return asset;
}

const forget = async (id: string, number: string) =>
  (await dir(recording(id))).removeEntry(number, { recursive: true });

/** The box has been saved: the messages it holds are safe there, and don't come back once they are removed. */
export async function savedInBrowser(id: string, text: string): Promise<void> {
  for (const number of await names(recording(id), 'directory')) {
    if (going.has(number)) continue;
    try {
      const note = await fileIn([...recording(id), number], NOTE).then((f) => f.text());
      const { asset } = JSON.parse(note) as { asset?: Asset };
      if (asset && text.includes(asset.path)) await forget(id, number);
    } catch {
      // Being written at this moment, or gone already: the next save sees to it.
    }
  }
}

/** What is being said now. */
const going = new Set<string>();

/** The last search for what was said and is in no box. */
let looking: Promise<unknown> = Promise.resolve();

async function findIn(id: string): Promise<FoundMessage[]> {
  const found: FoundMessage[] = [];
  const box = await read(id);
  for (const number of await names(recording(id), 'directory')) {
    if (going.has(number)) continue;
    const note = await fileIn([...recording(id), number], NOTE).then((f) => f.text());
    const { asset, ...where } = JSON.parse(note) as Where & { asset?: Asset };
    if (asset && box.includes(asset.path)) {
      await forget(id, number);
      continue;
    }
    const said = asset ?? (await finish(id, number, where));
    if (said) found.push({ ...where, asset: said });
  }
  return found;
}

export const spokenInBrowser: Pick<Keeper, 'speak' | 'messagesFound' | 'bringSound' | 'closed'> = {
  async speak(id, nodeId, afterSec): Promise<Speaking> {
    const where = { nodeId, afterSec };
    // Only in a box that is there.
    await read(id);
    const number = crypto.randomUUID();
    const folder = await dir([...recording(id), number]);
    await writeFile(folder, NOTE, JSON.stringify(where));
    going.add(number);
    let pieces = 0;
    return {
      async more(samples) {
        try {
          await writeFile(folder, String(pieces++), new Blob([samples]));
        } catch (err) {
          const full = err instanceof DOMException && err.name === 'QuotaExceededError';
          throw new KeepError(full ? 'no room' : 'failed', String(err));
        }
      },
      done: () => finish(id, number, where).finally(() => going.delete(number)),
      leftOff: () => forget(id, number).finally(() => going.delete(number)),
    };
  },

  messagesFound(id) {
    // One after the other: in development the page asks twice at once, and each would finish what the other is at.
    const found = looking.then(() => findIn(id));
    looking = found.catch(() => undefined);
    return found;
  },

  async bringSound(id, from, nodeId) {
    const ending = from instanceof File && ENDING.exec(from.name)?.[1]?.toLowerCase();
    if (!(from instanceof File) || !ending) throw new KeepError('failed', 'not a sound');
    const durationSec = await lasts(from);
    const originalName = from.name.slice(0, 200);
    const asset = { ...(await keep(id, from, ending)), originalName, durationSec };
    if (nodeId) {
      const note = JSON.stringify({ nodeId, asset });
      await writeFile(await dir([...recording(id), crypto.randomUUID()]), NOTE, note);
    }
    return asset;
  },

  /** The browser has no bin, so nothing goes. */
  closed: async () => undefined,
};

/** How long a sound is. It fails when there is nothing to hear in it. */
async function lasts(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((done, fail) => {
      const sound = new Audio();
      sound.preload = 'metadata';
      const no = () => fail(new KeepError('failed', `${file.name} can't be heard`));
      sound.onerror = no;
      sound.onloadedmetadata = () =>
        Number.isFinite(sound.duration) && sound.duration > 0
          ? done(seconds(sound.duration))
          : no();
      sound.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
