/**
 * What a keepsake folder is made of (V6): its page, and what lies beside it. The app on the PC presses
 * and cuts the files (`apps/desktop/src-tauri/src/keepsakes.rs`); this says which, and what each is
 * called there.
 */
import { defaultPart, gainOf } from '@recherish/engine';
import type { Asset } from '@recherish/schema';
import type { Keepsake } from '@recherish/themes';
import { cutMovies, fillPlayer, type KeepsakeFile, toFile } from './file.ts';
import type { RealSheet } from './real.ts';

/** By so many dB the copy is louder than what lies in the box. Without it, as loud. */
type Louder = { louder?: number };

/**
 * A file to put beside the page. `name` is the photo's, movie's or message's own file in the box, and `file`
 * what it is called there.
 */
export type Beside =
  | { kind: 'photo'; name: string; to: string }
  /** The movie's usual one, or of a chosen scene: the moment it begins, in thousandths of a second. */
  | { kind: 'still'; name: string; to: string; scene?: number }
  /**
   * Only from `from` to `to`, in whole thousandths of a second. A `silent` one is cut without its sound: what
   * was said in it may be nobody's business.
   */
  | ({
      kind: 'movie';
      name: string;
      from: number;
      to: number;
      file: string;
      silent?: true;
    } & Louder)
  /** A message, or a song of the family's own: the whole of it. */
  | ({ kind: 'sound'; name: string; file: string } & Louder)
  /** One of our songs, `songs/<set>/<song>.m4a`. */
  | { kind: 'song'; set: string; song: string; file: string };

export interface KeepsakeFolder {
  page: string;
  beside: Beside[];
}

const nameOf = (a: Asset) => a.path.slice(a.path.lastIndexOf('/') + 1);

function louder({ loud }: Asset): Louder {
  const { copy } = gainOf(loud);
  return copy > 0 ? { louder: copy } : {};
}

/** The keepsake as data, and every file it shows or plays: for a folder, and for the TV video. */
export function layOut(keepsake: Keepsake): {
  file: KeepsakeFile;
  beside: Beside[];
  /** The same keepsake with only the parts of its movies that play. */
  short: Keepsake;
} {
  const { keepsake: short, parts } = cutMovies(keepsake);
  const beside: Beside[] = [];
  // A movie can be in the story twice, and be heard only once.
  const heard = new Set(
    short.project.nodes.flatMap((n) => (n.kind === 'video' && !n.silent ? [n.assetId] : [])),
  );
  const assets = new Map(short.project.assets.map((a) => [a.id, a]));
  // Any other movie is only seen as a still: nobody has to carry along what never plays.
  const told = new Set(
    short.project.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
  );
  const plays = new Set(
    short.project.nodes.flatMap((n) => (n.kind === 'video' && told.has(n.id) ? [n.assetId] : [])),
  );
  const whole = new Map(keepsake.project.assets.map((a) => [a.path, a.durationSec]));
  let songs = 0;
  const file = toFile(
    short,
    (a) => {
      const name = nameOf(a);
      if (a.type === 'audio') {
        beside.push({ kind: 'sound', name, file: `${a.id}.m4a`, ...louder(a) });
        return `media/${a.id}.m4a`;
      }
      const part = parts.get(a.id);
      if (part) {
        const [from, end] = [Math.round(part.startSec * 1000), Math.round(part.endSec * 1000)];
        const sound = heard.has(a.id) ? louder(a) : { silent: true as const };
        if (plays.has(a.id))
          beside.push({ kind: 'movie', name, from, to: end, file: `${a.id}.mp4`, ...sound });
        const usual = defaultPart(whole.get(a.path), keepsake.theme.motion.moviePart).startSec;
        const chosen = from !== Math.floor(usual * 1000);
        const to = `${a.id}-still.jpg`;
        beside.push({ kind: 'still', name, to, ...(chosen ? { scene: from } : {}) });
        return `media/${plays.has(a.id) ? `${a.id}.mp4` : to}`;
      }
      // Whatever kind of photo it was, it is pressed as a JPEG for the folder.
      beside.push({ kind: 'photo', name, to: `${a.id}.jpg` });
      return `media/${a.id}.jpg`;
    },
    (a) => `media/${a.id}-still.jpg`,
    (id) => {
      const own = assets.get(id);
      const [set, song] = id.split('/');
      if (!own && !(set && song)) return undefined;
      songs++;
      const file = `song-${songs}.m4a`;
      if (own) beside.push({ kind: 'sound', name: nameOf(own), file, ...louder(own) });
      else beside.push({ kind: 'song', set: set as string, song: song as string, file });
      return `media/${file}`;
    },
  );
  return { file, beside, short };
}

/**
 * `player` is the built player page (`dist/keepsake.html`), and `title` whom the keepsake is for. `real` is what one in
 * Real is put together from.
 */
export function toFolder(
  keepsake: Keepsake,
  player: string,
  title: string,
  real?: Record<string, RealSheet>,
): KeepsakeFolder {
  const { file, beside } = layOut(keepsake);
  return { page: fillPlayer(player, real ? { ...file, real } : file, title), beside };
}
