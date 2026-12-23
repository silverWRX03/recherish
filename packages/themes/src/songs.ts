/**
 * Song format v0 (Phase 3, 3d): what is known about each song that comes with the app, and which songs belong
 * together. Data only, never code, so that a song goes in as a file and a sheet of facts:
 *
 *   songs/<set>/set.json       a set: its name in the gear menu, the looks it goes with, a song for each stretch
 *   songs/<set>/<song>.json    a song's sheet: made by scripts/songs/new.ts, and checked by ear
 *   songs/<set>/<song>.m4a     the song itself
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
    license: License,
    /** SHA-256 of the sound file: a song is never swapped for another under the same name. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/, 'use 64 letters and numbers'),
    /** In seconds: how long the file is, and when its last note begins. */
    length: Seconds.min(1),
    lastNote: Seconds.min(1),
    /** Where a tune ends and the next begins: the song can come in or leave there. The first is 0. */
    doors: z.array(Seconds).min(1).max(200),
    /** Beats a minute, and every beat, in seconds. */
    tempo: z.number().min(30).max(300),
    beats: z.array(Seconds).max(6000),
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
    if (s.doors[0] !== 0) say('doors', 'the first door is the beginning, 0');
    if (!rising(s.doors)) say('doors', 'put the doors in order');
    if ((s.doors.at(-1) ?? 0) >= s.lastNote) {
      say('doors', 'the last door comes before the last note');
    }
    if (!rising(s.beats)) say('beats', 'put the beats in order');
    if ((s.beats.at(-1) ?? 0) > s.length) say('beats', 'a beat comes after the end of the song');
  });

export const SetFile = z.strictObject({
  format: z.literal(SONG_FORMAT),
  id: Name.refine((id) => id !== 'none', '"none" means no music, use another name'),
  /** What the parent sees in the gear menu: one plain word. */
  name: z.string().min(1).max(16),
  /** Its place in the menu. */
  place: z.number().int().min(1).max(99),
  /** The looks that bring it, and the occasions that ask for it whatever the look. */
  looks: z.array(Name).max(40),
  occasions: z.array(Occasion).max(12).default([]),
  /** Which song for which stretch of a story. One song can be for more than one. */
  songs: z.strictObject({ light: Name, full: Name, quiet: Name }),
});

export type SongFile = z.infer<typeof SongFile>;

export interface SongSet extends Omit<z.infer<typeof SetFile>, 'songs'> {
  songs: Readonly<Record<StretchMood, SongFile>>;
}

export type LoadedSet = { ok: true; set: SongSet } | { ok: false; problem: string };

/** The first thing wrong with it, in plain words: one thing to fix at a time. */
function problemIn(what: string, error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue?.path.length ? issue.path.join(' → ') : 'the file';
  return `${what} can't be used: ${where}: ${issue?.message ?? 'something is missing'}.`;
}

/** Checks a song's sheet before it is used. */
export function loadSong(
  json: unknown,
  name = 'song',
): { ok: true; song: SongFile } | { ok: false; problem: string } {
  const read = SongFile.safeParse(json);
  return read.success
    ? { ok: true, song: read.data }
    : { ok: false, problem: problemIn(`The song "${name}"`, read.error) };
}

/**
 * Checks a set and the songs it names before it is used. `folder` is what its folder is called, and
 * `sheets` holds the songs' sheets in it, by their files' names without the ending.
 */
export function loadSet(
  folder: string,
  json: unknown,
  sheets: Readonly<Record<string, unknown>>,
): LoadedSet {
  const no = (problem: string): LoadedSet => ({ ok: false, problem });
  const read = SetFile.safeParse(json);
  if (!read.success) return no(problemIn(`The songs in "${folder}"`, read.error));
  const { songs: names, ...set } = read.data;
  if (set.id !== folder) return no(`The songs in "${folder}" call themselves "${set.id}".`);
  const loaded = new Map<string, SongFile>();
  for (const name of new Set(Object.values(names))) {
    if (!(name in sheets)) {
      return no(`The songs in "${folder}" ask for "${name}", and it isn't there.`);
    }
    const read = loadSong(sheets[name], name);
    if (!read.ok) return read;
    if (read.song.id !== name) return no(`The song "${name}" calls itself "${read.song.id}".`);
    loaded.set(name, read.song);
  }
  const the = (mood: StretchMood) => loaded.get(names[mood]) as SongFile;
  const songs = { light: the('light'), full: the('full'), quiet: the('quiet') };
  return { ok: true, set: { ...set, songs } };
}

/**
 * Every set in a folder of songs, from the text files in it by path (`warm/set.json`), in the order of the
 * menu. A broken one is left out, and `problems` says why: a keepsake without music is better than none.
 */
export function loadSets(files: Readonly<Record<string, unknown>>): {
  sets: SongSet[];
  problems: string[];
} {
  const folders = new Map<string, Record<string, unknown>>();
  for (const [path, json] of Object.entries(files)) {
    const [name, folder] = path.split('/').reverse();
    if (!folder || !name?.endsWith('.json')) continue;
    folders.set(folder, { ...folders.get(folder), [name.slice(0, -'.json'.length)]: json });
  }
  const sets: SongSet[] = [];
  const problems: string[] = [];
  for (const [folder, { set, ...sheets }] of folders) {
    const loaded = loadSet(folder, set, sheets);
    if (loaded.ok) sets.push(loaded.set);
    else problems.push(loaded.problem);
  }
  sets.sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1));
  return { sets, problems };
}

/** No music, chosen by hand (`theme.music`). */
export const NO_MUSIC = 'none';

/**
 * The set a box has: the one chosen by hand, else the one its occasion asks for, else its look's own. None
 * when there are no songs, or no music is wanted.
 */
export function setFor(
  { theme, meta }: Pick<Project, 'theme' | 'meta'>,
  sets: readonly SongSet[],
): SongSet | undefined {
  if (theme.music === NO_MUSIC) return undefined;
  return (
    sets.find((s) => s.id === theme.music) ??
    sets.find((s) => s.occasions.includes(meta.occasion)) ??
    sets.find((s) => s.looks.includes(theme.themeId)) ??
    sets[0]
  );
}

/**
 * The songs of a box, in order, for `fitSongs`: its set's, and after them the family's own. Pure, and it
 * takes along only what the player needs.
 */
export function songsFor(
  project: Pick<Project, 'theme' | 'meta' | 'assets'>,
  sets: readonly SongSet[],
): SongSheet[] {
  if (project.theme.music === NO_MUSIC) return [];
  const set = setFor(project, sets);
  return [...(set ? ofSet(set, project.meta.occasion === 'memorial') : []), ...ownSongs(project)];
}

function ofSet({ id, songs }: SongSet, memorial: boolean): SongSheet[] {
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
  return [...suits].map(([s, moods]) => ({
    id: `${id}/${s.id}`,
    length: s.length,
    lastNote: s.lastNote,
    doors: s.doors,
    beats: s.beats,
    lufs: s.lufs,
    suits: [...moods],
  }));
}

/** What is heard last in a song is its last note dying away, for about so long. */
const DIES_AWAY_SEC = 3;

/** The family's own songs (Decided #33). Nobody knows where their tunes end, so they have no doors. */
export function ownSongs({ theme, assets }: Pick<Project, 'theme' | 'assets'>): SongSheet[] {
  return (theme.songs ?? []).flatMap((id): SongSheet[] => {
    const asset = assets.find((a) => a.id === id);
    if (!asset?.durationSec || isSilent(asset)) return [];
    const { lufs, until } = asset.loud ?? {};
    const length = Math.min(until ?? asset.durationSec, asset.durationSec);
    const lastNote = Math.max(length - DIES_AWAY_SEC, length / 2);
    return [{ id, length, lastNote, doors: [0], beats: [], lufs, own: true }];
  });
}

/** Measured, and nothing can be heard in it. */
const isSilent = (asset: Asset) => asset.loud !== undefined && asset.loud.lufs === undefined;
