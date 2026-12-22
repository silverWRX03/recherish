/**
 * Adding photos and home movies: each file is copied into the box untouched (Decided #10), given an
 * id from its content (so the same file twice is added once, G6), dated, and given small copies for
 * the table. A home movie's small copies are of a still from it.
 */
import { defaultPart } from '@recherish/engine';
import type { Asset } from '@recherish/schema';
import { whenFilmed, whenTaken } from './dates.ts';
import { type MediaCache, THUMB_SIZES, thumbName } from './media.ts';
import { playableNow, readerFor, readMovie } from './movieFile.ts';
import { fingerprint } from './sha256.ts';
import { putOriginal, putThumb } from './storage.ts';

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
/** Movies that may play as they are: MP4 with H.264 pictures. Checked inside before adding. */
const MOVIE_EXT = /\.(mp4|m4v|mov)$/i;
const PARALLEL = 3;
/** How long to give a movie to show its first picture before deciding it can't be played here. */
const MOVIE_PATIENCE_MS = 20_000;

export interface ImportResult {
  assets: Asset[];
  /** Files that look like photos but can't be opened yet (HEIC until Phase 2, damaged files). */
  notYet: number;
  /** Movies that can't be played yet (other kinds of movie, until Phase 2's working copies). */
  moviesNotYet: number;
  /** Photos and movies already in the box. */
  duplicates: number;
}

export function isPhotoFile(f: File): boolean {
  return IMAGE_TYPES.test(f.type) || IMAGE_EXT.test(f.name);
}

export function isMovieFile(f: File): boolean {
  return MOVIE_EXT.test(f.name) || f.type === 'video/mp4' || f.type === 'video/quicktime';
}

/** Photos that need Phase 2's working copies. */
const PHOTOS_LATER = /\.(heic|heif|dng|cr2|nef|arw)$/i;
/** Movies that need Phase 2's working copies: tapes, camcorders, DVDs and other old kinds. */
const MOVIES_LATER = /\.(avi|mts|m2ts|3gp|wmv|mpe?g|vob|mkv|webm|flv|dv|mod|tod)$/i;

/** A file the person dropped, and what it is. */
type Incoming = { file: File; kind: 'photo' | 'movie' };

export async function importFiles(
  boxId: string,
  files: File[],
  known: ReadonlySet<string>,
  media: MediaCache,
  onPhoto?: (thumbUrl: string) => void,
): Promise<ImportResult> {
  const seen = new Set(known);
  const assets: Asset[] = [];
  let notYet = 0;
  let moviesNotYet = 0;
  let duplicates = 0;
  const queue: Incoming[] = [];
  for (const file of files) {
    if (isPhotoFile(file)) queue.push({ file, kind: 'photo' });
    else if (isMovieFile(file)) queue.push({ file, kind: 'movie' });
    else if (PHOTOS_LATER.test(file.name)) notYet += 1;
    else if (MOVIES_LATER.test(file.name) || file.type.startsWith('video/')) moviesNotYet += 1;
  }

  /** Makes the small copies, largest first: each is drawn from the one before, which is quicker. */
  const thumbnails = async (id: string, picture: CanvasImageSource, w: number, h: number) => {
    let first: string | undefined;
    let source = picture;
    let sw = w;
    let sh = h;
    for (const size of [...THUMB_SIZES].reverse()) {
      const canvas = shrink(source, sw, sh, size);
      const thumb = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
      await putThumb(boxId, thumbName(id, size), thumb);
      media.prime(id, size, thumb);
      if (size === 160) first = URL.createObjectURL(thumb);
      source = canvas;
      sw = canvas.width;
      sh = canvas.height;
    }
    return first;
  };

  const addPhoto = async (file: File) => {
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
    const taken = await whenTaken(file);
    await putOriginal(boxId, `${id}.${ext}`, blob);
    const first = await thumbnails(id, bitmap, width, height);
    bitmap.close();
    assets.push({
      id,
      type: 'image',
      path: `media/originals/${id}.${ext}`,
      originalName: file.name.slice(0, 260),
      width,
      height,
      ...taken,
      contentHash: hash,
    });
    if (first) onPhoto?.(first);
  };

  const addMovie = async (file: File) => {
    // What the movie says about itself: if it isn't a kind every browser plays, it waits.
    const record = await readMovie(readerFor(file), file.size);
    if (!record || !playableNow(record)) {
      moviesNotYet += 1;
      return;
    }
    const hash = await fingerprint(file);
    if (seen.has(hash)) {
      duplicates += 1;
      return;
    }
    seen.add(hash);
    // Then the proof: it opens here and shows a picture. The still is the moment its part starts.
    const still = await stillOf(file, record.durationSec);
    if (!still) {
      seen.delete(hash);
      moviesNotYet += 1;
      return;
    }
    const id = `a${hash.slice(0, 20)}`;
    const ext = (MOVIE_EXT.exec(file.name)?.[1] ?? 'mp4').toLowerCase();
    // The file itself goes into the box as it is, written straight from the disk.
    await putOriginal(boxId, `${id}.${ext}`, file);
    const first = await thumbnails(id, still.picture, still.width, still.height);
    assets.push({
      id,
      type: 'video',
      path: `media/originals/${id}.${ext}`,
      originalName: file.name.slice(0, 260),
      width: still.width,
      height: still.height,
      durationSec: Math.round(still.durationSec * 1000) / 1000,
      ...whenFilmed(record.filmedAt, file),
      contentHash: hash,
    });
    if (first) onPhoto?.(first);
  };

  const work = async ({ file, kind }: Incoming) => {
    try {
      if (kind === 'photo') await addPhoto(file);
      else await addMovie(file);
    } catch (err) {
      console.warn('could not add', file.name, err);
      if (kind === 'photo') notYet += 1;
      else moviesNotYet += 1;
    }
  };

  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < queue.length) {
        const item = queue[next++] as Incoming;
        await work(item);
      }
    }),
  );
  return { assets, notYet, moviesNotYet, duplicates };
}

interface Still {
  picture: CanvasImageSource;
  width: number;
  height: number;
  durationSec: number;
}

/**
 * Opens a movie in the browser, as Watch will, and takes a still from the moment its part starts.
 * Nothing if it can't be opened or never shows a picture.
 */
async function stillOf(file: File, recorded: number | undefined): Promise<Still | null> {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  try {
    const opened = await within(
      new Promise<boolean>((resolve) => {
        v.addEventListener('loadedmetadata', () => resolve(true), { once: true });
        v.addEventListener('error', () => resolve(false), { once: true });
        v.src = url;
      }),
    );
    if (!opened || !v.videoWidth || !v.videoHeight) return null;
    const durationSec = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : recorded;
    if (!durationSec) return null;
    const at = defaultPart(durationSec).startSec;
    const shown = await within(
      new Promise<boolean>((resolve) => {
        v.addEventListener('seeked', () => resolve(true), { once: true });
        v.addEventListener('error', () => resolve(false), { once: true });
        v.currentTime = at;
      }),
    );
    if (!shown || v.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    const canvas = new OffscreenCanvas(v.videoWidth, v.videoHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, v.videoWidth, v.videoHeight);
    return { picture: canvas, width: v.videoWidth, height: v.videoHeight, durationSec };
  } finally {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
  }
}

function within(p: Promise<boolean>): Promise<boolean> {
  return Promise.race([
    p,
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), MOVIE_PATIENCE_MS)),
  ]);
}

function shrink(
  source: CanvasImageSource,
  sw: number,
  sh: number,
  longEdge: number,
): OffscreenCanvas {
  const k = Math.min(1, longEdge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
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
      out.push(
        await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)),
      );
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
