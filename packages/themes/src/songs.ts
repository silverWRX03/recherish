/**
 * Song format v0 (Phase 3, 3d): what is known about each song that comes with the app, and which three a look
 * suggests. People pick any of them for any look (Decided #41). Data only, never code, so that a song goes in as
 * a file and a sheet of facts:
 *
 *   songs/ours/<song>.json     a song's sheet: made by scripts/songs/new.ts, and checked by ear
 *   songs/ours/<song>.m4a      the song itself
 *   songs/<set>/set.json       a set: the looks that suggest it, and a song for each stretch
 *
 * Who made a song is kept here, and never goes into a keepsake (Decided #18): `songsFor` leaves it behind.
 */
import type { SongSheet, StretchMood } from '@recherish/engine';
import { type Asset, Occasion, type Project } from '@recherish/schema';
import * as z from 'zod';

export const SONG_FORMAT = 0;

const Name = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,30}$/, 'use lowercase letters, numbers and dashes');
const Seconds = z.number().min(0).max(1800);

/** Where a song comes from, and that it may be passed on (TH5: CC0 only, #17). */
const License = z.strictObject({
  name: z.literal('CC0-1.0', 'only CC0 songs can go into a keepsake, use "CC0-1.0"'),
  /** Who made it, and the page that says it is free, with the day somebody looked. */
  by: z.string().min(1).max(200),
  from: z.string().max(400),
  checked: z.iso.date(),
});

const rising = (list: readonly number[]) => list.every((v, i) => i === 0 || v > (list[i - 1] ?? 0));

export const SongFile = z
  .strictObject({
    format: z.literal(SONG_FORMAT),
    id: Name,
    title: z.string().min(1).max(120),
    /** What it is like, for whoever picks songs: a few plain words ("Slow, peaceful piano, by Bach"). */
    words: z.string().min(1).max(40).optional(),
    /** Its place in the list they pick from. Those without one come last, by their titles. */
    place: z.number().int().min(1).max(99).optional(),
    license: License,
    /** SHA-256 of the sound file: a song is never swapped for another under the same name. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/, 'use 64 letters and numbers'),
    /** In seconds: how long the file is, and when its last note begins. */
    length: Seconds.min(1),
    lastNote: Seconds.min(1),
    /** When it is first really heard, if that isn't at once, and after when it is only a trace of itself. */
    begins: Seconds.optional(),
    thins: Seconds.optional(),
    /** Where a tune ends and the next begins: the song can come in or leave there. The first is 0. */
    doors: z.array(Seconds).min(1).max(200),
    /** Beats a minute, and every beat, in seconds. */
    tempo: z.number().min(30).max(300),
    beats: z.array(Seconds).max(6000),
    /** Those of them that begin a bar. */
    bars: z.array(Seconds).max(6000).default([]),
    /** How loud it is as TV stations measure it, and its highest peak in dB. */
    lufs: z.number().min(-60).max(0),
    peak: z.number().min(-60).max(6),
    /** Too merry for a memorial. */
    playful: z.boolean().default(false),
    /** The day somebody listened to every door and to the end. Without it, a machine's guess. */
    heard: z.iso.date().optional(),
  })
  .superRefine((s, ctx) => {
    const say = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (s.lastNote > s.length) say('lastNote', 'the last note comes after the end of the song');
    if ((s.begins ?? 0) >= (s.thins ?? s.length)) say('begins', 'it fades before it begins');
    if (s.doors[0] !== 0) say('doors', 'the first door is the beginning, 0');
    if (!rising(s.doors)) say('doors', 'put the doors in order');
    if ((s.doors.at(-1) ?? 0) >= s.lastNote) {
      say('doors', 'the last door comes before the last note');
    }
    if (!rising(s.beats)) say('beats', 'put the beats in order');
    const beats = new Set(s.beats);
    if (!s.bars.every((b) => beats.has(b))) say('bars', 'a bar begins on a beat');
    if ((s.beats.at(-1) ?? 0) > s.length) say('beats', 'a beat comes after the end of the song');
  });

/** No music, chosen by hand (`theme.music`). */
export const NO_MUSIC = 'none';
/** Just the songs in `theme.songs`, in their order (`theme.music`, Decided #41). */
export const PICKED_MUSIC = 'picked';

/** A song of a set: by its name, in the set's own folder, or by its folder and its name (`ours/aria`). */
const SongName = z
  .string()
  .regex(/^([a-z0-9][a-z0-9-]{0,30}\/)?[a-z0-9][a-z0-9-]{0,30}$/, 'use a name such as "ours/aria"');

export const SetFile = z.strictObject({
  format: z.literal(SONG_FORMAT),
  id: Name.refine(
    (id) => id !== NO_MUSIC && id !== PICKED_MUSIC,
    '"none" and "picked" mean something else, use another name',
  ),
  /** What it is called among ourselves. Nobody sees it in the app. */
  name: z.string().min(1).max(16),
  /** The first of them is for a look that no set names. */
  place: z.number().int().min(1).max(99),
  /** The looks that suggest it, and the occasions that ask for it whatever the look. */
  looks: z.array(Name).max(40),
  occasions: z.array(Occasion).max(12).default([]),
  /** Which song for which stretch of a story. One song can be for more than one. */
  songs: z.strictObject({ light: SongName, full: SongName, quiet: SongName }),
});

export type SongFile = z.infer<typeof SongFile>;

/** One of our songs: its sheet, and where it lies (`ours/aria`). By that a box and a keepsake know it. */
export interface OurSong extends SongFile {
  key: string;
}

export interface SongSet extends Omit<z.infer<typeof SetFile>, 'songs'> {
  songs: Readonly<Record<StretchMood, OurSong>>;
}

/** All that comes with the app. */
export interface OurMusic {
  /** Every song, in the order of the list people pick from. */
  songs: readonly OurSong[];
  sets: readonly SongSet[];
}

/** The first thing wrong with it, in plain words: one thing to fix at a time. */
function problemIn(what: string, error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue?.path.length ? issue.path.join(' → ') : 'the file';
  return `${what} can't be used: ${where}: ${issue?.message ?? 'something is missing'}.`;
}

/** Checks a song's sheet before it is used. `name` is what its file is called. */
export function loadSong(
  json: unknown,
  name: string,
): { ok: true; song: SongFile } | { ok: false; problem: string } {
  const read = SongFile.safeParse(json);
  if (!read.success) return { ok: false, problem: problemIn(`The song "${name}"`, read.error) };
  if (read.data.id !== name) {
    return { ok: false, problem: `The song "${name}" calls itself "${read.data.id}".` };
  }
  return { ok: true, song: read.data };
}

/** Checks a set, and finds its songs. `folder` is what its folder is called. */
function loadSet(
  folder: string,
  json: unknown,
  songs: ReadonlyMap<string, OurSong>,
): { ok: true; set: SongSet } | { ok: false; problem: string } {
  const no = (problem: string) => ({ ok: false, problem }) as const;
  const read = SetFile.safeParse(json);
  if (!read.success) return no(problemIn(`The songs in "${folder}"`, read.error));
  const { songs: names, ...set } = read.data;
  if (set.id !== folder) return no(`The songs in "${folder}" call themselves "${set.id}".`);
  const find = (name: string) => songs.get(name.includes('/') ? name : `${folder}/${name}`);
  const { light, full, quiet } = names;
  const [l, f, q] = [find(light), find(full), find(quiet)];
  if (l && f && q) return { ok: true, set: { ...set, songs: { light: l, full: f, quiet: q } } };
  const missing = l ? (f ? quiet : full) : light;
  return no(`The songs in "${folder}" ask for "${missing}", and it isn't there.`);
}

const byPlace = (a: OurSong, b: OurSong) =>
  (a.place ?? 100) - (b.place ?? 100) || (a.title < b.title ? -1 : 1);

/**
 * Every song and every set in a folder of songs, from the text files in it by path (`ours/aria.json`,
 * `warm/set.json`). A broken one is left out, and `problems` says why: a keepsake without music is better than
 * none.
 */
export function loadSongs(
  files: Readonly<Record<string, unknown>>,
): OurMusic & { problems: string[] } {
  const songs = new Map<string, OurSong>();
  const found: [folder: string, json: unknown][] = [];
  const problems: string[] = [];
  for (const [path, json] of Object.entries(files)) {
    const [file, folder] = path.split('/').reverse();
    if (!folder || !file?.endsWith('.json')) continue;
    const name = file.slice(0, -'.json'.length);
    if (name === 'set') {
      found.push([folder, json]);
      continue;
    }
    const read = loadSong(json, name);
    const key = `${folder}/${name}`;
    if (read.ok) songs.set(key, { ...read.song, key });
    else problems.push(read.problem);
  }
  const sets: SongSet[] = [];
  for (const [folder, json] of found) {
    const read = loadSet(folder, json, songs);
    if (read.ok) sets.push(read.set);
    else problems.push(read.problem);
  }
  sets.sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1));
  return { songs: [...songs.values()].sort(byPlace), sets, problems };
}

/**
 * The set a box is suggested: the one its file names, else the one its occasion asks for, else its look's own.
 * None when there are no songs, or somebody picked songs or no music.
 */
export function setFor(
  { theme, meta }: Pick<Project, 'theme' | 'meta'>,
  sets: readonly SongSet[],
): SongSet | undefined {
  if (theme.music === NO_MUSIC || theme.music === PICKED_MUSIC) return undefined;
  return (
    sets.find((s) => s.id === theme.music) ??
    sets.find((s) => s.occasions.includes(meta.occasion)) ??
    sets.find((s) => s.looks.includes(theme.themeId)) ??
    sets[0]
  );
}

/**
 * The songs of a box, in order, for `fitSongs`: the ones somebody picked, or else its set's, and after them
 * the family's own. Pure, and it takes along only what the player needs.
 */
export function songsFor(
  project: Pick<Project, 'theme' | 'meta' | 'assets'>,
  { songs, sets }: OurMusic,
): SongSheet[] {
  const { theme, meta, assets } = project;
  if (theme.music === NO_MUSIC) return [];
  if (theme.music === PICKED_MUSIC) {
    return (theme.songs ?? []).flatMap((id): SongSheet[] => {
      const ours = songs.find((s) => s.key === id);
      const sheet = ours ? toldOf(ours) : ownSong(id, assets);
      return sheet ? [{ ...sheet, picked: true }] : [];
    });
  }
  const set = setFor(project, sets);
  return [...(set ? ofSet(set, meta.occasion === 'memorial') : []), ...ownSongs(project)];
}

const toldOf = ({ key, begins, length, lastNote, thins, ...song }: OurSong): SongSheet => {
  const { doors, beats, bars, lufs } = song;
  return {
    id: key,
    length,
    lastNote,
    ...(begins === undefined ? {} : { begins }),
    ...(thins === undefined ? {} : { thins }),
    doors,
    beats,
    bars,
    lufs,
  };
};

function ofSet({ songs }: SongSet, memorial: boolean): SongSheet[] {
  const { light, full, quiet } = songs;
  // The quiet one comes last, whatever else it is for: the last song ends the story.
  const inOrder = [light, full].filter((s) => s !== quiet);
  const suits = new Map([...inOrder, quiet].map((s) => [s, new Set<StretchMood>()]));
  for (const mood of ['light', 'full', 'quiet'] as const) suits.get(songs[mood])?.add(mood);
  if (memorial) {
    // Never playful (ST1), as long as there is another. What is light elsewhere may open it, quietly.
    const calm = [...suits.keys()].filter((s) => !s.playful);
    if (calm.length) for (const s of suits.keys()) if (s.playful) suits.delete(s);
    suits.get(light)?.add('quiet');
  }
  return [...suits].map(([s, moods]) => ({ ...toldOf(s), suits: [...moods] }));
}

/** What is heard last in a song is its last note dying away, for about so long. */
const DIES_AWAY_SEC = 3;

/** One of the family's own (Decided #33). Nobody knows where its tunes end, so it has no doors. */
function ownSong(id: string, assets: readonly Asset[]): SongSheet | undefined {
  const asset = assets.find((a) => a.id === id);
  if (!asset?.durationSec || isSilent(asset)) return undefined;
  const { lufs, from, thins, until } = asset.loud ?? {};
  const length = Math.min(until ?? asset.durationSec, asset.durationSec);
  const lastNote = Math.max(length - DIES_AWAY_SEC, length / 2);
  const { at: beats = [], bars = [] } = asset.beat ?? {};
  return {
    id,
    length,
    lastNote,
    ...(from === undefined ? {} : { begins: from }),
    ...(thins === undefined ? {} : { thins }),
    doors: [0],
    beats,
    bars,
    lufs,
    own: true,
  };
}

/** All of the family's own songs that can be heard. */
export const ownSongs = ({ theme, assets }: Pick<Project, 'theme' | 'assets'>): SongSheet[] =>
  (theme.songs ?? []).flatMap((id) => ownSong(id, assets) ?? []);

/** Measured, and nothing can be heard in it. */
const isSilent = (asset: Asset) => asset.loud !== undefined && asset.loud.lufs === undefined;
