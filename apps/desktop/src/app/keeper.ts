/**
 * Where boxes are kept. There are two ways: a folder on the PC, in the app (`onPC.ts`), and the
 * browser's own private file area, for development and the browser tests (`inBrowser.ts`). The rest of
 * the app goes through `storage.ts` and doesn't know which one it has.
 */
import type { MoviePart } from '@recherish/engine';
import type { Asset } from '@recherish/schema';
import type { MovieFile } from '@recherish/table';

/** A home movie in the box, by its file's name, and the part of it that plays; its copy as `SoundOf`. */
export interface PartOfMovie extends MoviePart {
  name: string;
  louder?: number;
}

/** A message, or a song of the family's own, by its file's name; its copy is `louder` by so many dB. */
export interface SoundOf {
  name: string;
  louder?: number;
}

/** A photo or movie that the story shows, by its file's name, and of a movie the part that plays. */
export interface ShownFile {
  name: string;
  part?: MoviePart;
  /** A movie that doesn't play: only its still is seen. */
  still?: true;
}

/** What came of copying into the box what its story shows. */
export interface CopiedIn {
  /**
   * `no-room`: this PC would be too full, and whatever isn't in the box still plays from where it lies. `stopped`: the
   * box was thrown away, or this was asked for again meanwhile.
   */
  ended: 'done' | 'no-room' | 'stopped';
  /** The ids of those the story shows that are neither in the box nor where they lay. */
  nowhere: string[];
}

/** A file to play for a home movie, and how far into the movie it goes. */
export interface MovieCopy extends MovieFile {
  endSec: number;
}

/** Pictures of a movie, in this order: small ones for its strip, or sharp ones for its print. */
export interface StillsWanted {
  /** In seconds. */
  moments: readonly number[];
  sharp: boolean;
}

/** Somebody is speaking, and what they say is kept in the box as they say it. */
export interface Speaking {
  /** The next of it, 48,000 numbers a second. It is safe once this has answered. */
  more(samples: Int16Array<ArrayBuffer>): Promise<void>;
  /** They are done. Null when nothing was said. */
  done(): Promise<Asset | null>;
  /** Nothing of it is kept. */
  leftOff(): Promise<void>;
}

/** A message that no save of the box holds yet, and the photo it was left on. */
export interface FoundMessage {
  /** Empty for a voice over the show that began before its first photo. */
  nodeId: string;
  /** It is no message on a back but over the show, from so many seconds after that photo came. */
  afterSec?: number | undefined;
  asset: Asset;
}

export interface BoxSummary {
  id: string;
  title: string;
  subjects: string[];
  updatedAt: string;
  photoCount: number;
  movieCount: number;
  coverAssetId?: string | undefined;
  /** Quarter turns the person gave it. */
  coverTurns: number;
  /** It can't be reached just now, and this is where it is. Only its name is known then. */
  away?: { drive?: string; computer?: string };
}

export interface Shelf {
  boxes: BoxSummary[];
  /** How many boxes are there but can't be read. */
  unreadable: number;
  /** A drive that boxes are kept on can't be reached just now. */
  away: boolean;
}

export interface Keeper {
  list(): Promise<Shelf>;
  /** A new box, from its first file. */
  make(id: string, text: string): Promise<void>;
  /** `earlier`: the box's own file was damaged or missing, and this is the last good copy of it. */
  open(id: string): Promise<{ text: string; earlier: boolean }>;
  save(id: string, text: string): Promise<void>;
  /** Into the Recycle Bin, or with `forGood` past it. */
  throwAway(id: string, forGood: boolean): Promise<void>;
  /** Off the shelf, when it can't be reached and won't be. The box itself stays as it is, wherever it is. */
  takeOff(id: string): Promise<void>;
  putOriginal(id: string, name: string, data: Blob): Promise<void>;
  /** The address of a photo or movie. The one who asked lets it go with `URL.revokeObjectURL`. */
  original(id: string, name: string): Promise<string>;
  /** The same for a photo to be shown whole, which may be a working copy of it. */
  wholePhoto(id: string, name: string): Promise<string>;
  /**
   * What to play for a home movie: the movie itself, or a working copy of the part that plays, once
   * that is made. Null when it can't be had. `anyway`: what was given before didn't play after all.
   */
  movie(id: string, part: PartOfMovie, anyway: boolean): Promise<MovieCopy | null>;
  /** The movies that will be needed, in order, so that they can be made ready. */
  moviesSoon(id: string, parts: PartOfMovie[]): void;
  /**
   * Has these pictures of a movie made, and tells of each when it is there. It is over after the last
   * one. Others asked for later, small or sharp, take the place of these.
   */
  strip(
    id: string,
    name: string,
    wanted: StillsWanted,
    tell: (sec: number, src: string) => void,
    stop: AbortSignal,
  ): Promise<void>;
  /** The still of a movie's scene that begins at this moment, for its print. Null when there is none. */
  sceneStill(id: string, name: string, sec: number): Promise<string | null>;
  /** The movie was put down: whatever is still being made of it is let go of. */
  leaveStrip(): void;
  /**
   * The address of a message or a song of their own, to play, or of a copy if the window can't play the file.
   * Null when it can't be had. `anyway`: what was given before didn't play after all.
   */
  sound(id: string, sound: SoundOf, anyway: boolean): Promise<string | null>;
  /**
   * Makes a photo's or movie's small copies: the two the table needs, or with `large` the largest too. False when the
   * page has to do it. `nowhere`: there is nothing to make them from, as its folder was moved or this is another PC.
   */
  makeCopiesAgain(id: string, name: string, large: boolean): Promise<boolean | 'nowhere'>;
  /**
   * Copies what the story shows into the box, behind everything else: photos stay where they lie until then. With
   * `all` the rest of the box goes in too. Answered when it is over, which may take long. Asked again for the same box
   * it begins anew, and the one before is over.
   */
  keepShown(id: string, shown: ShownFile[], all: boolean): Promise<CopiedIn>;
  putSmallCopy(id: string, name: string, data: Blob): Promise<void>;
  /** The same for a small copy. Null when it has to be made again. */
  smallCopy(id: string, name: string): Promise<string | null>;
  /** What is in a small copy, for one of many that are only looked at once. */
  smallCopyData(id: string, name: string): Promise<Blob | null>;
  /** Somebody begins to speak: about this photo, or over the show, `afterSec` after this photo came. */
  speak(id: string, nodeId: string, afterSec?: number): Promise<Speaking>;
  /** What was said in this box and is on no photo, as the PC stopped before the box was saved with it. */
  messagesFound(id: string): Promise<FoundMessage[]>;
  /**
   * Copies a sound into the box as it is: a message for this photo, or without one a song of their own.
   * `from`: the number of what was dropped (`Drag.held`) or chosen in the app, the file itself in a browser.
   */
  bringSound(id: string, from: number | File, nodeId?: string): Promise<Asset>;
  /** The box is closed and saved: sounds that were replaced or removed go into the Recycle Bin. */
  closed(id: string): Promise<void>;
}

/** Why something couldn't be done, when it matters to the person. */
export type Trouble =
  | 'no room'
  /** On this PC itself, where a video is made before it goes to the place that was chosen. */
  | 'pc full'
  /** Nothing can be put in the place that was chosen for a keepsake. */
  | 'shut'
  | 'newer'
  | 'not recycled'
  | 'already here'
  | 'gone'
  /** It is on a drive that can't be reached just now. */
  | 'away'
  /** It is let go of, as nothing shows it any more. */
  | 'stopped'
  | 'failed';

export class KeepError extends Error {
  readonly kind: Trouble;

  constructor(kind: Trouble, more: string) {
    super(more);
    this.kind = kind;
  }
}

export const troubleOf = (err: unknown): Trouble =>
  err instanceof KeepError ? err.kind : 'failed';
