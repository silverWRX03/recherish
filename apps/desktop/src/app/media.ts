/**
 * Photo URLs for the table, by size. Prints ask for the size they're shown at; the cache answers at
 * once with the best it already has and loads the right size in the background (LOD). A home
 * movie's print shows a still from it, kept with the photos' small copies; the movie itself is
 * fetched only when it is about to play.
 */
import { gainOf, type MoviePart, moviePart } from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import type { MovieFile } from '@recherish/table';
import type { MovieCopy, PartOfMovie } from './keeper.ts';
import { makeAgain, THUMB_SIZES, type ThumbSize, thumbName } from './smallCopies.ts';
import { songAddress } from './songs.ts';
import { makeCopiesAgain, movie, moviesSoon, smallCopy, sound, wholePhoto } from './storage.ts';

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
  /** Home movies that are here to play. */
  private movies = new Map<string, MovieCopy>();
  /** The part of each home movie that plays. */
  private parts = new Map<string, MoviePart>();
  private partsOf: { nodes: Project['nodes']; partSec: number } | undefined;
  /** Movies that can't be had (the file is gone, or torn): their prints keep their stills. */
  private missing = new Set<string>();
  /** Messages and songs that are here to play, or null for one that can't be had. */
  private sounds = new Map<string, string | null>();
  /** Movies and sounds that didn't play, and were asked for once more. */
  private askedAgain = new Set<string>();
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

  /** The box as it is now, and how long a movie plays in its look. */
  setProject(project: Project, partSec: number) {
    for (const a of project.assets) this.assets.set(a.id, a);
    if (this.partsOf?.nodes === project.nodes && this.partsOf.partSec === partSec) return;
    this.partsOf = { nodes: project.nodes, partSec };
    this.parts.clear();
    for (const n of project.nodes) {
      if (n.kind !== 'video') continue;
      this.widen(n.assetId, moviePart(n, this.assets.get(n.assetId), partSec));
    }
  }

  /** A movie can lie on the table twice, each with a part of its own: what is fetched has both. */
  private widen(assetId: string, part: MoviePart) {
    const was = this.parts.get(assetId) ?? part;
    this.parts.set(assetId, {
      startSec: Math.min(was.startSec, part.startSec),
      endSec: Math.max(was.endSec, part.endSec),
    });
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

  /** A home movie, to play: undefined while it is on its way (it is fetched now), or null when it
   * can't be had. */
  movieFor = (assetId: string): MovieFile | null | undefined => {
    if (this.missing.has(assetId)) return null;
    const file = this.movies.get(assetId);
    const part = this.parts.get(assetId);
    if (file && (!part || (file.startSec <= part.startSec && part.endSec <= file.endSec))) {
      return file;
    }
    if (this.heldBack) this.held.add(assetId);
    else void this.loadMovie(assetId);
    return undefined;
  };

  /**
   * The window couldn't play what it was given: a PC may lack something most have. It is asked for
   * once more, and then comes as a copy that any PC plays.
   */
  movieFailed = (assetId: string) => {
    const file = this.movies.get(assetId);
    if (!file) return;
    URL.revokeObjectURL(file.src);
    this.movies.delete(assetId);
    if (this.askedAgain.has(assetId)) this.missing.add(assetId);
    else {
      this.askedAgain.add(assetId);
      void this.loadMovie(assetId, true);
    }
    this.bump();
  };

  /** A message or a song, to play: as `movieFor`. */
  soundFor = (source: string): string | null | undefined => {
    const src = this.sounds.get(source);
    if (src === undefined) void this.loadSound(source);
    return src;
  };

  soundFailed = (source: string) => {
    const src = this.sounds.get(source);
    if (!src) return;
    URL.revokeObjectURL(src);
    this.sounds.delete(source);
    if (this.askedAgain.has(source)) this.sounds.set(source, null);
    else {
      this.askedAgain.add(source);
      void this.loadSound(source, true);
    }
  };

  private async loadSound(source: string, anyway = false) {
    const key = `${source}:sound`;
    if (this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const asset = this.assets.get(source);
      if (asset) {
        const { copy } = gainOf(asset.loud);
        const what = { name: fileOf(asset), ...(copy > 0 ? { louder: copy } : {}) };
        this.sounds.set(source, await sound(this.boxId, what, anyway));
      } else this.sounds.set(source, anyway ? null : songAddress(source));
    } catch (err) {
      console.warn('sound could not be loaded', source, err);
      this.sounds.set(source, null);
    } finally {
      this.loading.delete(key);
      this.bump();
    }
  }

  /**
   * Home movies are made ready: those on the table once the box is open, and in the order of the
   * story when it is about to be watched.
   */
  readyMovies(assetIds: Iterable<string> = this.parts.keys()) {
    const parts = [...assetIds].map((id) => this.partOf(id)).filter((p) => p !== null);
    if (parts.length) moviesSoon(this.boxId, parts);
  }

  private partOf(assetId: string): PartOfMovie | null {
    const asset = this.assets.get(assetId);
    const part = this.parts.get(assetId);
    return asset && part ? { name: fileOf(asset), ...part } : null;
  }

  /** Development only: hold movies back, or let them through (browser tests). */
  holdMovies(on: boolean) {
    this.heldBack = on;
    if (on) return;
    for (const id of this.held) void this.loadMovie(id);
    this.held.clear();
  }

  private async loadMovie(assetId: string, anyway = false) {
    const key = `${assetId}:movie`;
    if (this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const part = this.partOf(assetId);
      const file = part && (await movie(this.boxId, part, anyway));
      if (file) this.movies.set(assetId, file);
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
          ? await this.fetchWhole(assetId)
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

  private async fetchWhole(assetId: string): Promise<string | null> {
    const asset = this.assets.get(assetId);
    return asset ? wholePhoto(this.boxId, fileOf(asset)) : null;
  }

  /** The box came without its small copies, or they were cleared: they are made again, once. */
  private remake(assetId: string): Promise<void> {
    const asset = this.assets.get(assetId);
    if (!asset || asset.type === 'audio') return Promise.resolve();
    let making = this.remaking.get(assetId);
    if (!making) {
      making = (async () => {
        // The app makes them itself, much faster; the page does what it can't.
        if (await makeCopiesAgain(this.boxId, fileOf(asset))) return;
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
    for (const m of this.movies.values()) URL.revokeObjectURL(m.src);
    for (const s of this.sounds.values()) if (s) URL.revokeObjectURL(s);
    this.urls.clear();
    this.movies.clear();
    this.sounds.clear();
    this.listeners.clear();
  }
}
