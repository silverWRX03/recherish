/**
 * Where boxes are kept. There are two ways: a folder on the PC, in the app (`onPC.ts`), and the
 * browser's own private file area, for development and the browser tests (`inBrowser.ts`). The rest of
 * the app goes through `storage.ts` and doesn't know which one it has.
 */
export interface BoxSummary {
  id: string;
  title: string;
  subjects: string[];
  updatedAt: string;
  photoCount: number;
  coverAssetId?: string | undefined;
  /** Quarter turns the person gave that photo. */
  coverTurns: number;
}

export interface Shelf {
  boxes: BoxSummary[];
  /** How many boxes are there but can't be read. */
  unreadable: number;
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
  putOriginal(id: string, name: string, data: Blob): Promise<void>;
  /** The address of a photo or movie. The one who asked lets it go with `URL.revokeObjectURL`. */
  original(id: string, name: string): Promise<string>;
  /** The same for a photo to be shown whole, which may be a working copy of it. */
  wholePhoto(id: string, name: string): Promise<string>;
  /** Makes a photo's small copies again. False when the page has to do it. */
  makeCopiesAgain(id: string, name: string): Promise<boolean>;
  putSmallCopy(id: string, name: string, data: Blob): Promise<void>;
  /** The same for a small copy. Null when it has to be made again. */
  smallCopy(id: string, name: string): Promise<string | null>;
}

/** Why something couldn't be done, when it matters to the person. */
export type Trouble = 'no room' | 'newer' | 'not recycled' | 'already here' | 'gone' | 'failed';

export class KeepError extends Error {
  readonly kind: Trouble;

  constructor(kind: Trouble, more: string) {
    super(more);
    this.kind = kind;
  }
}

export const troubleOf = (err: unknown): Trouble =>
  err instanceof KeepError ? err.kind : 'failed';
