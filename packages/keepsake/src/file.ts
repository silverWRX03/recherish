/**
 * The keepsake as one file of data, inlined into the player page that the keepsake folder carries
 * (invariant 5: it plays from `file://`, with photos by relative path). It holds the keepsake
 * already laid out, so the folder plays exactly what Watch played, and only what the story shows:
 * no photo left out of the story, no note kept private, no day and no word that only the box knows,
 * nothing that names the app (Decided #18).
 */
import { type Bounds, type GrowingPlan, type MoviePart, moviePart } from '@recherish/engine';
import { type Asset, type Node, type Project, parseProject } from '@recherish/schema';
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
    /** The birthdays, one landing on the other. */
    growing?: GrowingPlan;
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

/** The named parts of a thing, where it has them. */
function only<T extends object, K extends keyof T>(thing: T, ...names: K[]): Pick<T, K> {
  const has = names.filter((name) => thing[name] !== undefined);
  return Object.fromEntries(has.map((name) => [name, thing[name]])) as Pick<T, K>;
}

/** A box must say when it was made. A keepsake has no need to, so every one says this. */
const NO_DAY = '2000-01-01T00:00:00.000Z';

/**
 * What the player needs of a box that is laid out already. The page is sent to the whole family, and
 * anyone can look inside it: so this names what goes along, and never what stays. The birthday, what
 * they wrote as a photo's date, the second it was taken: whatever isn't named here stays on the PC,
 * also what a box learns to hold one day.
 */
function toldOnly(
  project: Project,
  shown: readonly Asset[],
  mediaFor: (asset: Asset) => string,
): Project {
  return {
    ...only(project, 'schemaVersion', 'projectId', 'seed', 'partyMode'),
    meta: {
      ...only(project.meta, 'subjects', 'occasion'),
      title: '',
      createdAt: NO_DAY,
      updatedAt: NO_DAY,
    },
    theme: only(project.theme, 'themeId', 'themeVersion'),
    reveal: only(project.reveal, 'kind', 'at'),
    assets: shown.map((asset) => ({
      ...only(asset, 'id', 'type', 'width', 'height', 'durationSec'),
      path: mediaFor(asset),
      dateSource: 'unknown',
    })),
    groups: project.groups.map((g) => only(g, 'id', 'parentId', 'transform')),
    chapters: project.chapters.map((c) =>
      only(c, 'id', 'groupId', 'order', 'title', 'subtitle', 'mood'),
    ),
    nodes: project.nodes.map(toldNode),
    camera: only(project.camera, 'stops', 'ending', 'endingSec'),
  };
}

function toldNode(n: Node): Node {
  const base = {
    ...only(n, 'id', 'groupId', 'chapterId', 'transform', 'quarterTurns'),
    // A note kept private is not in the story, and neither is who wrote it.
    ...(n.back?.inStory ? { back: only(n.back, 'note', 'author', 'inStory') } : {}),
  };
  if (n.kind === 'note') return { ...base, ...only(n, 'kind', 'text', 'style') };
  if (n.kind === 'video') return { ...base, ...only(n, 'kind', 'assetId', 'videoPart') };
  return { ...base, ...only(n, 'kind', 'assetId') };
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
  const { project } = keepsake;
  const shown = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])));
  const kept = project.assets.filter((a) => shown.has(a.id));
  const stills = kept.flatMap((a): [string, string][] => {
    const still = a.type === 'video' ? stillFor?.(a) : undefined;
    return still ? [[a.id, still]] : [];
  });
  return {
    format: FILE_FORMAT,
    keepsake: {
      theme: keepsake.theme,
      project: toldOnly(project, kept, mediaFor),
      words: keepsake.words,
      bounds: keepsake.bounds,
      stopChapters: [...keepsake.stopChapters],
      spelled: keepsake.spelled,
      ...(keepsake.growing ? { growing: keepsake.growing } : {}),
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
    ...(k.growing ? { growing: k.growing } : {}),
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
