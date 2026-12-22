/**
 * The keepsake as one file of data, inlined into the player page that the keepsake folder carries
 * (invariant 5: it plays from `file://`, with photos by relative path). It holds the keepsake
 * already laid out, so the folder plays exactly what Watch played, and only what the story shows:
 * no photo left out of the story, no note kept private, nothing that names the app (Decided #18).
 */
import { type Bounds, type MoviePart, moviePart } from '@recherish/engine';
import { type Asset, type Node, parseProject } from '@recherish/schema';
import type { MovieFile } from '@recherish/table';
import {
  type Favorite,
  type Keepsake,
  type LinePlan,
  loadFavorite,
  loadTheme,
  type Word,
} from '@recherish/themes';
import { type Played, play } from './keepsake.ts';

export const FILE_FORMAT = 1;

export interface KeepsakeFile {
  format: typeof FILE_FORMAT;
  keepsake: {
    theme: Keepsake['theme'];
    project: Keepsake['project'];
    words: Word[];
    bounds: Bounds | null;
    stopChapters: [string, string][];
    spelled: boolean;
    /** Drawn as one line by what they love: the whole plan of it, its sheets included. */
    line?: LinePlan;
  };
  /**
   * A still picture for each home movie, by asset, shown on its print while the movie isn't shown.
   * Optional, so keepsakes saved before home movies still open; a movie print without one stays
   * plain paper until its movie is shown.
   */
  stills?: [string, string][];
}

/** Where the player page keeps its keepsake. */
export const DATA_ID = 'keepsake';

/**
 * The same keepsake, for a folder that holds only the part of each home movie that plays: every movie
 * begins at 0 there. `parts` says which part of each to cut, in seconds, whole thousandths of one.
 */
export function cutMovies(keepsake: Keepsake): {
  keepsake: Keepsake;
  parts: ReadonlyMap<string, MoviePart>;
} {
  const { project } = keepsake;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const partSec = keepsake.theme.motion.moviePart;
  const parts = new Map<string, MoviePart>();
  for (const n of project.nodes) {
    if (n.kind !== 'video') continue;
    const part = moviePart(n, assets.get(n.assetId), partSec);
    // A movie that is in the story twice, a part each time, is one file that holds both.
    const was = parts.get(n.assetId) ?? part;
    parts.set(n.assetId, {
      startSec: Math.floor(Math.min(was.startSec, part.startSec) * 1000) / 1000,
      endSec: Math.ceil(Math.max(was.endSec, part.endSec) * 1000) / 1000,
    });
  }
  const nodes = project.nodes.map((n): Node => {
    const cut = n.kind === 'video' ? parts.get(n.assetId) : undefined;
    if (n.kind !== 'video' || !cut) return n;
    const { startSec, endSec } = moviePart(n, assets.get(n.assetId), partSec);
    return {
      ...n,
      videoPart: { startSec: startSec - cut.startSec, endSec: endSec - cut.startSec },
    };
  });
  const shorter = project.assets.map((a) => {
    const cut = parts.get(a.id);
    return cut ? { ...a, durationSec: cut.endSec - cut.startSec } : a;
  });
  return { keepsake: { ...keepsake, project: { ...project, nodes, assets: shorter } }, parts };
}

/**
 * The keepsake as data for the folder. `mediaFor` gives each photo's or movie's path in the folder,
 * relative to the player page and under `media/`, as in a box; `stillFor` gives the path of a still
 * picture for each home movie.
 */
export function toFile(
  keepsake: Keepsake,
  mediaFor: (asset: Asset) => string,
  stillFor?: (asset: Asset) => string | undefined,
): KeepsakeFile {
  const project = keepsake.project;
  const shown = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])));
  const nodes = project.nodes.map((n): Node => {
    if (!n.back || n.back.inStory) return n;
    const { back: _private, ...rest } = n;
    return rest as Node;
  });
  const kept = project.assets.filter((a) => shown.has(a.id));
  const assets = kept.map((asset) => {
    // A photo's own file name and fingerprint stay on the PC that made the keepsake.
    const { originalName: _fileName, contentHash: _hash, ...a } = asset;
    return { ...a, path: mediaFor(asset) };
  });
  const stills = kept.flatMap((a): [string, string][] => {
    const still = a.type === 'video' ? stillFor?.(a) : undefined;
    return still ? [[a.id, still]] : [];
  });
  return {
    format: FILE_FORMAT,
    keepsake: {
      theme: keepsake.theme,
      project: { ...project, nodes, assets },
      words: keepsake.words,
      bounds: keepsake.bounds,
      stopChapters: [...keepsake.stopChapters],
      spelled: keepsake.spelled,
      ...(keepsake.line ? { line: keepsake.line } : {}),
    },
    ...(stills.length ? { stills } : {}),
  };
}

export type Opened =
  | {
      ok: true;
      played: Played;
      /** Where to find each photo's picture, a movie print's still, and each movie. */
      media: KeepsakeMedia;
    }
  | { ok: false; problem: string };

/** The pictures and movies beside the player page, by asset. */
export interface KeepsakeMedia {
  /** A photo, or a home movie's still, to show on its print. */
  picture: (assetId: string) => string | undefined;
  /** A home movie itself; null for anything that isn't one. */
  movie: (assetId: string) => MovieFile | null;
}

/** Reads a keepsake back, checking it the same way the app checks everything it reads. */
export function openFile(data: unknown): Opened {
  const file = data as Partial<KeepsakeFile> | null;
  const k = file?.keepsake;
  if (!file || file.format !== FILE_FORMAT || !k) {
    return { ok: false, problem: "This keepsake can't be opened." };
  }
  const theme = loadTheme(k.theme);
  if (!theme.ok) return { ok: false, problem: "This keepsake's look can't be used." };
  const project = parseProject(k.project);
  if (!project.ok) return { ok: false, problem: "This keepsake can't be opened." };
  const favorites: Favorite[] = [];
  for (const sheet of k.line?.favorites ?? []) {
    const loaded = loadFavorite(sheet);
    if (!loaded.ok) return { ok: false, problem: "This keepsake can't be opened." };
    favorites.push(loaded.favorite);
  }
  const keepsake: Keepsake = {
    theme: theme.theme,
    project: project.project,
    words: k.words ?? [],
    bounds: k.bounds ?? null,
    stopChapters: new Map(k.stopChapters ?? []),
    spelled: Boolean(k.spelled),
    ...(k.line ? { line: { ...k.line, favorites } } : {}),
  };
  const assets = new Map(keepsake.project.assets.map((a) => [a.id, a]));
  const stills = new Map(Array.isArray(file.stills) ? file.stills : []);
  const media: KeepsakeMedia = {
    picture: (id) => {
      const a = assets.get(id);
      return a?.type === 'video' ? stills.get(id) : a?.path;
    },
    movie: (id) => {
      const a = assets.get(id);
      return a?.type === 'video' ? { src: a.path, startSec: 0 } : null;
    },
  };
  return { ok: true, played: play(keepsake), media };
}

/** The player page with a keepsake inside it, and the name of whom it is for as its title. */
export function fillPlayer(html: string, file: KeepsakeFile, title: string): string {
  // Inside a script element only `</script` and `<!--` could end it early: write every `<` escaped.
  const json = JSON.stringify(file).replaceAll('<', '\\u003c');
  const empty = `<script type="application/json" id="${DATA_ID}"></script>`;
  if (!html.includes(empty)) throw new Error('not a keepsake player page');
  const text = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return html
    .replace(empty, () => `<script type="application/json" id="${DATA_ID}">${json}</script>`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${text}</title>`);
}
