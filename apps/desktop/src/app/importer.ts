/**
 * Adding photos and home movies: each file is copied into the box untouched (Decided #10), given an
 * id from its content (so the same file twice is added once, G6), dated, and given small copies for
 * the table. A home movie's small copies are of a still from it.
 */
import { type Asset, type Look, localTime } from '@recherish/schema';
import type { Came } from './bundles.ts';
import { readWritten, type Taken, whenFilmed, whenTaken } from './dates.ts';
import type { MediaCache } from './media.ts';
import { playableNow, readerFor, readMovie } from './movieFile.ts';
import type { NotOpened, Why } from './notOpened.ts';
import { grayOf, markOf, sharpness } from './seeing.ts';
import { fingerprint } from './sha256.ts';
import { makeSmallCopies, stillOf } from './smallCopies.ts';
import { putOriginal } from './storage.ts';
import { isScreenshot } from './tells.ts';

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
/** Movies that may play as they are: MP4 with H.264 pictures. Checked inside before adding. */
const MOVIE_EXT = /\.(mp4|m4v|mov)$/i;
const PARALLEL = 3;

export interface ImportResult {
  /** What was added, in the order it was found, each with what its place on the PC says about it. */
  came: Came[];
  /** Whatever couldn't be opened, by name: those that hold the most first. */
  notOpened: NotOpened[];
  /** Photos and movies already in the box. */
  duplicates: number;
  /** Songs that lay among them. They aren't added with the photos. */
  songs: number;
  /**
   * In the app: the ids of photos that are in the box already, were nowhere to be found any more, and are whole again.
   * `MediaCache.foundAgain` wants to know.
   */
  again?: string[];
  /** How it ended. Whatever stopped it, everything in `came` is whole and in the box. */
  ended: 'finished' | 'stopped' | 'no room' | 'diskFull' | 'cantWrite' | 'a box';
}

/** Something to ask the person before going on: two buttons, and no more than a line or two. */
export interface Question {
  words: string;
  more?: string;
  yes: string;
  no: string;
}

/** What the table hears, and says, while photos are being added. */
export interface Importing {
  /** A print has landed: its smallest picture. */
  onPhoto?(url: string): void;
  onCount?(done: number, total: number): void;
  /** "Copy every photo in": in the app they stay where they lie otherwise. */
  copyIn?: boolean;
  ask(question: Question): Promise<boolean>;
  stop: AbortSignal;
}

export function isPhotoFile(f: File): boolean {
  return IMAGE_TYPES.test(f.type) || IMAGE_EXT.test(f.name);
}

export function isMovieFile(f: File): boolean {
  return MOVIE_EXT.test(f.name) || f.type === 'video/mp4' || f.type === 'video/quicktime';
}

/** An iPhone's photos (milestone 2.4). */
const PHOTOS_LATER = /\.(heic|heif)$/i;
/** What cameras write when they are asked to keep everything. */
const OTHER_PHOTOS = /\.(dng|cr2|nef|arw)$/i;
/** Movies only the app opens: tapes, camcorders, DVDs and other old kinds. */
const OTHER_MOVIES = /\.(avi|mts|m2ts|3gp|wmv|mpe?g|vob|mkv|webm|flv|dv|mod|tod)$/i;

/** What music comes as (`SONGS` in crates/indexer/src/kinds.rs): voice notes are no songs. */
const SONG = /\.(mp3|m4a|aac|flac|wma|wav)$/i;

/** A file the person dropped, and what it is. */
type Incoming = { file: File; kind: 'photo' | 'movie' };

export async function importFiles(
  boxId: string,
  files: File[],
  known: ReadonlySet<string>,
  media: MediaCache,
  how: Pick<Importing, 'onPhoto' | 'onCount' | 'stop'>,
): Promise<ImportResult> {
  const seen = new Set(known);
  const folders = new Map<string, number>();
  /** By their place in the queue, as they aren't finished in order. */
  const came: (Came | undefined)[] = [];
  const wontOpen: (NotOpened | undefined)[] = [];
  /** Those nobody had to try. */
  const byName: NotOpened[] = [];
  let duplicates = 0;
  const queue: Incoming[] = [];
  for (const file of files) {
    if (isPhotoFile(file)) queue.push({ file, kind: 'photo' });
    else if (isMovieFile(file)) queue.push({ file, kind: 'movie' });
    else if (PHOTOS_LATER.test(file.name)) byName.push(named(file, 'later'));
    else if (
      OTHER_PHOTOS.test(file.name) ||
      OTHER_MOVIES.test(file.name) ||
      file.type.startsWith('video/')
    )
      byName.push(named(file, 'otherKind'));
  }

  /** The small copies, straight onto the table without being read back. */
  const thumbnails = async (
    id: string,
    picture: CanvasImageSource,
    w: number,
    h: number,
    look?: (picture: ImageData) => void,
  ) => {
    const made = await makeSmallCopies(boxId, id, picture, w, h, look);
    for (const [size, thumb] of made) media.prime(id, size, thumb);
    const smallest = made.get(160);
    return smallest && URL.createObjectURL(smallest);
  };

  const addPhoto = async (file: File): Promise<Asset | undefined> => {
    const bytes = await file.arrayBuffer();
    const hash = hex(await crypto.subtle.digest('SHA-256', bytes));
    if (seen.has(hash)) {
      duplicates += 1;
      return;
    }
    seen.add(hash);
    const id = `a${hash.slice(0, 20)}`;
    const ext = (IMAGE_EXT.exec(file.name)?.[1] ?? 'jpg').toLowerCase();
    const blob = new Blob([bytes], {
      type: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    });
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    const written = await readWritten(file);
    const taken = whenTaken(written, file);
    await putOriginal(boxId, `${id}.${ext}`, blob);
    const screenshot = isScreenshot(file.name, width, height, written);
    let look: Look | undefined;
    const first = await thumbnails(id, bitmap, width, height, (picture) => {
      const gray = grayOf(picture);
      const mark = markOf(gray);
      look = {
        sharp: sharpness(gray),
        ...(mark ? { mark } : {}),
        ...(screenshot ? { screenshot } : {}),
      };
    });
    bitmap.close();
    if (first) how.onPhoto?.(first);
    return {
      id,
      type: 'image',
      path: `media/originals/${id}.${ext}`,
      originalName: file.name.slice(0, 260),
      width,
      height,
      ...taken,
      ...(look ? { look } : {}),
      contentHash: hash,
    };
  };

  const addMovie = async (file: File): Promise<Asset | 'wontOpen' | undefined> => {
    // What the movie says about itself: if it isn't a kind every browser plays, it waits.
    const record = await readMovie(readerFor(file), file.size);
    if (!record || !playableNow(record)) return 'wontOpen';
    const hash = await fingerprint(file);
    if (seen.has(hash)) {
      duplicates += 1;
      return;
    }
    seen.add(hash);
    // Then the proof: it opens here and shows a picture. The still is the moment its part starts.
    const url = URL.createObjectURL(file);
    // On a PC that is very busy it may not open the first time.
    const still =
      (await stillOf(url, record.durationSec)) ?? (await stillOf(url, record.durationSec));
    URL.revokeObjectURL(url);
    if (!still) {
      seen.delete(hash);
      return 'wontOpen';
    }
    const id = `a${hash.slice(0, 20)}`;
    const ext = (MOVIE_EXT.exec(file.name)?.[1] ?? 'mp4').toLowerCase();
    // The file itself goes into the box as it is, written straight from the disk.
    await putOriginal(boxId, `${id}.${ext}`, file);
    const first = await thumbnails(id, still.picture, still.width, still.height);
    if (first) how.onPhoto?.(first);
    return {
      id,
      type: 'video',
      path: `media/originals/${id}.${ext}`,
      originalName: file.name.slice(0, 260),
      width: still.width,
      height: still.height,
      durationSec: Math.round(still.durationSec * 1000) / 1000,
      ...whenFilmed(record.filmedAt, file),
      contentHash: hash,
    };
  };

  /** The folder a file was in, by its name and by a number: two can have the same name. */
  const folderOf = (file: File): Pick<Came, 'folder' | 'folderNumber'> => {
    const path = folderPath(file);
    if (!path) return {};
    if (!folders.has(path)) folders.set(path, folders.size);
    return { folder: path.split('/').at(-1), folderNumber: folders.get(path) };
  };

  const work = async ({ file, kind }: Incoming, place: number) => {
    try {
      const asset = await (kind === 'photo' ? addPhoto(file) : addMovie(file));
      if (asset === 'wontOpen') wontOpen[place] = named(file, asset);
      else if (asset) came[place] = { asset, ...folderOf(file), fileYear: fileYear(asset, file) };
    } catch (err) {
      console.warn(`a ${kind} could not be added`, err);
      wontOpen[place] = named(file, 'damaged');
    }
  };

  // Photos never wait for a movie that takes its time: while there are any left, one pair of hands is kept for them.
  const left = {
    photo: queue.flatMap((q, place) => (q.kind === 'photo' ? [place] : [])),
    movie: queue.flatMap((q, place) => (q.kind === 'movie' ? [place] : [])),
  };
  let moviesUnderWay = 0;
  const next = (): number | undefined => {
    const [photo, movie] = [left.photo[0], left.movie[0]];
    if (photo === undefined) return left.movie.shift();
    const free = moviesUnderWay < PARALLEL - 1;
    return (movie !== undefined && movie < photo && free ? left.movie : left.photo).shift();
  };
  let done = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (!how.stop.aborted) {
        const place = next();
        if (place === undefined) return;
        const incoming = queue[place] as Incoming;
        const isMovie = incoming.kind === 'movie';
        if (isMovie) moviesUnderWay += 1;
        await work(incoming, place);
        if (isMovie) moviesUnderWay -= 1;
        done += 1;
        how.onCount?.(done, queue.length);
      }
    }),
  );
  const ended = done < queue.length ? 'stopped' : 'finished';
  const notOpened = [...wontOpen.filter((n) => n !== undefined), ...byName];
  const songs = files.filter((f) => SONG.test(f.name)).length;
  return { came: came.filter((c) => c !== undefined), notOpened, duplicates, songs, ended };
}

/** A file by its name, without its ending, and the folder it was in. */
function named(file: File, why: Why): NotOpened {
  const folder = folderPath(file).split('/').at(-1);
  return { name: file.name.replace(/(?<=.)\.[^.]*$/, ''), ...(folder ? { folder } : {}), why };
}

/** The year the file was made: of the scan, if a scanner made it, as that is noted as its date. */
function fileYear(taken: Taken, file: File): number | undefined {
  const own = file.lastModified > 0 ? localTime(new Date(file.lastModified)) : undefined;
  const made = taken.dateSource === 'file_date' ? taken.capturedAt : own;
  return made ? Number(made.slice(0, 4)) : undefined;
}

/** The folders that dropped files were in: a browser writes them only on files from its own chooser. */
const dropped = new WeakMap<File, string>();

function folderPath(file: File): string {
  const path = file.webkitRelativePath || dropped.get(file) || '';
  return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Files from a drop, including everything inside dropped folders. */
export async function filesFromDrop(items: DataTransferItemList): Promise<File[]> {
  const entries = [...items]
    .map((i) => i.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => Boolean(e));
  const out: File[] = [];
  const visit = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) =>
        (entry as FileSystemFileEntry).file(res, rej),
      );
      dropped.set(file, entry.fullPath);
      out.push(file);
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) =>
          reader.readEntries(res, rej),
        );
        if (!batch.length) break;
        for (const e of batch) await visit(e);
      }
    }
  };
  for (const e of entries) await visit(e);
  return out;
}
