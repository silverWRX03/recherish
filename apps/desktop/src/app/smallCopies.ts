/**
 * The small copies the table shows: three sizes of each photo, and of a still from each home movie.
 * They can always be made again from the original, so a box that arrives without them (S2: they are
 * never in the box's own folder) fills them in as it is looked at.
 */
import { defaultPart } from '@recherish/engine';
import type { Asset } from '@recherish/schema';
import { drawWhenThere } from './stillsFromVideo.ts';
import { original, putSmallCopy } from './storage.ts';

export const THUMB_SIZES = [160, 480, 1280] as const;
export type ThumbSize = (typeof THUMB_SIZES)[number];

export const thumbName = (assetId: string, size: number) => `${assetId}-${size}.jpg`;

/** How long to give a movie to show its first picture before deciding it can't be played here. */
const MOVIE_PATIENCE_MS = 20_000;

/**
 * Makes the small copies, largest first: each is drawn from the one before, which is quicker. `look` is
 * shown the largest, upright, before it is put away.
 */
export async function makeSmallCopies(
  boxId: string,
  assetId: string,
  picture: CanvasImageSource,
  width: number,
  height: number,
  look?: (picture: ImageData) => void,
): Promise<Map<ThumbSize, Blob>> {
  const made = new Map<ThumbSize, Blob>();
  let source = picture;
  let sw = width;
  let sh = height;
  for (const size of [...THUMB_SIZES].reverse()) {
    const looking = source === picture ? look : undefined;
    const canvas = shrink(source, sw, sh, size, Boolean(looking));
    looking?.(pixels(canvas));
    const thumb = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
    await putSmallCopy(boxId, thumbName(assetId, size), thumb);
    made.set(size, thumb);
    source = canvas;
    sw = canvas.width;
    sh = canvas.height;
  }
  return made;
}

/** Makes them again, from the photo or movie in the box. */
export async function makeAgain(boxId: string, asset: Asset): Promise<Map<ThumbSize, Blob>> {
  const url = await original(boxId, asset.path.split('/').at(-1) as string);
  try {
    if (asset.type === 'video') {
      const still = await stillOf(url, asset.durationSec);
      if (!still) throw new Error('the movie shows no picture');
      return await makeSmallCopies(boxId, asset.id, still.picture, still.width, still.height);
    }
    const answer = await fetch(url);
    if (!answer.ok) throw new Error('the photo is not in the box');
    const bitmap = await createImageBitmap(await answer.blob());
    try {
      return await makeSmallCopies(boxId, asset.id, bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface Still {
  picture: OffscreenCanvas;
  width: number;
  height: number;
  durationSec: number;
}

/**
 * Opens a movie in the browser, as Watch will, and takes a still from the moment its part starts.
 * Nothing if it can't be opened or never shows a picture.
 */
export async function stillOf(url: string, recorded: number | undefined): Promise<Still | null> {
  const v = document.createElement('video');
  // In the app the movie has an address of its own; asked for this way, its picture may be drawn.
  v.crossOrigin = 'anonymous';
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
    const until = performance.now() + MOVIE_PATIENCE_MS;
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
    if (!ctx || !(await drawWhenThere(v, ctx, until))) return null;
    return { picture: canvas, width: v.videoWidth, height: v.videoHeight, durationSec };
  } finally {
    v.removeAttribute('src');
    v.load();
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
  /** Its pixels are about to be read. */
  toRead: boolean,
): OffscreenCanvas {
  const k = Math.min(1, longEdge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const canvas = new OffscreenCanvas(w, h);
  // Clear parts turn black here, as they do in the JPEG.
  const ctx = canvas.getContext('2d', {
    alpha: false,
    ...(toRead ? { willReadFrequently: true } : {}),
  });
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

function pixels(canvas: OffscreenCanvas): ImageData {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
