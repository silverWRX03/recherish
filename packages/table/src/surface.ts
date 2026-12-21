/**
 * The table top as pictures the browser can show: the wood from `wood.ts` at several sizes, each half
 * the one before. A rough small version is ready at once; the full one arrives from a worker a moment
 * later. Light is not part of the wood: see the light layers in `table.css`.
 */
import { useSyncExternalStore } from 'react';
import { paintWood, WOOD_PX, WOOD_TILE } from './wood.ts';

export type Light = 'day' | 'lamp';

/**
 * World units covered by one repeating tile of the table: wide farmhouse boards, each about two and
 * a half prints across, so the boards still read as boards when the whole table is in view.
 */
export const TILE_WORLD = { width: WOOD_TILE.width * 2, height: WOOD_TILE.height * 2 } as const;

export interface Wood {
  /** Picture URLs, finest first. Each level is half the size of the one before. */
  levels: readonly string[];
  /** Pixel width of the finest level. */
  finestWidth: number;
  /** Close-up detail to lay over the wood when the camera is near (empty until painted). */
  detail: string;
  /** The full table has been painted. */
  ready: boolean;
}

const LEVELS = 6;
let wood: Wood = { levels: [], finestWidth: WOOD_PX.width, detail: '', ready: false };
const listeners = new Set<() => void>();
let started = false;
/** Kept so the browser keeps the pictures unpacked. */
const decoded: HTMLImageElement[] = [];

function quickWood(): string {
  // A small version painted at once, shown until the full table is ready.
  const w = WOOD_PX.width / 16;
  const h = WOOD_PX.height / 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(new ImageData(new Uint8ClampedArray(paintWood(w, h)), w, h), 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9);
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const quick = quickWood();
  wood = {
    levels: Array.from({ length: LEVELS }, () => quick),
    finestWidth: WOOD_PX.width,
    detail: '',
    ready: false,
  };
  const worker = new Worker(new URL('./wood.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = async (e: MessageEvent<{ levels: Blob[]; detail: Blob }>) => {
    worker.terminate();
    const levels = e.data.levels.map((b) => URL.createObjectURL(b));
    const detail = URL.createObjectURL(e.data.detail);
    // Unpack every size before the first is shown, and keep them unpacked, so moving between
    // sizes as the camera travels never waits on a picture.
    await Promise.all(
      [...levels, detail].map((url) => {
        const img = new Image();
        img.src = url;
        decoded.push(img);
        return img.decode().catch(() => undefined);
      }),
    );
    wood = { levels, finestWidth: WOOD_PX.width, detail, ready: true };
    for (const l of listeners) l();
  };
  worker.postMessage('paint');
}

function subscribe(fn: () => void) {
  start();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function current(): Wood {
  start();
  return wood;
}

/** The table top, at every size. Re-renders once when the full table is ready. */
export function useWood(): Wood {
  return useSyncExternalStore(subscribe, current, current);
}

/** For tests: whether the full table has been painted. */
export function woodReady(): boolean {
  return wood.ready;
}

/**
 * Which two levels to show for a tile drawn `tilePx` device pixels wide, and how much of the coarser
 * one to blend in: the browser never has to shrink a picture by more than half, so the grain stays
 * calm instead of shimmering as the camera moves.
 */
export function woodLevels(w: Wood, tilePx: number): { fine: number; coarse: number; mix: number } {
  const last = w.levels.length - 1;
  const lf = Math.log2(w.finestWidth / Math.max(tilePx, 1));
  if (lf <= 0) return { fine: 0, coarse: 0, mix: 0 };
  const fine = Math.min(Math.floor(lf), last);
  if (fine >= last) return { fine: last, coarse: last, mix: 0 };
  const t = lf - fine;
  return { fine, coarse: fine + 1, mix: t * t * (3 - 2 * t) };
}

/**
 * How much close-up detail to lay over the wood, for a tile drawn `tilePx` device pixels wide: none
 * while the wood picture holds enough on its own, all of it once the picture is being enlarged.
 */
export function woodDetail(w: Wood, tilePx: number): number {
  if (!w.detail) return 0;
  const enlarged = tilePx / w.finestWidth;
  const t = Math.min(Math.max((enlarged - 1.2) / (2.6 - 1.2), 0), 1);
  return t * t * (3 - 2 * t);
}
