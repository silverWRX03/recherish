/**
 * What a keepsake folder is made of (V6): its page, and what lies beside it. The app on the PC copies
 * and cuts the files (`apps/desktop/src-tauri/src/keepsakes.rs`); this says which, and what each is
 * called there.
 */
import type { Keepsake } from '@recherish/themes';
import { cutMovies, fillPlayer, toFile } from './file.ts';

/** A file to put beside the page. `name` is the photo's or movie's own file in the box. */
export type Beside =
  | { kind: 'photo' | 'still'; name: string; to: string }
  /** Only from `from` to `to`, in whole thousandths of a second; `file` is what it is called there. */
  | { kind: 'movie'; name: string; from: number; to: number; file: string };

export interface KeepsakeFolder {
  page: string;
  beside: Beside[];
}

/** `player` is the built player page (`dist/keepsake.html`), and `title` whom the keepsake is for. */
export function toFolder(keepsake: Keepsake, player: string, title: string): KeepsakeFolder {
  const { keepsake: short, parts } = cutMovies(keepsake);
  const beside: Beside[] = [];
  const file = toFile(
    short,
    (a) => {
      const name = a.path.slice(a.path.lastIndexOf('/') + 1);
      const part = parts.get(a.id);
      if (part) {
        const [from, to] = [Math.round(part.startSec * 1000), Math.round(part.endSec * 1000)];
        beside.push({ kind: 'movie', name, from, to, file: `${a.id}.mp4` });
        beside.push({ kind: 'still', name, to: `${a.id}-still.jpg` });
        return `media/${a.id}.mp4`;
      }
      // No browser opens a scan: its working copy goes along instead.
      const ending = name.slice(name.lastIndexOf('.') + 1).replace(/^tiff?$/, 'jpg');
      beside.push({ kind: 'photo', name, to: `${a.id}.${ending}` });
      return `media/${a.id}.${ending}`;
    },
    (a) => `media/${a.id}-still.jpg`,
  );
  return { page: fillPlayer(player, file, title), beside };
}
