/**
 * The photos and movies the TV video shows. Each is fetched whole and shown from the page's own memory: a
 * picture from another address would be left out of the drawing without a word.
 */
import type { KeepsakeMedia } from '@recherish/keepsake';
import { THUMB_SIZES, thumbName } from '../app/smallCopies.ts';

const BOX = 'https://box.localhost';
/** So many wait in memory at once. A photo is about a megabyte. */
const KEPT = 400;

export class FilmFiles {
  private readonly urls = new Map<string, string>();
  private readonly coming = new Map<string, Promise<void>>();
  private readonly boxId: string;
  private readonly media: KeepsakeMedia;

  constructor(boxId: string, media: KeepsakeMedia) {
    this.boxId = boxId;
    this.media = media;
  }

  /** What is on its way, by name. The picture isn't ready before all of it is here. */
  waits(): [string, Promise<void>][] {
    return [...this.coming];
  }

  /** The photo at the size it is shown: a whole table of them at full size is more than a PC can hold. */
  photo = (assetId: string, longEdgePx: number): string | undefined => {
    const large = this.media.picture(assetId)?.split('/').at(-1);
    const small = THUMB_SIZES.find((size) => longEdgePx <= size * 1.15);
    const full = `filming/${large}`;
    if (!small) return this.have(full);
    return this.have(`${this.boxId}/small/${thumbName(assetId, small)}`, full);
  };

  file = (name: string): string | undefined => this.have(`filming/${name}`);

  private have(path: string, otherwise?: string): string | undefined {
    const url = this.urls.get(path);
    if (url) {
      // The ones shown last are let go last.
      this.urls.delete(path);
      this.urls.set(path, url);
      return url;
    }
    if (!this.coming.has(path)) {
      const there = this.fetch(path, otherwise).finally(() => this.coming.delete(path));
      this.coming.set(path, there);
    }
    return undefined;
  }

  private async fetch(path: string, otherwise?: string): Promise<void> {
    let answer = await fetch(`${BOX}/${path}`);
    if (!answer.ok && otherwise) answer = await fetch(`${BOX}/${otherwise}`);
    if (!answer.ok) throw new Error(`${path} is not there`);
    this.urls.set(path, URL.createObjectURL(await answer.blob()));
  }

  /** Lets go of what was shown longest ago. Not while a picture is being made: it may show them. */
  tidy() {
    for (const [path, url] of this.urls) {
      if (this.urls.size <= KEPT) return;
      URL.revokeObjectURL(url);
      this.urls.delete(path);
    }
  }
}
