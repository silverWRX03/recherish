/**
 * Photo URLs for the table, by size. Prints ask for the size they're shown at; the cache answers at
 * once with the best it already has and loads the right size in the background (LOD). A home
 * movie's print shows a still from it, kept with the photos' small copies; the movie itself is
 * fetched only when it is about to play.
 */
import type { Project } from '@recherish/schema';
import { getOriginal, getThumb } from './storage.ts';

export const THUMB_SIZES = [160, 480, 1280] as const;
export type Bucket = (typeof THUMB_SIZES)[number] | 0; // 0 = the original file

export function bucketFor(longEdgePx: number): Bucket {
  for (const s of THUMB_SIZES) if (longEdgePx <= s * 1.15) return s;
  return 0;
}

declare global {
  interface Window {
    __recherishMedia?: MediaCache;
  }
}

export const thumbName = (assetId: string, size: number) => `${assetId}-${size}.jpg`;

export class MediaCache {
  private urls = new Map<string, string>();
  private loading = new Set<string>();
  private listeners = new Set<() => void>();
  private scheduled = false;
  private paths = new Map<string, string>();
  private movies = new Set<string>();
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
    for (const a of project.assets) {
      this.paths.set(a.id, a.path.split('/').at(-1) as string);
      if (a.type === 'video') this.movies.add(a.id);
    }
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
    const want: Bucket = fit === 0 && this.movies.has(assetId) ? 1280 : fit;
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
      const name = this.paths.get(assetId);
      const file = name ? await getOriginal(this.boxId, name) : null;
      if (file) this.urls.set(key, URL.createObjectURL(file));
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
      let file: File | null;
      if (size === 0) {
        const name = this.paths.get(assetId);
        file = name ? await getOriginal(this.boxId, name) : null;
      } else {
        file = await getThumb(this.boxId, thumbName(assetId, size));
      }
      if (file) {
        this.urls.set(key, URL.createObjectURL(file));
        this.bump();
      }
    } catch (err) {
      console.warn('photo could not be loaded', assetId, size, err);
    } finally {
      this.loading.delete(key);
    }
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
