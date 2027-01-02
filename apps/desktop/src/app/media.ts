/**
 * Photo URLs for the table, by size. Prints ask for the size they're shown at; the cache answers at
 * once with the best it already has and loads the right size in the background (LOD). A home
 * movie's print shows a still from it, kept with the photos' small copies; the movie itself is
 * fetched only when it is about to play.
 */
import { gainOf, type MoviePart, moviePart } from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import type { Cell, MovieFile } from '@recherish/table';
import { ContactSheets } from './contactSheets.ts';
import { type MovieCopy, type PartOfMovie, troubleOf } from './keeper.ts';
import { makeAgain, THUMB_SIZES, type ThumbSize, thumbName } from './smallCopies.ts';
import { songAddress } from './songs.ts';
import {
  makeCopiesAgain,
  movie,
  moviesSoon,
  sceneStill,
  smallCopy,
  smallCopyData,
  sound,
  wholePhoto,
} from './storage.ts';

export type Bucket = ThumbSize | 0; // 0 = the original file

/**
 * So many small copies are fetched at a time. With fewer, a table of a thousand photos fills more slowly;
 * with more, a photo that Watch wants now stands behind the table's when each is long on its way.
 */
const AT_ONCE = 16;
/** Photos that come this close together are told of together: a full table takes a while to draw anew. */
const TOGETHER_MS = 100;
/**
 * And the longer that takes, the more of them: a table of ten thousand photos is drawn in half a second, and would do
 * nothing else until the last one is there. So most of the time is free for the hand, but no photo waits for long.
 */
const FREE = 5;
const LONGEST_MS = 2500;
/** One that hasn't come by then gives up its place. It isn't here for now, and may be asked for again. */
const TOO_LATE_MS = 10_000;
/** Whole photos that no print shows any more: so many are still held, and so long. The camera may turn back. */
const SPARE = 2;
const SPARE_MS = 2000;
/** A print that hasn't asked in so many drawings of the page is out of the picture. */
const DRAWINGS = 3;

export function bucketFor(longEdgePx: number): Bucket {
  for (const s of THUMB_SIZES) if (longEdgePx <= s * 1.15) return s;
  return 0;
}

/** A home movie's print, and the part of the movie it plays. */
interface Scene {
  assetId: string;
  part: MoviePart;
  /** Somebody chose it, so the print shows a still of its own. */
  chosen: boolean;
}

/** One scene of one movie: two prints with the same one share what is fetched for it. */
/** The name of a scene that is being tried out, where a print's would stand. */
export const TRIED = 'tried-out';
const keyOf = ({ assetId, part }: Scene) => `${assetId}:${part.startSec}-${part.endSec}`;
const stillKeyOf = ({ assetId, part }: Scene) => `${assetId}@${part.startSec}`;
const isWhole = (file: MovieCopy) => !Number.isFinite(file.endSec);
/** Whether this is the file for a scene. The copy of a longer one is let go of on the PC, so it isn't. */
const holds = (file: MovieCopy, part: MoviePart) =>
  isWhole(file) ||
  (Math.abs(file.startSec - part.startSec) < 0.002 && Math.abs(file.endSec - part.endSec) < 0.002);

/** What an original is called in the box. */
const fileOf = (asset: Asset) => asset.path.split('/').at(-1) as string;

/** By how many dB its copy is louder, when it is far too quiet. */
function louderOf(asset: Asset): { louder?: number } {
  const { copy } = gainOf(asset.loud);
  return copy > 0 ? { louder: copy } : {};
}

/** A small copy that waits until there is room for it. */
interface Turn {
  key: string;
  go: () => void;
}

declare global {
  interface Window {
    __recherishMedia?: MediaCache;
  }
}

export class MediaCache {
  private urls = new Map<string, string>();
  /**
   * The small copies that are here, held on to. On the PC an address alone brings nothing: a print that
   * gets one shows bare paper until its picture has come, twenty of them at once in the last pull-back.
   */
  private pictures = new Map<string, HTMLImageElement>();
  /** When a print last asked for a whole photo, here or not. They are large, so few are held. */
  private wholes = new Map<string, number>();
  /** When the page was drawn the last few times, the newest first. */
  private drawings: number[] = [];
  private drawing = false;
  /** Photos a print is on the page for, with nothing to show yet. */
  private blank = new Set<string>();
  private fetching = 0;
  /** Small copies whose turn is still to come: what a print waits for, and the rest of the box. */
  private next: Record<'soon' | 'later', Turn[]> = { soon: [], later: [] };
  /** Photos that are on their way, or wait for their turn. */
  private photos = new Map<string, Promise<void>>();
  /** Movies, stills and sounds that are. */
  private loading = new Set<string>();
  private listeners = new Set<() => void>();
  private scheduled = false;
  private gathering: ReturnType<typeof setTimeout> | undefined;
  private toldAt = Number.NEGATIVE_INFINITY;
  /** How long the page took to draw what was told last: not known while it is still at it. */
  private took: number | undefined = 0;
  private more = false;
  private assets = new Map<string, Asset>();
  /** Photos whose small copies are being made again: the two for the table, or the large one. */
  private remaking = new Map<string, Promise<void>>();
  /** Home movies that are here to play: the movie itself, or a copy of each of its scenes. */
  private movies = new Map<string, MovieCopy[]>();
  /** What each home movie's print plays. */
  private scenes = new Map<string, Scene>();
  private scenesOf: { nodes: Project['nodes']; partSec: number } | undefined;
  /** A scene somebody is trying out. Nothing of it is in the box yet. */
  private tried: Scene | undefined;
  /** The box as it was last told. */
  private project: Project | undefined;
  /** Scenes and small copies that can't be had (the file is gone, or torn): their prints show what they have. */
  private missing = new Set<string>();
  /** Messages and songs that are here to play, or null for one that can't be had. */
  private sounds = new Map<string, string | null>();
  /** Scenes and sounds that didn't play, and were asked for once more. */
  private askedAgain = new Set<string>();
  /** Development only: movies held back, as a slow disk would, to test that Watch waits. */
  private heldBack = false;
  private held = new Map<string, Scene>();
  /** Counts the rounds of `warm`: a box that has been put away needs no more. */
  private round = 0;
  version = 0;
  private readonly boxId: string;
  private sheets: ContactSheets;

  constructor(boxId: string) {
    this.boxId = boxId;
    this.sheets = this.newSheets();
  }

  /** How many photos are still on their way. */
  get pending(): number {
    return this.loading.size + this.photos.size;
  }

  /** The box as it is now, and how long a movie plays in its look. */
  setProject(project: Project, partSec: number) {
    let sameParts = this.scenesOf?.nodes === project.nodes && this.scenesOf.partSec === partSec;
    // Told at every drawing of the page, while a photo is dragged and as photos arrive.
    if (sameParts && this.project === project) return;
    this.project = project;
    for (const a of project.assets) {
      const before = this.assets.get(a.id);
      this.assets.set(a.id, a);
      // Now that it is known how quiet it is, another copy plays.
      if (before && before !== a && louderOf(before).louder !== louderOf(a).louder) {
        this.movies.delete(a.id);
        this.sounds.delete(a.id);
      }
      // And where somebody in it stops for a moment: its part ends there.
      if (before?.loud?.pauses !== a.loud?.pauses) sameParts = false;
    }
    if (sameParts) return;
    this.scenesOf = { nodes: project.nodes, partSec };
    this.scenes.clear();
    for (const n of project.nodes) {
      if (n.kind !== 'video') continue;
      const part = moviePart(n, this.assets.get(n.assetId), partSec);
      this.scenes.set(n.id, { assetId: n.assetId, part, chosen: n.videoPart !== undefined });
    }
    if (this.tried) this.scenes.set(TRIED, this.tried);
    // A copy of a scene that no print shows any more is soon thrown away on the PC.
    const all = [...this.scenes.values()];
    for (const [assetId, files] of this.movies) {
      const parts = all.filter((s) => s.assetId === assetId).map((s) => s.part);
      const kept = files.filter((f) => isWhole(f) || parts.some((p) => holds(f, p)));
      if (kept.length < files.length) this.movies.set(assetId, kept);
    }
  }

  /** A scene to play before anything in the box is changed: it goes by the name of `TRIED`. Null, and nobody tries any more. */
  tryOut(assetId: string, part: MoviePart | null) {
    this.tried = part ? { assetId, part, chosen: true } : undefined;
    if (this.tried) this.scenes.set(TRIED, this.tried);
    else this.scenes.delete(TRIED);
  }

  /** What this print plays, or for a movie asked for by itself, what its first print does. */
  private sceneOf(assetId: string, nodeId?: string): Scene | undefined {
    const its = nodeId === undefined ? undefined : this.scenes.get(nodeId);
    return its ?? [...this.scenes.values()].find((s) => s.assetId === assetId);
  }

  /**
   * Loads the smallest copy of every photo in the background, so no print starts out blank. A few at a
   * time: whatever a print is waiting for goes first.
   */
  async warm(assetIds: readonly string[]): Promise<void> {
    let next = 0;
    const mine = ++this.round;
    const lane = async () => {
      while (next < assetIds.length && mine === this.round) {
        await this.load(assetIds[next++] as string, 160, 'later');
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
  }

  /** These were nowhere to be found, and their folder was added once more: what couldn't be had is asked for again. */
  foundAgain(assetIds: readonly string[]) {
    const ids = new Set(assetIds);
    const isOf = (key: string) => ids.has(key.slice(0, key.search(/[:@]/)));
    for (const key of this.missing) if (isOf(key)) this.missing.delete(key);
    for (const key of this.remaking.keys()) if (isOf(key)) this.remaking.delete(key);
    this.sheets.dispose();
    this.sheets = this.newSheets();
    this.bump();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Put a freshly made thumbnail straight in, without reading it back. */
  prime(assetId: string, size: Bucket, blob: Blob) {
    const key = `${assetId}:${size}`;
    if (!this.urls.has(key)) this.urls.set(key, URL.createObjectURL(blob));
    this.missing.delete(key);
    this.bump();
  }

  /**
   * Where a photo is on a contact sheet, for a table with thousands: undefined while that is made, null when there
   * is no picture of it, or the print shows another.
   */
  cellFor = (assetId: string, nodeId?: string): Cell | null | undefined =>
    nodeId !== undefined && this.scenes.get(nodeId)?.chosen ? null : this.sheets.cellFor(assetId);

  srcFor = (assetId: string, longEdgePx: number, nodeId?: string): string | undefined => {
    this.drawn();
    const scene = nodeId === undefined ? undefined : this.scenes.get(nodeId);
    if (scene?.chosen) {
      const still = this.urls.get(stillKeyOf(scene));
      if (still) return still;
      void this.loadStill(scene);
    }
    const want = this.sizeFor(assetId, longEdgePx);
    if (want === 0) this.wholes.set(`${assetId}:0`, performance.now());
    const exact = this.here(assetId, want);
    if (exact) return exact;
    void this.load(assetId, want);
    // The largest small copy comes sooner than the whole photo, and looks nearly the same.
    if (want === 0) void this.load(assetId, 1280);
    // Meanwhile: the largest size already here, so a print never goes blank.
    const order: Bucket[] = [0, 1280, 480, 160];
    for (const b of order) {
      const u = this.here(assetId, b);
      if (u) return u;
    }
    void this.load(assetId, 160);
    this.blank.add(assetId);
    return undefined;
  };

  /** The picture of this size, if it has come, for a print that shows it now. */
  private here(assetId: string, size: Bucket): string | undefined {
    const key = `${assetId}:${size}`;
    if (this.wholes.has(key)) this.wholes.set(key, performance.now());
    return this.urls.get(key);
  }

  /** Every print in the picture asks whenever the page is drawn, one after the other. */
  private drawn() {
    if (this.drawing) return;
    this.drawing = true;
    queueMicrotask(() => {
      this.drawing = false;
    });
    this.letGo();
    this.drawings = [performance.now(), ...this.drawings].slice(0, DRAWINGS);
  }

  /** Lets go of whole photos nobody asks for. Should one come back, its small copy is there at once. */
  private letGo() {
    const now = performance.now();
    const since = this.drawings.at(-1) ?? Number.NEGATIVE_INFINITY;
    let spare = 0;
    for (const [key, asked] of [...this.wholes].sort((a, b) => b[1] - a[1])) {
      if (asked >= since || this.photos.has(key)) continue;
      const url = this.urls.get(key);
      if (url && ++spare <= SPARE && now - asked <= SPARE_MS) continue;
      if (url) URL.revokeObjectURL(url);
      this.wholes.delete(key);
      this.pictures.delete(key);
      this.urls.delete(key);
    }
  }

  /**
   * Brings the picture `srcFor` will be asked for, before there is a print to show it. Never a whole
   * photo: those are too large to be held for later, so the largest small copy comes instead.
   */
  fetchFor = async (
    assetId: string,
    longEdgePx: number,
    nodeId?: string,
  ): Promise<string | undefined> => {
    const scene = nodeId === undefined ? undefined : this.scenes.get(nodeId);
    if (scene?.chosen) {
      if (!this.urls.has(stillKeyOf(scene))) await this.loadStill(scene);
      const still = this.urls.get(stillKeyOf(scene));
      if (still) return still;
    }
    const size = this.sizeFor(assetId, longEdgePx) || 1280;
    await this.load(assetId, size);
    return this.urls.get(`${assetId}:${size}`);
  };

  private sizeFor(assetId: string, longEdgePx: number): Bucket {
    const fit = bucketFor(longEdgePx);
    // A movie's print shows its still, which comes no larger than the largest small copy.
    return fit === 0 && this.assets.get(assetId)?.type === 'video' ? 1280 : fit;
  }

  /** A home movie, to play: undefined while it is on its way (it is fetched now), or null when it
   * can't be had. Of one that lies on the table twice, `nodeId` says which print is to play. */
  movieFor = (assetId: string, nodeId?: string): MovieFile | null | undefined => {
    const scene = this.sceneOf(assetId, nodeId);
    if (!scene || this.missing.has(keyOf(scene))) return null;
    const file = this.copyOf(scene);
    if (file) return file;
    if (this.heldBack) this.held.set(keyOf(scene), scene);
    else void this.loadMovie(scene);
    return undefined;
  };

  private copyOf({ assetId, part }: Scene): MovieCopy | undefined {
    return this.movies.get(assetId)?.find((f) => holds(f, part));
  }

  /**
   * The window couldn't play what it was given: a PC may lack something most have. It is asked for
   * once more, and then comes as a copy that any PC plays.
   */
  movieFailed = (assetId: string, nodeId?: string) => {
    const scene = this.sceneOf(assetId, nodeId);
    const file = scene && this.copyOf(scene);
    if (!file) return;
    URL.revokeObjectURL(file.src);
    this.movies.set(assetId, this.movies.get(assetId)?.filter((f) => f !== file) ?? []);
    const key = keyOf(scene);
    if (this.askedAgain.has(key)) this.missing.add(key);
    else {
      this.askedAgain.add(key);
      void this.loadMovie(scene, true);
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
        const what = { name: fileOf(asset), ...louderOf(asset) };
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
   * story when it is about to be watched. Every scene on the table is named each time, the first ones
   * first: the PC keeps the copies of those, and lets the others go.
   */
  readyMovies(first: Iterable<string> = []) {
    const scenes = new Map<string, Scene>();
    for (const nodeId of [...first, ...this.scenes.keys()]) {
      const scene = this.scenes.get(nodeId);
      if (scene) scenes.set(keyOf(scene), scene);
    }
    const parts = [...scenes.values()].map((s) => this.partOf(s)).filter((p) => p !== null);
    if (parts.length) moviesSoon(this.boxId, parts);
  }

  private partOf({ assetId, part }: Scene): PartOfMovie | null {
    const asset = this.assets.get(assetId);
    return asset ? { name: fileOf(asset), ...part, ...louderOf(asset) } : null;
  }

  /** Development only: hold movies back, or let them through (browser tests). */
  holdMovies(on: boolean) {
    this.heldBack = on;
    if (on) return;
    for (const scene of this.held.values()) void this.loadMovie(scene);
    this.held.clear();
  }

  private async loadMovie(scene: Scene, anyway = false) {
    const { assetId } = scene;
    const key = keyOf(scene);
    if (this.loading.has(key)) return;
    this.loading.add(key);
    try {
      const part = this.partOf(scene);
      const file = part && (await movie(this.boxId, part, anyway));
      if (file) this.movies.set(assetId, [...(this.movies.get(assetId) ?? []), file]);
      else this.missing.add(key);
    } catch (err) {
      // One that is shown again after all is asked for again.
      if (troubleOf(err) !== 'stopped') {
        console.warn('movie could not be loaded', assetId, err);
        this.missing.add(key);
      }
    } finally {
      this.loading.delete(key);
      this.bump();
    }
  }

  /** The still of a scene somebody chose. Without it the print shows the one its movie came with. */
  private async loadStill(scene: Scene) {
    const key = stillKeyOf(scene);
    const asset = this.assets.get(scene.assetId);
    if (!asset || this.loading.has(key) || this.missing.has(key)) return;
    this.loading.add(key);
    try {
      const url = await sceneStill(this.boxId, fileOf(asset), scene.part.startSec);
      const here = url !== null && (await this.comes(key, url));
      if (url && here) this.urls.set(key, url);
      else if (here === false) this.missing.add(key);
    } catch (err) {
      console.warn('no still of a scene', scene.assetId, err);
      this.missing.add(key);
    } finally {
      this.loading.delete(key);
      this.bump();
    }
  }

  /** Brings a photo, or waits for one that is on its way. */
  private load(assetId: string, size: Bucket, when: 'soon' | 'later' = 'soon'): Promise<void> {
    const key = `${assetId}:${size}`;
    if (this.urls.has(key) || this.missing.has(key)) return Promise.resolve();
    let coming = this.photos.get(key);
    if (!coming) {
      coming = this.bring(assetId, size, when).finally(() => {
        this.photos.delete(key);
        if (size === 0) this.letGo();
      });
      this.photos.set(key, coming);
    } else if (when === 'soon') {
      // The rest of the box was to have it in its own time; now a print waits for it.
      const at = this.next.later.findIndex((turn) => turn.key === key);
      if (at >= 0) this.next.soon.push(...this.next.later.splice(at, 1));
    }
    return coming;
  }

  private async bring(assetId: string, size: Bucket, when: 'soon' | 'later') {
    const key = `${assetId}:${size}`;
    try {
      let url =
        size === 0 ? await this.fetchWhole(assetId) : await this.fetchCopy(assetId, size, when);
      if (url === null && size !== 0) {
        await this.remake(assetId, size === 1280);
        // Made on the PC, they are only there to be fetched; made here, they are in already.
        if (!this.urls.has(key)) url = await this.fetchCopy(assetId, size, when);
      }
      if (url === null && !this.urls.has(key)) this.missing.add(key);
      if (url) this.urls.set(key, url);
      // The rest of the box comes unseen: nothing on the page changes for it.
      if (when === 'soon' || this.blank.has(assetId)) this.bumpTogether();
      if (this.urls.has(key)) this.blank.delete(assetId);
    } catch (err) {
      console.warn('photo could not be loaded', assetId, size, err);
    }
  }

  /** A small copy that is here, ready to be shown. Null: there is none, or it is torn. Undefined: not now. */
  private async fetchCopy(
    assetId: string,
    size: ThumbSize,
    when: 'soon' | 'later',
  ): Promise<string | null | undefined> {
    const key = `${assetId}:${size}`;
    if (this.fetching < AT_ONCE) this.fetching++;
    else await new Promise<void>((go) => this.next[when].push({ key, go }));
    try {
      const url = await smallCopy(this.boxId, thumbName(assetId, size));
      const here = url !== null && (await this.comes(key, url));
      return here ? url : here === undefined ? undefined : null;
    } finally {
      // What was asked for last is in the picture now; what was asked for before it may be out of it.
      const turn = this.next.soon.pop() ?? this.next.later.shift();
      if (turn) turn.go();
      else this.fetching--;
    }
  }

  /** Waits until a picture has come, and holds on to it. False: it can't be had. Undefined: not now. */
  private async comes(key: string, url: string): Promise<boolean | undefined> {
    const picture = new Image();
    let end: ReturnType<typeof setTimeout> | undefined;
    const here = await new Promise<boolean | undefined>((done) => {
      picture.onload = () => done(true);
      picture.onerror = () => done(false);
      end = setTimeout(() => done(undefined), TOO_LATE_MS);
      picture.src = url;
    });
    clearTimeout(end);
    if (here) this.pictures.set(key, picture);
    else {
      // Let go of, so that the next time really asks anew.
      picture.src = '';
      URL.revokeObjectURL(url);
    }
    return here;
  }

  /** The whole photo, once it is here as `fetchCopy` says: until then its print shows a small copy. */
  private async fetchWhole(assetId: string): Promise<string | null | undefined> {
    const asset = this.assets.get(assetId);
    if (!asset) return null;
    const url = await wholePhoto(this.boxId, fileOf(asset));
    const here = await this.comes(`${assetId}:0`, url);
    return here ? url : here === undefined ? undefined : null;
  }

  private newSheets() {
    return new ContactSheets(
      async (assetId) => {
        const copy = () => smallCopyData(this.boxId, thumbName(assetId, 160));
        return (await copy()) ?? this.remake(assetId).then(copy);
      },
      () => this.bumpTogether(),
    );
  }

  /**
   * The box came without its small copies, or they were cleared: they are made again, once. The large one of a photo
   * is only made when it is wanted.
   */
  private remake(assetId: string, large = false): Promise<void> {
    const asset = this.assets.get(assetId);
    if (!asset || asset.type === 'audio') return Promise.resolve();
    const all = large || asset.type === 'video';
    const key = `${assetId}:${all ? 'all' : 'table'}`;
    let making = this.remaking.get(key);
    if (!making) {
      making = (async () => {
        // The app makes them itself, much faster; the page does what it can't. Of a photo that is nowhere nobody can
        // make one: its print shows what it has.
        if (await makeCopiesAgain(this.boxId, fileOf(asset), all)) return;
        const made = await makeAgain(this.boxId, asset);
        for (const [size, thumb] of made) this.prime(assetId, size, thumb);
      })();
      this.remaking.set(key, making);
    }
    return making;
  }

  /** The first of many at once, the others with whatever else has come by a moment later. */
  private bumpTogether() {
    if (this.gathering) return;
    if (this.took === undefined) {
      this.more = true;
      return;
    }
    const together = Math.min(Math.max(TOGETHER_MS, this.took * FREE), LONGEST_MS);
    const wait = this.toldAt + this.took + together - performance.now();
    if (wait <= 0) {
      this.bump();
      return;
    }
    this.gathering = setTimeout(() => {
      this.gathering = undefined;
      this.bump();
    }, wait);
  }

  private bump() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.toldAt = performance.now();
      this.version += 1;
      this.took = undefined;
      this.more = false;
      for (const fn of this.listeners) fn();
      // The next picture of the page comes once this one is drawn, and what waits behind that after its painting.
      const { toldAt } = this;
      requestAnimationFrame(() => setTimeout(() => this.isDrawn(toldAt), 0));
    });
  }

  private isDrawn(toldAt: number) {
    // Something couldn't wait and was told of meanwhile: that one counts.
    if (this.toldAt !== toldAt) return;
    this.took = performance.now() - toldAt;
    if (this.more) this.bumpTogether();
  }

  dispose() {
    this.round++;
    this.sheets.dispose();
    // It may be opened again: while we work on it, React does that every time.
    this.sheets = this.newSheets();
    clearTimeout(this.gathering);
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    for (const m of [...this.movies.values()].flat()) URL.revokeObjectURL(m.src);
    for (const s of this.sounds.values()) if (s) URL.revokeObjectURL(s);
    this.urls.clear();
    this.pictures.clear();
    this.wholes.clear();
    this.movies.clear();
    this.sounds.clear();
    this.listeners.clear();
  }
}
