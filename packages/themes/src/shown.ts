/**
 * How much of a very full box is in its keepsake. Thousands of photos would each be the size of a stamp,
 * and take minutes to open: 240 are shown, and the rest stay on the table. What a person asked for comes on
 * top of those. It never takes the place of another, and nobody else comes or goes with it.
 */
import { moviesFor, talkedAt } from '@recherish/autobuilder';
import { moviePart, ZOOM_SEC } from '@recherish/engine';
import { type Node, type Project, type Stop, takenAt } from '@recherish/schema';
import type { Theme } from './format.ts';
import { insideOf } from './nests.ts';

/** About how many photos and movies a keepsake shows. */
export const SHOWN = 240;
/** In a slow look every stop lasts longer, so the story has fewer of them, and fewer movies play. */
const SLOW_STOPS = 42;
const SLOW_MOVIES = 14;
const SLOW = 1.3;
/** Where somebody chose a length, there are so many prints for each stop at one, or more. */
const FULL = 1.2;

type Print = Exclude<Node, { kind: 'note' }>;

/** The story with no more prints than a keepsake shows. `atLeast` is what its name needs, spelled in photos. */
export function shownIn(story: Project, look: string, atLeast = 0): Project {
  // A long story has a moment for more than that: then nearly all that is there has one.
  const told = story.camera.stops.filter((s) => s.target.kind === 'node').length;
  const long = story.camera.minutes === undefined ? 0 : Math.round(told * FULL);
  const most = Math.max(SHOWN, atLeast, long);
  const prints = story.nodes.filter((n): n is Print => n.kind !== 'note');
  if (prints.length <= most) return story;
  const seen = asSeen(story, look);

  const stops = new Map(
    story.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [[s.target.nodeId, s]] : [])),
  );
  // First as if nobody had asked for anything.
  const own = (n: Print) => stops.has(n.id) && !stops.get(n.id)?.asked;
  const keep = new Set(
    prints.filter((n) => own(n) || seen?.beside.includes(n.id)).map((n) => n.id),
  );
  // Movies before photos: there are few of them, and each took someone the trouble to film.
  for (const kind of seen ? [] : (['video', 'photo'] as const)) {
    const rest = prints.filter((n) => n.kind === kind && !keep.has(n.id) && n.seen !== 'passed');
    const room = most - keep.size;
    if (room <= 0) break;
    for (const n of spread(story, rest, room)) keep.add(n.id);
  }
  const over = talkedAt(story);
  for (const n of prints) if (stops.has(n.id) || over.has(n.id) || asked(n)) keep.add(n.id);
  return { ...story, nodes: story.nodes.filter((n) => n.kind === 'note' || keep.has(n.id)) };
}

/** The story with as many stops as there is time for at this look's pace, and those that were asked for. */
export function paced(story: Project, slowness: number): Project {
  if (slowness < SLOW) return story;
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const over = talkedAt(story);
  const stops = story.camera.stops.flatMap((stop) => {
    const n = stop.target.kind === 'node' && !stop.asked ? at.get(stop.target.nodeId) : undefined;
    return n && n.kind !== 'note'
      ? [{ stop, kind: n.kind, free: !asked(n) && !over.has(n.id), kept: n.seen === 'kept' }]
      : [];
  });
  const drop = new Set<(typeof stops)[number]>();
  const dropDownTo = (most: number, of: typeof stops) => {
    const free = of.filter((s) => s.free && !drop.has(s));
    const over = of.filter((s) => !drop.has(s)).length - most;
    // What somebody kept goes last.
    const [others, theirs] = [free.filter((s) => !s.kept), free.filter((s) => s.kept)];
    const some = Math.min(Math.max(over, 0), others.length);
    for (const s of evenly(others, some)) drop.add(s);
    for (const s of evenly(theirs, Math.min(Math.max(over - some, 0), theirs.length))) drop.add(s);
  };
  dropDownTo(
    SLOW_MOVIES,
    stops.filter((s) => s.kind === 'video'),
  );
  const movies = stops.filter((s) => s.kind === 'video' && !drop.has(s)).length;
  dropDownTo(
    SLOW_STOPS - movies,
    stops.filter((s) => s.kind === 'photo'),
  );
  if (!drop.size) return story;
  const gone = new Set([...drop].map((s) => s.stop));
  return {
    ...story,
    camera: { ...story.camera, stops: story.camera.stops.filter((s) => !gone.has(s)) },
  };
}

// ---- As somebody saw it -----------------------------------------------------------------------------

/** What somebody saw in this look who then changed something in it. */
const asSeen = ({ camera }: Project, look: string) =>
  camera.told?.look === look ? camera.told : undefined;

/** The story with only these moments, and whatever was asked for. */
function withMoments(story: Project, moments: readonly string[]): Project {
  const seen = new Set(moments);
  const over = talkedAt(story);
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const stays = (stop: Stop): boolean => {
    const n = stop.target.kind === 'node' ? at.get(stop.target.nodeId) : undefined;
    return !n || n.kind === 'note' || stop.asked || seen.has(n.id) || asked(n) || over.has(n.id);
  };
  return { ...story, camera: { ...story.camera, stops: story.camera.stops.filter(stays) } };
}

/**
 * The box as somebody watches it now: what has a moment in this keepsake keeps it from here on, in this look, and what
 * only lies there stays there. Without this, one photo less would have the others chosen afresh.
 */
export function asWatched(
  project: Project,
  { theme, project: shown }: { theme: Pick<Theme, 'id'>; project: Project },
): Project {
  const told = new Set(
    shown.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
  );
  const box = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.id])));
  const prints = shown.nodes.filter((n) => box.has(n.id)).map((n) => n.id);
  return {
    ...project,
    camera: {
      ...project.camera,
      told: {
        look: theme.id,
        moments: prints.filter((id) => told.has(id)),
        beside: prints.filter((id) => !told.has(id)),
      },
    },
  };
}

// ---- As long as somebody chose ---------------------------------------------------------------------

/** What waiting for a beat adds to a photo and to a movie, about; the ending; and the way along the line to a part. */
const WAITS_SEC = 0.25;
const ENDS_SEC = 14;
const PART_SEC = 1.5;
/** Growing up in seconds, where there are birthdays for it. */
const GROWS_SEC = 15;

type Motion = Theme['motion'];
/** What of a theme says how much of a box there is time for. */
export type Look = Pick<Theme, 'id' | 'motion'>;

/**
 * What it takes to go into things with photos inside and out again, in a story of so many stops. The short steps from
 * photo to photo in there make up for most of it; where the camera cuts from one to the next they can't.
 */
function nestsSec(stops: number, { hold, flight, between }: Motion): number {
  const { photos, each } = insideOf(stops);
  return photos
    ? (photos / each) * (between === 'cut' ? 1.4 * hold + 7.4 * flight : 2 * flight)
    : 0;
}

/** How long each stop of the story takes in this look, in seconds, and everything else in it. */
function times(story: Project, motion: Motion) {
  const { hold, flight, between } = motion;
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const of = (stop: Stop): number => {
    const n = stop.target.kind === 'node' ? at.get(stop.target.nodeId) : undefined;
    if (!n || n.kind === 'note') return 0;
    const flown = stop.transitionSec * flight;
    const way = between === 'cut' ? 0 : between === 'zoom' ? Math.max(flown, ZOOM_SEC) : flown;
    if (n.kind === 'photo') return stop.holdSec * hold + way + WAITS_SEC;
    const { startSec, endSec } = moviePart(n, assets.get(n.assetId), motion.moviePart);
    return Math.max(stop.holdSec * hold, endSec - startSec) + way + WAITS_SEC;
  };
  const parts = story.camera.stops.filter((s) => s.target.kind === 'group');
  const rest =
    ENDS_SEC +
    3.5 * hold +
    parts.reduce((sum, s) => sum + s.holdSec * hold + s.transitionSec * flight + PART_SEC, 0) +
    (story.meta.birthday ? GROWS_SEC : 0);
  return { of, rest };
}

/** About how many minutes the story takes in this look. */
export function minutesOf(story: Project, theme: Look): number {
  const told = inTime(story, theme);
  const { of, rest } = times(told, theme.motion);
  const prints = told.camera.stops.filter((s) => s.target.kind === 'node').length;
  return (
    told.camera.stops.reduce((sum, s) => sum + of(s), rest + nestsSec(prints, theme.motion)) / 60
  );
}

/** The story with as many stops as its look has time for: in the minutes somebody chose, or by itself. */
export function inTime(story: Project, { id, motion }: Look): Project {
  const { minutes } = story.camera;
  const seen = asSeen(story, id);
  if (seen) return withMoments(story, seen.moments);
  return minutes === undefined ? paced(story, motion.hold) : fitted(story, motion, minutes);
}

/**
 * As many of the box's stops as fill so many minutes: what was asked for, then movies, as many as eight minutes
 * have for their length, then photos. Where there aren't enough photos, more movies.
 */
function fitted(story: Project, motion: Motion, minutes: number): Project {
  const { of, rest } = times(story, motion);
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const over = talkedAt(story);
  const told = new Map<Print, Stop>();
  for (const stop of story.camera.stops) {
    const n = stop.target.kind === 'node' ? at.get(stop.target.nodeId) : undefined;
    if (n && n.kind !== 'note') told.set(n, stop);
  }
  const keep = new Set<Print>();
  let left = minutes * 60 - rest;
  const add = (prints: readonly Print[]) => {
    for (const n of prints) {
      keep.add(n);
      left -= of(told.get(n) as Stop);
    }
  };
  const free = (kind: Print['kind']) =>
    [...told.keys()].filter((n) => n.kind === kind && !keep.has(n));
  /** How many of these there is time for. */
  const room = (prints: readonly Print[]) => {
    const each = prints.reduce((sum, n) => sum + of(told.get(n) as Stop), 0) / prints.length;
    return prints.length ? Math.min(prints.length, Math.max(0, Math.round(left / each))) : 0;
  };
  add([...told.keys()].filter((n) => asked(n) || over.has(n.id) || told.get(n)?.asked));
  // Then what somebody kept as they looked through them, as far as there is time.
  const kept = [...told.keys()].filter((n) => n.seen === 'kept' && !keep.has(n));
  add(spread(story, kept, room(kept)));
  const movies = free('video');
  const usual = moviesFor(minutes) * (motion.hold < SLOW ? 1 : SLOW_MOVIES / 24);
  const playing = [...keep].filter((n) => n.kind === 'video').length;
  const some = Math.min(room(movies), Math.max(0, Math.round(usual) - playing));
  add(spread(story, movies, some));
  const photos = free('photo');
  // The more there are, the more of them live inside things, and going in and out takes its own time.
  const all = left;
  for (let i = 0; i < 4; i++) left = all - nestsSec(keep.size + room(photos), motion);
  add(spread(story, photos, room(photos)));
  const more = free('video');
  add(spread(story, more, room(more)));
  const gone = new Set([...told].filter(([n]) => !keep.has(n)).map(([, s]) => s));
  if (!gone.size) return story;
  return {
    ...story,
    camera: { ...story.camera, stops: story.camera.stops.filter((s) => !gone.has(s)) },
  };
}

/** Written or spoken on, picked, or a movie whose scene somebody chose. */
export function asked(n: Print): boolean {
  return Boolean(
    n.picked || n.back?.note?.trim() || n.back?.voiceAssetId || (n.kind === 'video' && n.videoPart),
  );
}

/** So many of these, from every part and all through its years, the sharpest of its neighbors each time. */
function spread(story: Project, prints: readonly Print[], room: number): Print[] {
  if (room <= 0) return [];
  if (prints.length <= room) return [...prints];
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const piles = new Map<string, Print[]>();
  for (const n of prints) piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), n]);
  const parts = [...piles.values()];
  const day = (n: Print) => {
    const asset = assets.get(n.assetId);
    return (asset && takenAt(asset)) ?? '9999';
  };
  const sharp = (n: Print) => assets.get(n.assetId)?.look?.sharp ?? 0;
  const counts = parts.map(() => 0);
  const share = parts.map((p) => (1 / parts.length + p.length / prints.length) / 2);
  for (let given = 0; given < room; given++) {
    let next = -1;
    let behind = Number.NEGATIVE_INFINITY;
    for (const [i, p] of parts.entries()) {
      const by = (share[i] as number) * room - (counts[i] as number);
      if ((counts[i] as number) < p.length && by > behind) [next, behind] = [i, by];
    }
    counts[next] = (counts[next] as number) + 1;
  }
  return parts.flatMap((part, i) => {
    const count = counts[i] as number;
    const row = [...part].sort((a, b) =>
      day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : a.id < b.id ? -1 : 1,
    );
    return Array.from({ length: count }, (_, k) => {
      const near = row.slice(
        Math.floor((k * row.length) / count),
        Math.floor(((k + 1) * row.length) / count),
      );
      return near.reduce((best, n) => (sharp(n) > sharp(best) ? n : best));
    });
  });
}

/** This many of them, evenly through the row. */
function evenly<T>(row: readonly T[], count: number): T[] {
  return Array.from(
    { length: count },
    (_, k) => row[Math.floor(((k + 0.5) * row.length) / count)] as T,
  );
}
