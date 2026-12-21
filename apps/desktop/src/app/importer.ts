/**
 * Adding photos: each file is copied into the box untouched (Decided #10), given an id from its
 * content (so the same photo twice is added once, G6), dated, and given small copies for the table.
 */
import type { Asset } from '@recherish/schema';
import { whenTaken } from './dates.ts';
import { type MediaCache, THUMB_SIZES, thumbName } from './media.ts';
import { putOriginal, putThumb } from './storage.ts';

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const PARALLEL = 3;

export interface ImportResult {
  assets: Asset[];
  /** Files that look like photos but can't be opened yet (HEIC until Phase 2, damaged files). */
  notYet: number;
  /** Photos already in the box. */
  duplicates: number;
}

export function isPhotoFile(f: File): boolean {
  return IMAGE_TYPES.test(f.type) || IMAGE_EXT.test(f.name);
}

const LATER = /\.(heic|heif|mov|mp4|m4v|avi|mts|3gp|wmv|dng|cr2|nef|arw)$/i;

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
  let duplicates = 0;
  const queue = files.filter((f) => {
    if (isPhotoFile(f)) return true;
    if (LATER.test(f.name)) notYet += 1;
    return false;
  });

  const work = async (file: File) => {
    try {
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
      // Largest first; each smaller copy is drawn from the one before, which is much quicker.
      let first: string | undefined;
      let source: CanvasImageSource = bitmap;
      let sw = width;
      let sh = height;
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
    } catch (err) {
      console.warn('could not add', file.name, err);
      notYet += 1;
    }
  };

  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < queue.length) {
        const file = queue[next++] as File;
        await work(file);
      }
    }),
  );
  return { assets, notYet, duplicates };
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
