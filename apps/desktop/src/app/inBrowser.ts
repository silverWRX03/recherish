/**
 * Boxes in the browser's private file area (OPFS), for development and the browser tests:
 *
 *   boxes/<projectId>/project.json            precious: the box itself
 *   boxes/<projectId>/media/originals/<file>  precious: copied-in originals (Decided #10)
 *   cache/<projectId>/<assetId>-<size>.jpg    rebuildable: thumbnails (S2)
 */
import { isLeftOut } from '@recherish/autobuilder';
import { type Project, parseProject } from '@recherish/schema';
import type { BoxSummary, Keeper } from './keeper.ts';
import { savedInBrowser, spokenInBrowser } from './spokenInBrowser.ts';
import { leaveFilms, stillsFrom } from './stillsFromVideo.ts';

const FILE = 'project.json';

let rootPromise: Promise<FileSystemDirectoryHandle> | null = null;
function root(): Promise<FileSystemDirectoryHandle> {
  rootPromise ??= navigator.storage.getDirectory();
  return rootPromise;
}

export async function dir(path: string[], create = true): Promise<FileSystemDirectoryHandle> {
  let d = await root();
  for (const part of path) d = await d.getDirectoryHandle(part, { create });
  return d;
}

/** Writes a whole file and swaps it in only when complete, so nothing ever sees half a file (S7). */
export async function writeFile(d: FileSystemDirectoryHandle, name: string, data: Blob | string) {
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

async function readFile(d: FileSystemDirectoryHandle, name: string): Promise<File> {
  const fh = await d.getFileHandle(name);
  return fh.getFile();
}

export async function read(id: string): Promise<string> {
  return (await readFile(await dir(['boxes', id], false), FILE)).text();
}

function summary(p: Project): BoxSummary {
  // A photo rather than a movie, and either rather than one they left out.
  const prints = p.nodes.filter((n) => n.kind !== 'note');
  const there = prints.filter((n) => !isLeftOut(n));
  const cover = [there, prints]
    .flatMap((some) => [some.find((n) => n.kind === 'photo'), some[0]])
    .find(Boolean);
  const count = (type: 'image' | 'video') => p.assets.filter((a) => a.type === type).length;
  return {
    id: p.projectId,
    title: p.meta.title,
    subjects: p.meta.subjects,
    updatedAt: p.meta.updatedAt,
    photoCount: count('image'),
    movieCount: count('video'),
    coverAssetId: cover?.assetId,
    coverTurns: cover?.quarterTurns ?? 0,
  };
}

const save = async (id: string, text: string) => writeFile(await dir(['boxes', id]), FILE, text);

export const inBrowser: Keeper = {
  async list() {
    const boxes: BoxSummary[] = [];
    let unreadable = 0;
    for (const id of await names(['boxes'], 'directory')) {
      try {
        const result = parseProject(JSON.parse(await read(id)));
        if (!result.ok) throw new Error(result.problems.join('\n'));
        boxes.push(summary(result.project));
      } catch (err) {
        console.warn(`box ${id} could not be read`, err);
        unreadable += 1;
      }
    }
    boxes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { boxes, unreadable, away: false };
  },
  make: save,
  open: async (id) => ({ text: await read(id), earlier: false }),
  async save(id, text) {
    await save(id, text);
    await savedInBrowser(id, text);
  },
  /** The browser has no bin: it is always for good. */
  async throwAway(id) {
    await (await dir(['boxes'])).removeEntry(id, { recursive: true });
    await (await dir(['cache'])).removeEntry(id, { recursive: true }).catch(() => undefined);
  },
  // A browser's own storage is always there.
  takeOff: async () => undefined,
  async putOriginal(id, name, data) {
    await writeFile(await dir(['boxes', id, 'media', 'originals']), name, data);
  },
  original: async (id, name) => URL.createObjectURL(await fileIn(originals(id), name)),
  wholePhoto: (id, name) => inBrowser.original(id, name),
  // The browser has only the movie itself: one that didn't play never will.
  async movie(id, part, anyway) {
    const src = anyway ? null : await inBrowser.original(id, part.name);
    return src ? { src, startSec: 0, endSec: Number.POSITIVE_INFINITY } : null;
  },
  moviesSoon: () => undefined,
  strip: (id, name, { moments, sharp }, tell, stop) =>
    stillsFrom(
      () => inBrowser.original(id, name),
      `strip ${id} ${name}`,
      moments,
      sharp ? 720 : 160,
      tell,
      stop,
    ),
  leaveStrip: () => leaveFilms('strip'),
  async sceneStill(id, name, sec) {
    let still: string | null = null;
    const movie = () => inBrowser.original(id, name);
    const tell = (_: number, src: string) => {
      still = src;
    };
    const key = `scene ${id} ${name} ${sec}`;
    await stillsFrom(movie, key, [sec], 720, tell, new AbortController().signal);
    leaveFilms(key);
    return still;
  },
  sound: async (id, { name }, anyway) => (anyway ? null : inBrowser.original(id, name)),
  makeCopiesAgain: async () => false,
  // Here everything was copied as it came: a page is given files, and can't go back to where they lie.
  keepShown: async () => ({ ended: 'done', nowhere: [] }),
  async putSmallCopy(id, name, data) {
    await writeFile(await dir(['cache', id]), name, data);
  },
  async smallCopy(id, name) {
    const copy = await inBrowser.smallCopyData(id, name);
    return copy && URL.createObjectURL(copy);
  },
  smallCopyData: (id, name) => fileIn(['cache', id], name).catch(() => null),
  ...spokenInBrowser,
};

// ---- For moving boxes out of here, into folders (onPC.ts) ----------------------------------------

export const originals = (id: string) => ['boxes', id, 'media', 'originals'];
export const smallCopies = (id: string) => ['cache', id];

/** The files or folders in a folder. A folder that isn't there is an empty one. */
export async function names(path: string[], kind: FileSystemHandleKind): Promise<string[]> {
  const found: string[] = [];
  const folder = await dir(path, false).catch(() => null);
  if (!folder) return found;
  for await (const [name, handle] of folder.entries()) if (handle.kind === kind) found.push(name);
  return found;
}

export async function fileIn(path: string[], name: string): Promise<File> {
  return readFile(await dir(path, false), name);
}
