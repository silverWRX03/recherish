/**
 * What a keepsake folder is made of (V6): its page, and what lies beside it. The app on the PC presses
 * and cuts the files (`apps/desktop/src-tauri/src/keepsakes.rs`); this says which, and what each is
 * called there.
 */
import type { Keepsake } from '@recherish/themes';
import { cutMovies, fillPlayer, type KeepsakeFile, toFile } from './file.ts';

/** A file to put beside the page. `name` is the photo's or movie's own file in the box. */
export type Beside =
  | { kind: 'photo' | 'still'; name: string; to: string }
  /** Only from `from` to `to`, in whole thousandths of a second; `file` is what it is called there. */
  | { kind: 'movie'; name: string; from: number; to: number; file: string };

export interface KeepsakeFolder {
  page: string;
  beside: Beside[];
}

/** The keepsake as data, and every file it shows: for a folder, and for the TV video. */
export function layOut(keepsake: Keepsake): {
  file: KeepsakeFile;
  beside: Beside[];
  /** The same keepsake with only the parts of its movies that play. */
  short: Keepsake;
} {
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
      // Whatever kind of photo it was, it is pressed as a JPEG for the folder.
      beside.push({ kind: 'photo', name, to: `${a.id}.jpg` });
      return `media/${a.id}.jpg`;
    },
    (a) => `media/${a.id}-still.jpg`,
  );
  return { file, beside, short };
}

/** `player` is the built player page (`dist/keepsake.html`), and `title` whom the keepsake is for. */
export function toFolder(keepsake: Keepsake, player: string, title: string): KeepsakeFolder {
  const { file, beside } = layOut(keepsake);
  return { page: fillPlayer(player, file, title), beside };
}
