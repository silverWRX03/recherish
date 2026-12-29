/**
 * Fitting songs to a story (Phase 3, `docs/phases/phase-3.md`, 3d): which song plays when, where it comes
 * in and where it leaves. Pure, and worked out from the story and the songs' own sheets.
 *
 * The last song is fitted from its last note backwards, the ones before it from the front. Songs change at
 * "doors", the places where a tune ends: the next one's first beat falls where this one's next would have, and this
 * one fades away under it. Or they change under a home movie, where nobody hears it (Decided #52). Of all the ways
 * they can lie, the one that costs least is taken: `COST` says what a listener would mind, and how much.
 */
import type { Project } from '@recherish/schema';
import { clamp, lerp } from './math.ts';
import { REST } from './rounds.ts';
import { gainOf, type LoudPoint } from './sound.ts';

export type StretchMood = 'light' | 'full' | 'quiet';

/** What is known about a song, found once and checked by ear. Times are seconds into its file. */
export interface SongSheet {
  /** `<set>/<song>` for one of ours, the asset's id for one of the family's own. */
  id: string;
  /** Its length, and its last note: after that it only dies away. */
  length: number;
  lastNote: number;
  /** When it is first really heard, if that isn't at once. */
  begins?: number;
  /** After when it is only a trace of itself: it fades long before its end, or its last notes are very soft. */
  thins?: number;
  /** Where a tune ends, and the song can come in or leave. In order; the beginning is always one. */
  doors: readonly number[];
  /** Its beats, in order. */
  beats: readonly number[];
  /** Those of them that begin a bar. */
  bars?: readonly number[];
  /** Its loudness as TV stations measure it. None when it was never measured. */
  lufs?: number;
  /** The stretches it was chosen for. Without it, any. */
  suits?: readonly StretchMood[];
  /** One of the family's own (Decided #33): heard whatever it costs, after all of ours. */
  own?: boolean;
  /** Somebody picked it (Decided #41), and then all of them are: heard whatever it costs, in their order. */
  picked?: boolean;
}

/** A stretch of the story that wants a song of its own, in order. */
export interface Stretch {
  start: number;
  end: number;
  mood: StretchMood;
  /** Where one part turns to the next within it: a good place for a song to go round again. */
  turns?: readonly number[];
}

/** A song in the story, as loud as it would be if nobody spoke. */
export interface PlacedSong {
  song: string;
  start: number;
  /** When it has died away. The last one rings on a little after the story (`RING_SEC`). */
  end: number;
  /** Where in the song it begins. */
  from: number;
  /** Its own loudness is in it already, so that every song is about as loud as the others. */
  loud: readonly LoudPoint[];
  /** It leaves under this one of the movies it was fitted to, and the next one comes in there. */
  under?: number;
}

/** After the last picture, the last note may ring until the light has gone down on it. */
export const RING_SEC = REST.still + REST.down;

/** How loud the music is in each stretch, and at the very end, against its fullest. To be set by ear. */
const LEVEL = { light: 0.8, full: 1, quiet: 0.55, ending: 0.7 } as const;
/** The end of the story, where the quiet song may be heard again. */
const ENDING_SEC = 12;
/** From the loudness of one stretch to that of the next. */
const TURN_SEC = 6;

/** So long a song may go on past its door until the next one comes. */
const PAUSE_SEC = 3;
/** It begins to fade so long before its door, or later when the next one lets it wait. */
const LEAVE_SEC = 2;
const LEAVE_LATE_SEC = 0.8;
/** And is gone so long after the first beat of the next. */
const UNDER_SEC = 1.2;
/** But it goes on past its door no longer than this. */
const PAST_DOOR_SEC = 6;
/** So a next one that comes later than this leaves a hole. */
const HOLE_SEC = PAST_DOOR_SEC - UNDER_SEC;
/** After a last note there is nothing to go on with: a silence longer than this is one. */
const BREATH_SEC = 0.3;
/** After a last note the next song comes on a beat, but no sooner than this: a last note is to be heard as one. */
const RINGS_SEC = 1.6;
const RINGS_LEAST_SEC = 0.4;
/** Where it isn't known when a song's first beat falls, it is heard so soon after it begins. */
const FIRST_BEAT_SEC = 0.3;
/** Nothing of a song comes this much sooner than the beat it is to come on. */
const LEAD_SEC = 2.5;
/** A song that begins with more silence than this comes in where it is first heard. */
const STILL_SEC = 0.6;
/** Once a song is only a trace of itself, the next one may come. */
const THIN_SEC = 0.4;
/** And so long after that it is as good as over. */
const TRACE_SEC = 2;
/** A movie at least this long has room for a change of songs under it: this one goes, and later the next comes. */
const HIDES_SEC = 4;
const GONE_BY_SEC = 2;
const BACK_BY_SEC = 2;
/** Coming in at a door: up before its first note, so that the note is whole. */
const DOOR_SEC = 0.4;
/** Coming in within a tune, when no door fits: so slowly that nobody notices where. */
const SOFT_SEC = 4;
/** Dying away where the file itself ends: enough that it never clicks. */
const CUT_SEC = 0.4;

/** A story up to this long has one song. */
const ONE_SONG_SEC = 150;
/** No song is brought in for less than this. */
const PIECE_SEC = 10;
const SHORT_SEC = 30;
const SHORT_PICKED_SEC = 60;

/** What a listener would mind, in points. Only how they compare matters. */
const COST = {
  /** One song dying away and another coming in, or the same one again. */
  join: 6,
  /** The same under a home movie: nobody hears it, and the next photo comes with another song. */
  hidden: 3,
  /** Each second a change of song is away from a turn of the story, and the most that can cost. */
  offTurn: 0.5,
  againOffTurn: 0.25,
  offTurnMost: 12,
  /** Each second a song goes on past its door beyond a pause, and of a hole. */
  silence: 1,
  hole: 4,
  /** Each second of a song that was chosen for another stretch. */
  wrongSong: 0.4,
  /** Each second a family's own song plays in the light stretch, where ours lead up to it. */
  ownEarly: 0.1,
  /** Not beginning with a song's own beginning: the first one, and any other. */
  firstMidway: 4,
  midway: 1,
  /** Coming in within a tune. */
  soft: 14,
  softOwn: 24,
  /** Going back to a song that was heard before another. */
  back: 3,
  /** Each second a song plays under half a minute. */
  short: 0.2,
  /** Each second a picked song plays under a whole one: twelve songs in a short story are no music. */
  shortPicked: 1,
  /** A song of the family's own, or one somebody picked, that isn't heard. */
  unheard: 40,
} as const;

/** Songs that are heard in their order, and none of them passed over lightly. */
const isAskedFor = (s: SongSheet | undefined) => Boolean(s?.own || s?.picked);

/**
 * The light, full and quiet stretches of a story, from its parts: when the camera arrives at each, and its
 * mood. The first begins with the opening and the last ends with the story. A memorial is quiet at both ends,
 * and never playful (ST1).
 */
export function stretchesOf(
  project: Pick<Project, 'chapters' | 'meta'>,
  { duration, chapterTimes }: { duration: number; chapterTimes: readonly number[] },
): Stretch[] {
  if (!(duration > 0)) return [];
  const memorial = project.meta.occasion === 'memorial';
  const parts = [...project.chapters]
    .sort((a, b) => a.order - b.order)
    .flatMap((c, i) => {
      const at = chapterTimes[i];
      return at !== undefined && at < duration ? [{ at, mood: c.mood }] : [];
    })
    .sort((a, b) => a.at - b.at);
  const out: (Stretch & { turns: number[] })[] = [];
  parts.forEach(({ at, mood }, i) => {
    const outer = i === 0 || i === parts.length - 1;
    let is: StretchMood = 'quiet';
    if (mood === 'building' && !(memorial && outer)) is = 'full';
    if (mood === 'playful' && !memorial) is = 'light';
    const before = out[out.length - 1];
    if (before?.mood === is) {
      before.turns.push(at);
      return;
    }
    if (before) before.end = at;
    out.push({ start: before ? at : 0, end: duration, mood: is, turns: [] });
  });
  if (!out.length) out.push({ start: 0, end: duration, mood: 'quiet', turns: [] });
  return out.map(({ turns, ...s }) => (turns.length ? { ...s, turns } : s));
}

/** One going of a song: from where in it, up to where, and when. */
interface Piece {
  song: number;
  start: number;
  from: number;
  /** A door, or its last note. */
  to: number;
  /** How long it takes to come up. 0 at the song's own beginning. */
  rise: number;
  /** When it is at that door, or has died away after its last note. */
  end: number;
  /** It leaves under this movie. */
  under?: Span & { index: number };
}

/** Something that lasts from here to there. */
export interface Span {
  start: number;
  end: number;
}

/** Songs up to a moment, and what they cost so far. */
interface Way {
  cost: number;
  piece?: Piece;
  before?: Way;
}

/**
 * Songs for a story, each fading into the next. The last of `sheets` ends it: its last note falls exactly at
 * `ending`, and then rings out. Every other song leaves at a door, with its own last note, or under one of the
 * `movies`, those that are heard. The same stretches, sheets and movies always give the same songs.
 */
export function fitSongs(
  stretches: readonly Stretch[],
  sheets: readonly SongSheet[],
  ending: number,
  movies: readonly Span[] = [],
): PlacedSong[] {
  const songs = sheets.filter((s) => s.lastNote > 0);
  if (!(ending > 0) || !songs.length || !stretches.length) return [];
  const asked = songs.filter(isAskedFor).at(-1);
  // One song alone: the last that was asked for if there is one, else whichever goes best.
  const alone = (asked ? [asked] : songs).map((s) => [s]);
  let best: { way: Way; from: readonly SongSheet[] } | undefined;
  for (const from of ending < ONE_SONG_SEC ? alone : [songs]) {
    const way = cheapest(stretches, from, ending, movies);
    if (!best || way.cost < best.way.cost) best = { way, from };
  }
  if (!best) return [];
  const { from } = best;
  const pieces: Piece[] = [];
  for (let w: Way | undefined = best.way; w?.piece; w = w.before) pieces.unshift(w.piece);
  const level = levels(stretches, ending);
  const inStep = onTheBeat(pieces, from);
  return inStep.map((p, i) => placed(p, from, level, inStep[i + 1]));
}

/**
 * The same songs once the story has found its times: a photo is held a little longer to meet a beat, so a movie may
 * play a little sooner or later than when the songs were fitted. Where they change under one, they change under it
 * wherever it is now: the next comes in sooner, further back in its song, and nothing after that is another moment.
 */
export function underMovies(
  placed: readonly PlacedSong[],
  movies: readonly Span[],
): readonly PlacedSong[] {
  const out = [...placed];
  placed.forEach((p, i) => {
    const film = p.under === undefined ? undefined : movies[p.under];
    const next = out[i + 1];
    const own = out[i] as PlacedSong;
    if (!film || !next) return;
    const sooner = clamp(next.start - (film.end - BACK_BY_SEC), 0, next.from);
    const start = next.start - sooner;
    if (sooner > 0) {
      const up = next.loud.findIndex(([, loud]) => loud > 0);
      const full = next.loud[up] ?? ([next.start, 1] as const);
      out[i + 1] = {
        ...next,
        start,
        from: next.from - sooner,
        loud: [[start, 0], [start + DOOR_SEC, full[1]], ...next.loud.slice(up)],
      };
    }
    // This one goes on until the other is there: whatever the movie does, there is never nothing.
    const end = Math.min(own.end, goneUnder(film, start));
    const falls = Math.max(own.start, Math.min(start, end - CUT_SEC));
    const before = own.loud.filter(([at]) => at < falls);
    const last = lineAt(own.loud, falls);
    out[i] = {
      ...own,
      end,
      loud: [...before, ...fading(falls, end).map(([at, x]): LoudPoint => [at, x * last])],
    };
  });
  return out;
}

/** When a song is gone that leaves under this movie, where the next one begins at `next`: before the movie is over. */
const goneUnder = (film: Span, next: number) =>
  Math.max(Math.min(next + GONE_BY_SEC, film.end), next + CUT_SEC);

/** Which of these is the first that isn't before `at`. In order. */
function placeOf(all: readonly number[], at: number): number {
  let [low, high] = [0, all.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((all[middle] as number) < at) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The first of these that isn't before `at`. In order. */
const firstAt = (all: readonly number[], at: number): number | undefined => all[placeOf(all, at)];

/** How long after it begins at `from` a song is really there: its first beat, where that is soon. */
function leadOf({ beats, begins = 0 }: SongSheet, from: number, rise: number): number {
  if (rise === SOFT_SEC) return SOFT_SEC / 2;
  const beat = firstAt(beats, from + rise - 0.05);
  if (beat !== undefined && beat - from <= LEAD_SEC) return beat - from;
  return rise || Math.max(begins, FIRST_BEAT_SEC);
}

/** When a song that comes in is really there. */
const comesAt = ({ song, start, from, rise }: Piece, songs: readonly SongSheet[]): number =>
  start + leadOf(songs[song] as SongSheet, from, rise);

/** When a song that has left is over to the ear. */
function overAt({ song, start, from, to, end }: Piece, songs: readonly SongSheet[]): number {
  const { thins, lastNote } = songs[song] as SongSheet;
  if (thins === undefined || to < lastNote) return end;
  return Math.min(end, start + thins - from + TRACE_SEC);
}

/** How long a beat of this song lasts, around `at`. */
function beatAround({ beats }: SongSheet, at: number): number | undefined {
  const near = beats
    .slice(placeOf(beats, at - 9), placeOf(beats, at + 9))
    .filter((b) => Math.abs(b - at) < 8);
  const steps = near.slice(1).map((b, i) => b - (near[i] as number));
  return steps.sort((a, b) => a - b)[steps.length >> 1];
}

/** How long after `end` the first beat of the next song may fall, at the soonest: where this one's next would. */
function nextBeat(sheet: SongSheet, to: number): number {
  if (to < sheet.lastNote) return 0;
  // Where it stops with its last note there is nothing to wait for, nor where nearly nothing is left of it before.
  const rings = Math.min(
    clamp(ringOf(sheet), RINGS_LEAST_SEC, RINGS_SEC),
    (sheet.thins ?? to + RINGS_SEC) + THIN_SEC - to,
  );
  const beat = beatAround(sheet, to) ?? RINGS_LEAST_SEC;
  return Math.ceil(rings / beat - 1e-6) * beat - ringOf(sheet);
}

/**
 * The last song lies where its last note falls, so its first beat may come between two of the one before. Then all
 * those before it wait for less than a beat, and it comes on one.
 */
function onTheBeat(pieces: readonly Piece[], songs: readonly SongSheet[]): Piece[] {
  const last = pieces.at(-1);
  const before = pieces.at(-2);
  const sheet = before && (songs[before.song] as SongSheet);
  if (!last || !before || !sheet || before.under || before.to >= sheet.lastNote) return [...pieces];
  const at = comesAt(last, songs);
  const within = at - before.start + before.from;
  const beat = sheet.beats.findLast((b) => b <= within + 1e-6);
  if (beat === undefined || beat < before.to - 0.05 || within - beat > 1) return [...pieces];
  const next = firstAt(sheet.beats, beat + 0.01) ?? beat + 1;
  // Halfway between two is in time as well, where they are far apart.
  const half = (beat + next) / 2;
  const wait = Math.max(0, within - (next - beat > 0.7 && half <= within ? half : beat));
  // What leaves under a movie does so wherever the movie is.
  return pieces.map((p) => {
    if (p === last) return p;
    return {
      ...p,
      start: p.start + wait,
      end: p.end + (p.under ? 0 : wait),
      to: p.to - (p.under ? wait : 0),
    };
  });
}

/** After its last note a song rings on, until its file ends or the light has gone down. */
const ringOf = (s: SongSheet) => clamp(s.length - s.lastNote, 0, RING_SEC);

/**
 * So finely are moments told apart: of the ways to about the same one, only the cheapest is gone on with. With
 * many songs or in a long story there are many more ways, and nobody would hear the difference.
 */
const stepOf = (songs: number, ending: number) => (songs > 8 || ending > 20 * 60 ? 3 : 1);
/** A song that comes later may leave out a tune or two. */
const DOORS_IN = 4;

/** Coming in at a door: from a little before it, and how long the song takes to come up. */
function inAt(at: number, begins = 0): [from: number, rise: number] {
  const door = at === 0 && begins > STILL_SEC ? begins : at;
  const rise = Math.min(door, DOOR_SEC);
  return [door - rise, rise];
}

function cheapest(
  stretches: readonly Stretch[],
  songs: readonly SongSheet[],
  ending: number,
  movies: readonly Span[],
): Way {
  const hides = movies
    .map((m, index) => ({ ...m, index }))
    .filter((m) => m.end - m.start >= HIDES_SEC && m.end < ending)
    .sort((a, b) => a.start - b.start);
  const hiding = hides.map((m) => m.start);
  /** How long after each song that ends with its last note the next beat would be. */
  const rests = songs.map((s) => nextBeat(s, s.lastNote));
  /** The least that going on to another song costs. */
  const join = hides.length ? COST.hidden : COST.join;
  const last = songs[songs.length - 1] as SongSheet;
  const changes = stretches.slice(1).map((s) => s.start);
  const turns = [...changes, ...stretches.flatMap((s) => s.turns ?? [])].sort((a, b) => a - b);
  /** How far the time between two songs is from the nearest of these moments. */
  const away = (from: number, to: number, moments: readonly number[]) =>
    moments.reduce((least, at) => Math.min(least, Math.max(at - to, from - at, 0)), ending);

  /** What a second of each song costs in each stretch. */
  const rates = songs.map((s) =>
    stretches.map(({ mood }) => {
      if (s.picked) return 0;
      if (s.own) return mood === 'light' ? COST.ownEarly : 0;
      return s.suits && !s.suits.includes(mood) ? COST.wrongSong : 0;
    }),
  );
  const suitsAll = rates.map((rate) => rate.every((r) => r === 0));
  const wrong = (song: number, start: number, end: number) => {
    if (suitsAll[song]) return 0;
    const rate = rates[song] as number[];
    let cost = 0;
    stretches.forEach((s, i) => {
      const both = Math.min(s.end, end) - Math.max(s.start, start);
      if (both > 0) cost += both * (rate[i] as number);
    });
    return cost;
  };

  let best: Way | null = null;
  /** Nothing gets cheaper by going on: a way that can't beat one found already is left. */
  const worth = (cost: number) => !best || cost < best.cost;
  /** What the songs after this one cost at the very least, in the time that is left. */
  const ahead = (song: number, end: number): number => {
    const more = songs.length - 1 - song;
    if (!more || !songs[song]?.picked) return join;
    const each = (heard: number) =>
      heard * join +
      (more - heard) * COST.unheard +
      Math.max(0, heard * SHORT_PICKED_SEC - (ending - end)) * COST.shortPicked;
    const fit = clamp(Math.floor((ending - end) / SHORT_PICKED_SEC), 1, more);
    return Math.min(each(fit), each(Math.min(fit + 1, more)));
  };

  /**
   * What a way costs once this song comes in after it here, wherever it leaves again. Endless where it may not
   * follow.
   */
  const comesIn = (w: Way, song: number, start: number, from: number, rise: number): number => {
    const s = songs[song] as SongSheet;
    const before = w.piece;
    // The family's own come in their order, after ours, and none is passed over lightly. So do picked ones.
    if (before && isAskedFor(songs[before.song]) && song < before.song) return Infinity;
    let cost = w.cost;
    if (isAskedFor(s)) {
      for (let i = before ? before.song + 1 : 0; i < song; i++) {
        if (isAskedFor(songs[i])) cost += COST.unheard;
      }
    }
    // Before the first song every moment of silence counts: somebody has just pressed Watch.
    const under = before?.under;
    const rang = before && before.to >= (songs[before.song] as SongSheet).lastNote;
    const [pause, hole] = rang ? [BREATH_SEC, BREATH_SEC] : [PAUSE_SEC, HOLE_SEC];
    const quiet = under ? 0 : before ? start - overAt(before, songs) : start + PAUSE_SEC;
    cost += Math.max(0, quiet - pause) * COST.silence;
    cost += Math.max(0, quiet - hole) * (COST.hole - COST.silence);
    if (rise === SOFT_SEC && !under) cost += s.own ? COST.softOwn : COST.soft;
    if (from > (s.begins ?? 0) && !under) cost += before ? COST.midway : COST.firstMidway;
    if (before) {
      const again = before.song === song;
      const off = away(under?.start ?? before.end, under?.end ?? start, again ? turns : changes);
      cost += under ? COST.hidden : COST.join;
      cost += Math.min(off * (again ? COST.againOffTurn : COST.offTurn), COST.offTurnMost);
      if (song < before.song) cost += COST.back;
    }
    return cost;
  };
  /** What being heard from here to there costs a song. */
  const isHeard = (song: number, start: number, end: number): number => {
    const heard = Math.min(end, ending) - start;
    const short = songs[song]?.picked
      ? Math.max(0, SHORT_PICKED_SEC - heard) * COST.shortPicked
      : Math.max(0, SHORT_SEC - heard) * COST.short;
    return short + wrong(song, start, end);
  };

  /** The soonest a song may begin after these: its first beat falls on the beat after them, or it hides. */
  const freeAfter = ({ piece }: Way, song: number, from: number, rise: number): number => {
    if (!piece) return 0;
    if (piece.under) return piece.under.end - BACK_BY_SEC;
    const next = piece.to < (songs[piece.song] as SongSheet).lastNote ? 0 : rests[piece.song];
    return piece.end + (next as number) - leadOf(songs[song] as SongSheet, from, rise);
  };
  /** The last song, coming in after these at every place where it could. */
  const close = (w: Way) => {
    const song = songs.length - 1;
    const under = w.piece?.under;
    const comeIn = (start: number, from: number, rise: number) => {
      if (start < freeAfter(w, song, from, rise) - 1e-6) return;
      if (w.piece && ending - start < PIECE_SEC) return;
      if (under && start > under.end) return;
      const end = ending + ringOf(last);
      const cost = comesIn(w, song, start, from, rise) + isHeard(song, start, end);
      if (!worth(cost)) return;
      best = { cost, piece: { song, start, from, to: last.lastNote, rise, end }, before: w };
    };
    for (const door of last.doors) {
      const [from, rise] = inAt(door, last.begins);
      if (door < last.lastNote) comeIn(ending - (last.lastNote - from), from, rise);
    }
    // Within a tune, softly, where that fills the time better than any door does. Under a movie nobody hears where.
    const free = Math.max(0, freeAfter(w, song, 0, SOFT_SEC));
    const near = turns.slice(placeOf(turns, free), placeOf(turns, free + PAUSE_SEC));
    const softly = under ? [] : near.filter((x) => x > free);
    for (const start of [free, ...softly]) {
      const from = last.lastNote - (ending - start);
      if (from > 0) comeIn(start, from, under ? DOOR_SEC : SOFT_SEC);
    }
  };

  /** Where each song may come in, and where it may leave again: at a door, or with its last note. */
  const comings = songs.map((s) => s.doors.slice(0, DOORS_IN).map((door) => inAt(door, s.begins)));
  const leavings = songs.map((s) => [
    ...s.doors.filter((to) => to < s.lastNote).map((to) => [to, 0] as const),
    [s.lastNote, ringOf(s)] as const,
  ]);
  const step = stepOf(songs.length, ending);
  /** The cheapest way to each moment, by when its last song has died away, and which song that is. */
  const ways: (Way | undefined)[] = [];
  /** A way that goes on with this song, from one of its doors to each where it may leave. */
  const playOn = (w: Way, song: number, start: number, [from, rise]: [number, number]) => {
    const base = comesIn(w, song, start, from, rise);
    // At least one more song has to come after it.
    if (!worth(base + join)) return;
    const leave = (to: number, end: number, under?: Piece['under']) => {
      const cost = base + isHeard(song, start, end);
      const at = (Math.floor(end / step) * songs.length + song) * 2 + (under ? 1 : 0);
      const was = ways[at];
      if ((was && cost >= was.cost) || !worth(cost + ahead(song, end))) return;
      const piece = { song, start, from, to, rise, end, ...(under ? { under } : {}) };
      ways[at] = { cost, piece, before: w };
    };
    // With hundreds of movies only those this song can get to.
    for (let i = placeOf(hiding, start + PIECE_SEC - GONE_BY_SEC - 1); i < hides.length; i++) {
      const under = hides[i] as (typeof hides)[number];
      const end = under.start + GONE_BY_SEC;
      const to = from + end - start;
      if (to >= (songs[song] as SongSheet).lastNote) break;
      if (to - from >= PIECE_SEC) leave(to, end, under);
    }
    for (const [to, rings] of leavings[song] as [number, number][]) {
      const end = start + to - from + rings;
      if (to - from < PIECE_SEC) continue;
      if (end + 1 >= ending) return;
      leave(to, end);
    }
  };
  const goOn = (w: Way) => {
    if (w.piece && !worth(w.cost + ahead(w.piece.song, w.piece.end))) return;
    close(w);
    const leaves = w.piece && !w.piece.under ? songs[w.piece.song] : undefined;
    // Nothing goes back from a song that was asked for.
    const first = w.piece && isAskedFor(songs[w.piece.song]) ? w.piece.song : 0;
    for (let song = first; song < songs.length; song++) {
      // The first one begins at its beginning.
      const doors = comings[song] as [number, number][];
      for (const door of w.piece ? doors : doors.slice(0, 1)) {
        const free = freeAfter(w, song, ...door);
        playOn(w, song, free, door);
        if (!w.piece || !leaves) continue;
        // Or it waits for a turn of the story, and comes on the beat nearest to it that this one still has.
        const lead = leadOf(songs[song] as SongSheet, ...door);
        const since = w.piece.start - w.piece.from;
        for (let i = placeOf(turns, free); i < turns.length; i++) {
          const turn = turns[i] as number;
          if (turn >= free + HOLE_SEC) break;
          if (turn <= free) continue;
          const beat = firstAt(leaves.beats, Math.max(w.piece.to, turn + lead - since - 0.25));
          const start = beat === undefined ? turn : beat + since - lead;
          if (start > free) playOn(w, song, start, door);
        }
      }
    }
  };
  goOn({ cost: 0 });
  // A song ends later than it begins, so whatever follows from a way lies further on in the list.
  for (let at = 0; at < ways.length; at++) {
    const way = ways[at];
    if (way) goOn(way);
  }
  return best ?? { cost: 0 };
}

/** How loud the music is all through the story, whichever song plays. */
function levels(stretches: readonly Stretch[], ending: number): LoudPoint[] {
  const ends = Math.max(ending - ENDING_SEC, ending / 2);
  const parts = stretches
    .filter((s) => s.start < ends)
    .map((s) => ({ start: s.start, end: Math.min(s.end, ends), loud: LEVEL[s.mood] as number }));
  parts.push({ start: ends, end: ending, loud: LEVEL.ending });
  const out: LoudPoint[] = [[0, parts[0]?.loud ?? 1]];
  parts.forEach((p, i) => {
    const before = parts[i - 1];
    if (!before || before.loud === p.loud) return;
    const half = Math.min(TURN_SEC, before.end - before.start, p.end - p.start) / 2;
    out.push([p.start - half, before.loud], [p.start + half, p.loud]);
  });
  return out;
}

/** From whole to nothing, gently at both ends. */
const fading = (from: number, to: number): LoudPoint[] =>
  Array.from({ length: 13 }, (_, i): LoudPoint => {
    const x = i / 12;
    return [lerp(from, to, x), i === 12 ? 0 : (1 + Math.cos(Math.PI * x)) / 2];
  });

function lineAt(points: readonly LoudPoint[], at: number): number {
  const next = points.findIndex(([when]) => when > at);
  const [a, from] = points[(next < 0 ? points.length : next) - 1] ?? (points[0] as LoudPoint);
  if (next <= 0) return from;
  const [b, to] = points[next] as LoudPoint;
  return lerp(from, to, (at - a) / (b - a));
}

/** A piece as it is heard: coming up, as loud as its stretch, dying away under the one after it. */
function placed(
  { song: own, start, end: at, from, to, rise, under }: Piece,
  songs: readonly SongSheet[],
  level: readonly LoudPoint[],
  after: Piece | undefined,
): PlacedSong {
  const song = songs[own] as SongSheet;
  let falls: number;
  let end = at;
  if (under) {
    // The movie's own sound covers it, and it goes on there until the next is in (`underMovies`).
    const next = after?.start ?? at;
    end = Math.min(goneUnder(under, next), start + song.length - from);
    falls = Math.min(next, end - CUT_SEC);
  } else if (to === song.lastNote) {
    const note = start + to - from;
    if (after) end = Math.min(end, comesAt(after, songs) + UNDER_SEC);
    falls = Math.min(note + (end - note) * 0.4, end - CUT_SEC);
  } else {
    // Under the first beat of the next it is far down already, and soon after it is gone.
    const gap = clamp((after ? comesAt(after, songs) : at) - at, 0, PAST_DOOR_SEC - UNDER_SEC);
    end = Math.min(at + gap + UNDER_SEC, start + song.length - from);
    falls = at - Math.max(LEAVE_LATE_SEC, LEAVE_SEC - gap / 3);
  }
  const comesAndGoes: LoudPoint[] = [
    ...(rise > 0 ? [[start, 0] as const] : []),
    [start + rise, 1],
    ...fading(Math.max(falls, start + rise + 0.01), end),
  ];
  // Both are straight lines from corner to corner, so theirs together go through the corners of either.
  const corners = [...comesAndGoes, ...level]
    .map(([at]) => at)
    .filter((t) => t >= start && t <= end);
  const { page } = gainOf(song.lufs === undefined ? undefined : { lufs: song.lufs });
  return {
    song: song.id,
    start,
    end,
    from,
    ...(under ? { under: under.index } : {}),
    loud: [...new Set(corners)]
      .sort((a, b) => a - b)
      .map((at) => [at, lineAt(comesAndGoes, at) * lineAt(level, at) * page]),
  };
}
