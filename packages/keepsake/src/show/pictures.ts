/**
 * The pictures the grounds are laid with. One is a megabyte or two of text, and in a long story a hundred pieces of
 * ground lie on the same few: handing it to each of them took more time than all else that is built for it. So a piece
 * of ground names its pictures, and one rule for all that have the same ones brings them.
 */
import { Rules } from './made/rules.ts';

let rules: Rules | undefined;
const pictures = new Map<string, number>();
const kinds = new Map<string, string>();

/** The name of a picture, to write in a `background` where its `url(...)` would stand. */
export function pic(url: string): string {
  const n = pictures.get(url) ?? pictures.size;
  pictures.set(url, n);
  return `url("#pic${n}")`;
}

/** Gives a piece of ground the pictures its `background` names. */
export function withPictures(e: HTMLElement): void {
  const named = e.style.backgroundImage;
  let kind = kinds.get(named);
  if (!kind) {
    kind = `show-kind-${kinds.size}`;
    kinds.set(named, kind);
    const all = [...pictures.keys()];
    const images = named.replace(/url\("?#pic(\d+)"?\)/g, (_, n) => `url(${all[Number(n)]})`);
    rules ??= new Rules();
    rules.add(`.${kind}{background-image:${images} !important}`);
  }
  e.classList.add(kind);
}

/** A show is taken down. Once no ground lies anywhere any more, nobody needs them. */
export function letPicturesGo(): void {
  if (document.querySelector('[class*="show-kind-"]')) return;
  rules?.dispose();
  rules = undefined;
  pictures.clear();
  kinds.clear();
}
