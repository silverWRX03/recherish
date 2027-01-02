/**
 * Surfaces as pictures the browser can show: the table's wood (`wood.ts`) or a sheet of paper
 * (`paper.ts`), each at several sizes, each half the one before. A rough small version is ready at
 * once and a better one soon after; the full one arrives a moment later, painted by a few workers
 * together when they can be started. Light is not part of a surface: see the light layers in
 * `table.css`.
 */
import { useSyncExternalStore } from 'react';
import { PAPER_PX, PAPER_TILE, paintPaper } from './paper.ts';
import {
  type Band,
  type Job,
  type Painted,
  paintSurface,
  SURFACE_LEVELS,
  type SurfaceKind,
  shares,
} from './surfacePaint.ts';
import { paintWood, WOOD_PX, WOOD_TILE } from './wood.ts';

export type { SurfaceKind };
export type Light = 'day' | 'lamp';

/**
 * World units covered by one repeating tile of the table: wide farmhouse boards, each about two and
 * a half prints across, so the boards still read as boards when the whole table is in view.
 */
export const TILE_WORLD = { width: WOOD_TILE.width * 2, height: WOOD_TILE.height * 2 } as const;

export interface Surface {
  kind: SurfaceKind;
  /** Picture URLs, finest first. Each level is half the size of the one before. */
  levels: readonly string[];
  /** Pixel width of the finest level. */
  finestWidth: number;
  /** World units one tile of the surface covers. */
  tileWorld: { width: number; height: number };
  /** Close-up detail to lay over the surface when the camera is near (empty if none, or not yet). */
  detail: string;
  /** The full surface has been painted. */
  ready: boolean;
}
/** The table's surface. */
export type Wood = Surface;

const LEVELS = SURFACE_LEVELS;
const SPEC: Record<
  SurfaceKind,
  {
    px: { width: number; height: number };
    tileWorld: { width: number; height: number };
    paint: (w: number, h: number) => Uint8ClampedArray;
  }
> = {
  wood: { px: WOOD_PX, tileWorld: TILE_WORLD, paint: paintWood },
  paper: { px: PAPER_PX, tileWorld: PAPER_TILE, paint: paintPaper },
};

interface Store {
  surface: Surface;
  started: boolean;
  listeners: Set<() => void>;
}
const stores: Record<SurfaceKind, Store> = {
  wood: blank('wood'),
  paper: blank('paper'),
};
/** Kept so the browser keeps the pictures unpacked. */
const decoded: HTMLImageElement[] = [];

function blank(kind: SurfaceKind): Store {
  const spec = SPEC[kind];
  return {
    surface: {
      kind,
      levels: [],
      finestWidth: spec.px.width,
      tileWorld: spec.tileWorld,
      detail: '',
      ready: false,
    },
    started: false,
    listeners: new Set(),
  };
}

function quick(kind: SurfaceKind): string {
  // A small version painted at once, shown until the full surface is ready.
  const { px } = SPEC[kind];
  return pictureOf(kind, px.width / 16, px.height / 16);
}

function pictureOf(kind: SurfaceKind, w: number, h: number): string {
  const { paint } = SPEC[kind];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(new ImageData(new Uint8ClampedArray(paint(w, h)), w, h), 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9);
}

function start(kind: SurfaceKind) {
  const store = stores[kind];
  if (store.started || typeof window === 'undefined') return;
  store.started = true;
  const q = quick(kind);
  store.surface = { ...store.surface, levels: Array.from({ length: LEVELS }, () => q) };
  const show = async (painted: Painted) => {
    const levels = painted.levels.map((b) => URL.createObjectURL(b));
    const detail = painted.detail ? URL.createObjectURL(painted.detail) : '';
    // Unpack every size before the first is shown, and keep them unpacked, so moving between
    // sizes as the camera travels never waits on a picture.
    await Promise.all(
      [...levels, ...(detail ? [detail] : [])].map((url) => {
        const img = new Image();
        img.src = url;
        decoded.push(img);
        return img.decode().catch(() => undefined);
      }),
    );
    store.surface = { ...store.surface, levels, detail, ready: true };
    for (const l of store.listeners) l();
  };
  // On the page, a moment after the quick version is up: a keepsake opened from a folder can't
  // start a worker.
  const onPage = () => setTimeout(() => void paintSurface(kind).then(show), 60);
  if (location.protocol === 'file:') {
    onPage();
    return;
  }
  // A better first look, unless the full surface is there before it.
  void byWorker<Blob>({ kind, want: 'sketch' }).then(
    (blob) => {
      if (store.surface.ready) return;
      const url = URL.createObjectURL(blob);
      store.surface = { ...store.surface, levels: Array.from({ length: LEVELS }, () => url) };
      for (const l of store.listeners) l();
    },
    () => undefined,
  );
  // The rest in bands, one worker each, with a core left over for the page.
  const hands = Math.min(Math.max((navigator.hardwareConcurrency || 2) - 1, 1), 4);
  void Promise.all(
    shares(kind, hands).map((rows) => byWorker<Band>({ kind, want: 'band', ...rows })),
  )
    .then((bands) =>
      byWorker<Painted>(
        { kind, want: 'whole', bands },
        bands.map((b) => b.pixels.buffer as ArrayBuffer),
      ),
    )
    .then(show, onPage);
}

/** One job done by a worker of its own. */
function byWorker<T>(job: Job, hand: Transferable[] = []): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./surface.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<T>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message));
    };
    worker.postMessage(job, hand);
  });
}

const subscribers: Record<SurfaceKind, (fn: () => void) => () => void> = {
  wood: (fn) => subscribe('wood', fn),
  paper: (fn) => subscribe('paper', fn),
};
const getters: Record<SurfaceKind, () => Surface> = {
  wood: () => current('wood'),
  paper: () => current('paper'),
};

function subscribe(kind: SurfaceKind, fn: () => void) {
  start(kind);
  stores[kind].listeners.add(fn);
  return () => stores[kind].listeners.delete(fn);
}

function current(kind: SurfaceKind): Surface {
  start(kind);
  return stores[kind].surface;
}

/** A surface, at every size. Re-renders once when the full surface is ready. */
export function useSurface(kind: SurfaceKind): Surface {
  return useSyncExternalStore(subscribers[kind], getters[kind], getters[kind]);
}

/** The table's wood, at every size. */
export function useWood(): Surface {
  return useSurface('wood');
}

let early = '';

/**
 * The wood as one picture, for whoever lays it out by themselves: as large as it gets, or `half` that. Where no table has
 * been painted yet, as in a keepsake opened from a folder, it is painted now, and less fine.
 */
export function woodPicture(half = false): string {
  const { levels, ready } = stores.wood.surface;
  if (ready) return levels[half ? 1 : 0] as string;
  early ||= pictureOf('wood', WOOD_PX.width * 0.625, WOOD_PX.height * 0.625);
  return early;
}

/** For tests: whether the table's wood has been painted. */
export function woodReady(): boolean {
  return stores.wood.surface.ready;
}

/**
 * Which two levels to show for a tile drawn `tilePx` device pixels wide, and how much of the coarser
 * one to blend in: the browser never has to shrink a picture by more than half, so the grain stays
 * calm instead of shimmering as the camera moves.
 */
export function woodLevels(
  w: Surface,
  tilePx: number,
): { fine: number; coarse: number; mix: number } {
  const last = w.levels.length - 1;
  const lf = Math.log2(w.finestWidth / Math.max(tilePx, 1));
  if (lf <= 0) return { fine: 0, coarse: 0, mix: 0 };
  const fine = Math.min(Math.floor(lf), last);
  if (fine >= last) return { fine: last, coarse: last, mix: 0 };
  const t = lf - fine;
  return { fine, coarse: fine + 1, mix: t * t * (3 - 2 * t) };
}

/**
 * How much close-up detail to lay over the surface, for a tile drawn `tilePx` device pixels wide:
 * none while the picture holds enough on its own, all of it once the picture is being enlarged.
 */
export function woodDetail(w: Surface, tilePx: number): number {
  if (!w.detail) return 0;
  const enlarged = tilePx / w.finestWidth;
  const t = Math.min(Math.max((enlarged - 1.2) / (2.6 - 1.2), 0), 1);
  return t * t * (3 - 2 * t);
}
