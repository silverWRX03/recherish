/**
 * The keepsake as one file of data, inlined into the player page that the keepsake folder carries
 * (invariant 5: it plays from `file://`, with photos by relative path). It holds the keepsake
 * already laid out, so the folder plays exactly what Watch played, and only what the story shows:
 * no photo left out of the story, no note kept private, no day and no word that only the box knows,
 * nothing that names the app (Decided #18).
 */
import {
  type Aged,
  type Bounds,
  type GrowingPlan,
  type MoviePart,
  moviePart,
  personOf,
  type SongSheet,
} from '@recherish/engine';
import {
  type Asset,
  type Node,
  type Project,
  parseProject,
  type VideoNode,
} from '@recherish/schema';
import type { MovieFile } from '@recherish/table';
import {
  type Favorite,
  type Flower,
  type Keepsake,
  type LinePlan,
  loadFavorite,
  loadTheme,
  type Page,
  type Word,
} from '@recherish/themes';
import { type Played, play } from './keepsake.ts';
import type { RealSheet } from './real.ts';

export const FILE_FORMAT = 1;

export interface KeepsakeFile {
  format: typeof FILE_FORMAT;
  keepsake: {
    theme: Keepsake['theme'];
    project: Keepsake['project'];
    words: Word[];
    /** Pages with little photos on them. */
    pages?: Page[];
    /** Pressed flowers on the page. */
    flowers?: Flower[];
    bounds: Bounds | null;
    stopChapters: [string, string][];
    spelled: boolean;
    /** The birthdays, one landing on the other. */
    growing?: GrowingPlan;
    /** Drawn as one line by what they love: the whole plan of it, its sheets included. */
    line?: LinePlan;
    /** The prints that look their age: what is seen of when each was taken, and no more. */
    aged?: [string, Aged][];
    /** Whose handwriting is whose, of those whose notes are here. */
    hands?: [string, number][];
    songs?: SongSheet[];
  };
  /**
   * A still picture for each home movie, by asset, shown on its print while the movie isn't shown.
   * Optional, so keepsakes saved before home movies still open; a movie print without one stays
   * plain paper until its movie is shown.
   */
  stills?: [string, string][];
  /** Where each song that is heard lies beside the page, by its sheet's id. */
  songs?: [string, string][];
  /** For one in Real: every picture it is put together from, inside this file. */
  real?: Record<string, RealSheet>;
}

/** Where the player page keeps its keepsake. */
export const DATA_ID = 'keepsake';

/**
 * The same keepsake, for a folder that holds only the parts of the home movies that play: every movie begins
 * at 0 there. `parts` says which part of each to cut, in seconds, whole thousandths of one. A movie that is
 * in the story more than once is a movie for each scene, unless they overlap: what lies between two scenes
 * nobody has chosen, so it stays at home.
 */
export function cutMovies(keepsake: Keepsake): {
  keepsake: Keepsake;
  parts: ReadonlyMap<string, MoviePart>;
} {
  const { project } = keepsake;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const partSec = keepsake.theme.motion.moviePart;
  const scenes = project.nodes.flatMap((n) =>
    n.kind === 'video'
      ? [{ node: n.id, assetId: n.assetId, ...moviePart(n, assets.get(n.assetId), partSec) }]
      : [],
  );
  const parts = new Map<string, MoviePart>();
  const cuts: { of: Asset; id: string }[] = [];
  const nodes = new Map<string, Pick<VideoNode, 'assetId' | 'videoPart'>>();
  for (const of of project.assets) {
    const own = scenes.filter((s) => s.assetId === of.id).sort((a, b) => a.startSec - b.startSec);
    let id = of.id;
    let cut: MoviePart | undefined;
    for (const { node, startSec, endSec } of own) {
      const end = Math.ceil(endSec * 1000) / 1000;
      if (cut && startSec < cut.endSec) cut.endSec = Math.max(cut.endSec, end);
      else {
        for (let n = 2; parts.has(id) || (id !== of.id && assets.has(id)); n++)
          id = `${of.id.slice(0, 60)}-${n}`;
        cut = { startSec: Math.floor(startSec * 1000) / 1000, endSec: end };
        parts.set(id, cut);
        cuts.push({ of, id });
      }
      const videoPart = { startSec: startSec - cut.startSec, endSec: endSec - cut.startSec };
      nodes.set(node, { assetId: id, videoPart });
    }
  }
  const shorter = project.assets.flatMap((a): Asset[] => {
    const own = cuts.filter((c) => c.of === a);
    if (!own.length) return [a];
    return own.map(({ id }) => {
      const { startSec, endSec } = parts.get(id) as MoviePart;
      return { ...a, id, durationSec: endSec - startSec };
    });
  });
  const cut: Project = {
    ...project,
    nodes: project.nodes.map(
      (n): Node => (n.kind === 'video' && nodes.has(n.id) ? { ...n, ...nodes.get(n.id) } : n),
    ),
    assets: shorter,
  };
  return { keepsake: { ...keepsake, project: cut }, parts };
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
  heard: ReadonlySet<string>,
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
      ...(asset.loud ? { loud: only(asset.loud, 'lufs') } : {}),
      path: mediaFor(asset),
      dateSource: 'unknown',
    })),
    groups: project.groups.map((g) => only(g, 'id', 'parentId', 'transform')),
    chapters: project.chapters.map((c) =>
      only(c, 'id', 'groupId', 'order', 'title', 'subtitle', 'mood'),
    ),
    nodes: project.nodes.map((n) => toldNode(n, heard.has(n.id))),
    camera: only(project.camera, 'stops', 'ending', 'endingSec'),
    ...(project.voiceOvers
      ? { voiceOvers: project.voiceOvers.filter((v) => shown.some((a) => a.id === v.voiceAssetId)) }
      : {}),
  };
}

function toldNode(n: Node, heard: boolean): Node {
  const base = {
    ...only(n, 'id', 'groupId', 'chapterId', 'transform', 'quarterTurns'),
    // What is kept private is not in the story: no note, no message, and not whose they are.
    ...(n.back?.inStory
      ? {
          back: {
            ...only(n.back, 'note', 'author', 'inStory'),
            ...(heard ? only(n.back, 'voiceAssetId') : {}),
          },
        }
      : {}),
  };
  if (n.kind === 'note') return { ...base, ...only(n, 'kind', 'text', 'style') };
  if (n.kind === 'video') return { ...base, ...only(n, 'kind', 'assetId', 'videoPart', 'silent') };
  return { ...base, ...only(n, 'kind', 'assetId') };
}

/**
 * The keepsake as data for the folder. `mediaFor` gives the path of each photo, movie and message in the
 * folder, relative to the player page and under `media/`, as in a box; `stillFor` gives the path of a still
 * picture for each home movie, and `songFor` of each song, by its sheet's id.
 */
export function toFile(
  keepsake: Keepsake,
  mediaFor: (asset: Asset) => string,
  stillFor?: (asset: Asset) => string | undefined,
  songFor?: (song: string) => string | undefined,
): KeepsakeFile {
  const { project } = keepsake;
  // Only what is heard goes along.
  const { messages, voices, sounds } = play(keepsake).timeline;
  const shown = new Set([
    ...project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])),
    ...messages.map((m) => m.assetId),
    ...voices.map((v) => v.assetId),
  ]);
  const kept = project.assets.filter((a) => shown.has(a.id));
  const stills = kept.flatMap((a): [string, string][] => {
    const still = a.type === 'video' ? stillFor?.(a) : undefined;
    return still ? [[a.id, still]] : [];
  });
  // A name nobody sees in the keepsake isn't told either: neither who is in no photo of it, nor who wrote in private.
  const wrote = new Set(
    project.nodes.flatMap((n) =>
      n.back?.inStory && n.back.author ? [personOf(n.back.author)] : [],
    ),
  );
  const hands = [...(keepsake.hands ?? [])].filter(([person]) => wrote.has(person));
  const aged = [...(keepsake.aged ?? [])].filter(([id]) => shown.has(id));
  const sung = new Set(sounds.flatMap((s) => (s.kind === 'song' ? [s.source] : [])));
  const songs = [...sung].flatMap((id): [string, string][] => {
    const song = songFor?.(id);
    return song ? [[id, song]] : [];
  });
  return {
    format: FILE_FORMAT,
    keepsake: {
      theme: keepsake.theme,
      project: toldOnly(project, kept, mediaFor, new Set(messages.map((m) => m.nodeId))),
      words: keepsake.words,
      ...(keepsake.pages ? { pages: keepsake.pages } : {}),
      ...(keepsake.flowers ? { flowers: keepsake.flowers } : {}),
      bounds: keepsake.bounds,
      stopChapters: [...keepsake.stopChapters],
      spelled: keepsake.spelled,
      ...(keepsake.growing ? { growing: keepsake.growing } : {}),
      ...(keepsake.line ? { line: keepsake.line } : {}),
      ...(aged.length ? { aged } : {}),
      ...(hands.length ? { hands } : {}),
      ...(keepsake.songs?.length ? { songs: keepsake.songs.map(toldSong) } : {}),
    },
    ...(stills.length ? { stills } : {}),
    ...(songs.length ? { songs } : {}),
  };
}

/** What the player needs to fit a song: never who made it, or where it came from. */
const toldSong = (song: SongSheet): SongSheet =>
  only(
    song,
    'id',
    'length',
    'lastNote',
    'doors',
    'beats',
    'bars',
    'lufs',
    'suits',
    'own',
    'picked',
  );

export type Opened =
  | {
      ok: true;
      played: Played;
      real: Record<string, RealSheet>;
      /** Where to find each photo's picture, a movie print's still, and each movie and sound. */
      media: KeepsakeMedia;
    }
  | { ok: false; problem: string };

/** The pictures, movies and sounds beside the player page, by asset. */
export interface KeepsakeMedia {
  /** A photo, or a home movie's still, to show on its print. */
  picture: (assetId: string) => string | undefined;
  /** A home movie itself; null for anything that isn't one. */
  movie: (assetId: string) => MovieFile | null;
  /** A message, or a song by its sheet's id; null for anything else. */
  sound: (source: string) => string | null;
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
    ...(Array.isArray(k.pages) ? { pages: k.pages } : {}),
    ...(Array.isArray(k.flowers) ? { flowers: k.flowers } : {}),
    bounds: k.bounds ?? null,
    stopChapters: new Map(k.stopChapters ?? []),
    spelled: Boolean(k.spelled),
    ...(k.growing ? { growing: k.growing } : {}),
    ...(k.line ? { line: { ...k.line, favorites } } : {}),
    aged: new Map(Array.isArray(k.aged) ? k.aged : []),
    ...(Array.isArray(k.hands) ? { hands: new Map(k.hands) } : {}),
    ...(Array.isArray(k.songs) ? { songs: k.songs } : {}),
  };
  const assets = new Map(keepsake.project.assets.map((a) => [a.id, a]));
  const stills = new Map(Array.isArray(file.stills) ? file.stills : []);
  const songs = new Map(Array.isArray(file.songs) ? file.songs : []);
  const media: KeepsakeMedia = {
    picture: (id) => {
      const a = assets.get(id);
      return a?.type === 'video' ? stills.get(id) : a?.path;
    },
    movie: (id) => {
      const a = assets.get(id);
      return a?.type === 'video' ? { src: a.path, startSec: 0 } : null;
    },
    sound: (source) => {
      const a = assets.get(source);
      return a?.type === 'audio' ? a.path : (songs.get(source) ?? null);
    },
  };
  return { ok: true, played: play(keepsake), media, real: file.real ?? {} };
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
