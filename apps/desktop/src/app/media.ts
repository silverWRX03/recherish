/**
 * Photo URLs for the table, by size. Prints ask for the size they're shown at; the cache answers at
 * once with the best it already has and loads the right size in the background (LOD). A home
 * movie's print shows a still from it, kept with the photos' small copies; the movie itself is
 * fetched only when it is about to play.
 */
import type { Asset, Project } from '@recherish/schema';
import { makeAgain, THUMB_SIZES, type ThumbSize, thumbName } from './smallCopies.ts';
import { makeCopiesAgain, original, smallCopy, wholePhoto } from './storage.ts';

export type Bucket = ThumbSize | 0; // 0 = the original file

export function bucketFor(longEdgePx: number): Bucket {
  for (const s of THUMB_SIZES) if (longEdgePx <= s * 1.15) return s;
  return 0;
}

/** What an original is called in the box. */
const fileOf = (asset: Asset) => asset.path.split('/').at(-1) as string;

declare global {
  interface Window {
    __recherishMedia?: MediaCache;
  }
}

export class MediaCache {
  private urls = new Map<string, string>();
  private loading = new Set<string>();
  private listeners = new Set<() => void>();
  private scheduled = false;
  private assets = new Map<string, Asset>();
  /** Photos whose small copies are being made again. */
  private remaking = new Map<string, Promise<void>>();
  /** Movies that can't be had (the file is gone): their prints keep their stills. */
  private missing = new Set<string>();
  /** Development only: movies held back, as a slow disk would, to test that Watch waits. */
  private heldBack = false;
  private held = new Set<string>();
  version = 0;
  private readonly boxId: string;

  constructor(boxId: string) {
    this.boxId = boxId;
  }

  /** How many photos are still on their way. */
  get pending(): number {
    return this.loading.size;
  }

  setProject(project: Project) {
    for (const a of project.assets) this.assets.set(a.id, a);
  }

  /** Loads the smallest copy of every photo in the background, so no print starts out blank. */
  async warm(assetIds: readonly string[]): Promise<void> {
    let next = 0;
    const lane = async () => {
      while (next < assetIds.length) await this.load(assetIds[next++] as string, 160);
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Put a freshly made thumbnail straight in, without reading it back. */
  prime(assetId: string, size: Bucket, blob: Blob) {
    const key = `${assetId}:${size}`;
    if (!this.urls.has(key)) this.urls.set(key, URL.createObjectURL(blob));
    this.bump();
  }

  srcFor = (assetId: string, longEdgePx: number): string | undefined => {
    const fit = bucketFor(longEdgePx);
    // A movie's print shows its still, which comes no larger than the largest small copy.
    const want: Bucket = fit === 0 && this.assets.get(assetId)?.type === 'video' ? 1280 : fit;
    const exact = this.urls.get(`${assetId}:${want}`);
    if (exact) return exact;
    void this.load(assetId, want);
    // Meanwhile: the largest size already here, so a print never goes blank.
    const order: Bucket[] = [0, 1280, 480, 160];
    for (const b of order) {
      const u = this.urls.get(`${assetId}:${b}`);
      if (u) return u;
    }
    void this.load(assetId, 160);
    return undefined;
  };

  /**
   * A home movie, to play: its URL, undefined while it is on its way (it is fetched now), or null
   * when it can't be had.
   */
  movieFor = (assetId: string): string | null | undefined => {
    if (this.missing.has(assetId)) return null;
    const url = this.urls.get(`${assetId}:movie`);
    if (url) return url;
    if (this.heldBack) this.held.add(assetId);
    else void this.loadMovie(assetId);
    return undefined;
  };

  /** Development only: hold movies back, or let them through (browser tests). */
  holdMovies(on: boolean) {
    this.heldBack = on;
    if (on) return;
    for (const id of this.held) void this.loadMovie(id);
    this.held.clear();
  }

  private async loadMovie(assetId: string) {
    const key = `${assetId}:movie`;
    if (this.urls.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const url = await this.fetchOriginal(assetId);
      if (url) this.urls.set(key, url);
      else this.missing.add(assetId);
    } catch (err) {
      console.warn('movie could not be loaded', assetId, err);
      this.missing.add(assetId);
    } finally {
      this.loading.delete(key);
      this.bump();
    }
  }

  private async load(assetId: string, size: Bucket) {
    const key = `${assetId}:${size}`;
    if (this.urls.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const url =
        size === 0
          ? await this.fetchOriginal(assetId, wholePhoto)
          : await smallCopy(this.boxId, thumbName(assetId, size));
      if (url) {
        this.urls.set(key, url);
        this.bump();
      } else if (size !== 0) {
        await this.remake(assetId);
        // Made on the PC, they are only there to be fetched; made here, they are in already.
        const made = this.urls.has(key)
          ? null
          : await smallCopy(this.boxId, thumbName(assetId, size));
        if (made) this.urls.set(key, made);
        this.bump();
      }
    } catch (err) {
      console.warn('photo could not be loaded', assetId, size, err);
    } finally {
      this.loading.delete(key);
    }
  }

  private async fetchOriginal(assetId: string, fetch = original): Promise<string | null> {
    const asset = this.assets.get(assetId);
    return asset ? fetch(this.boxId, fileOf(asset)) : null;
  }

  /** The box came without its small copies, or they were cleared: they are made again, once. */
  private remake(assetId: string): Promise<void> {
    const asset = this.assets.get(assetId);
    if (!asset || asset.type === 'audio') return Promise.resolve();
    let making = this.remaking.get(assetId);
    if (!making) {
      making = (async () => {
        // The app makes a photo's itself, much faster; the page does what it can't, such as movies.
        if (asset.type === 'image' && (await makeCopiesAgain(this.boxId, fileOf(asset)))) return;
        const made = await makeAgain(this.boxId, asset);
        for (const [size, thumb] of made) this.prime(assetId, size, thumb);
      })();
      this.remaking.set(assetId, making);
    }
    return making;
  }

  private bump() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.version += 1;
      for (const fn of this.listeners) fn();
    });
  }

  dispose() {
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
    this.listeners.clear();
  }
}
