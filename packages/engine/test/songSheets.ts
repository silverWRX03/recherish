/** Made-up songs' sheets, as different from each other as real ones: long and short, many doors and none. */
import {
  type PlacedSong,
  RING_SEC,
  type Rng,
  rng,
  type SongSheet,
  type Span,
  type StretchMood,
} from '../src/index.ts';

const pick = <T>(r: Rng, all: readonly T[]): T => all[r.int(0, all.length - 1)] as T;

export interface Kind {
  length?: readonly [number, number];
  /** Bars from one place where a tune may end to the next, and how often one is a door. */
  bars?: readonly number[];
  open?: readonly number[];
  suits?: SongSheet['suits'];
  own?: boolean;
  picked?: boolean;
}

export function madeUpSheet(seed: number, kind: Kind = {}): SongSheet {
  const r = rng(seed, 'song');
  const length = r.range(...(kind.length ?? ([60, 360] as const)));
  const lastNote = length - pick(r, [0, 0.6, 2, 4, 7, 11]);
  const beat = 60 / r.range(58, 168);
  const inBar = pick(r, [3, 4, 4, 4, 6]);
  const first = r.range(0, 1.5);
  const beats: number[] = [];
  for (let at = first; at <= lastNote; at += beat) beats.push(at);
  const tune = pick(r, kind.bars ?? [4, 8, 8, 16]) * inBar * beat;
  const open = pick(r, kind.open ?? [0, 0.1, 0.4, 0.8, 1]);
  const doors = [0];
  for (let at = first + tune; at < lastNote - 4; at += tune) if (r.next() < open) doors.push(at);
  return {
    id: `made-up/song-${seed}`,
    length,
    lastNote,
    doors,
    beats,
    bars: beats.filter((_, i) => i % inBar === 0),
    lufs: r.range(-24, -8),
    ...(kind.suits ? { suits: kind.suits } : {}),
    ...(kind.own ? { own: true } : {}),
    ...(kind.picked ? { picked: true } : {}),
  };
}

/** Songs as somebody would choose them: 2 to 4 minutes, and a door every 8 or 16 bars or so. */
export const CHOSEN: Kind = { length: [120, 260], bars: [8, 16], open: [0.6, 0.9] };

/** One song for each kind of stretch. */
export function madeUpSet(seed: number, kind: Kind = CHOSEN): SongSheet[] {
  const moods: StretchMood[] = ['light', 'full', 'quiet'];
  return moods.map((mood, i) => madeUpSheet(seed * 3 + i, { ...kind, suits: [mood] }));
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

/** What is wrong with songs as they were fitted to a story of `ending` seconds, in words. */
export function faultsInMusic(
  placed: readonly PlacedSong[],
  sheets: readonly SongSheet[],
  ending: number,
  movies: readonly Span[] = [],
): string[] {
  const out: string[] = [];
  if (!placed.length) return ['no music'];
  const own = sheets.filter((s) => s.own);
  const picked = sheets.filter((s) => s.picked).map((s) => s.id);
  const order = placed.map((p) => picked.indexOf(p.song));
  if (picked.length && order.some((at, i) => at < (order[i - 1] ?? 0))) {
    out.push('what was picked is out of order');
  }
  placed.forEach((p, i) => {
    const s = sheets.find((x) => x.id === p.song) as SongSheet;
    const name = `${i + 1}. ${p.song}`;
    const last = i === placed.length - 1;
    const before = placed[i - 1];
    if (p.start < 0 || p.from < 0) out.push(`${name} begins before the beginning`);
    if (before && p.start < before.start + 5) out.push(`${name} comes on top of another`);

    const leaves = p.from + (p.end - p.start);
    const rings = Math.min(s.length - s.lastNote, RING_SEC);
    const note = p.start + s.lastNote - p.from;
    if (last) {
      if (!near(note, ending)) out.push(`the last note falls at ${note}, not ${ending}`);
      if (!near(leaves, s.lastNote + rings)) out.push('the last note is cut off');
      if (picked.length ? p.song !== picked.at(-1) : own.length && !s.own) {
        out.push('the story ends without their own song');
      }
    } else {
      const next = placed[i + 1] as PlacedSong;
      const after = sheets.find((x) => x.id === next.song) as SongSheet;
      out.push(...faultsInJoin([p, s], [next, after], movies).map((x) => `${name} ${x}`));
    }

    const [first] = p.loud;
    const atDoor = p.from === 0 || s.doors.some((d) => near(d, p.from + 0.4));
    const hidden = movies.some((m) => p.start > m.start && p.start <= m.end);
    if (!atDoor && !hidden && !(last && p.loud.some(([at, l]) => near(at, p.start + 4) && l > 0))) {
      out.push(`${name} comes in within a tune, and not softly`);
    }
    if (p.from > 0 && first?.[1] !== 0) out.push(`${name} clicks as it comes in`);

    if (first?.[0] !== p.start || p.loud.at(-1)?.[0] !== p.end || p.loud.at(-1)?.[1] !== 0) {
      out.push(`${name} isn't quiet when it ends`);
    }
    p.loud.forEach(([at, loud], k) => {
      if (!(loud >= 0 && loud <= 1)) out.push(`${name} is ${loud} loud at ${at}`);
      const next = p.loud[k + 1];
      if (!next) return;
      if (!(next[0] > at)) out.push(`${name} goes back in time at ${at}`);
      else if (Math.abs(next[1] - loud) / (next[0] - at) > 4.001)
        out.push(`${name} jumps at ${at}`);
    });
  });
  return out;
}

/** How far the first beat of a song that comes in may be from its beginning, to be the one it comes on. */
const firstBeat = (p: PlacedSong, s: SongSheet): number => {
  const beat = s.beats.find((b) => b > p.from + (p.from ? 0.3 : 0) && b < p.from + 1.5);
  if (beat !== undefined) return p.start + beat - p.from;
  return p.start + (p.from ? 0.4 : 0.3);
};

/** What is wrong where one song fades into the next. */
function faultsInJoin(
  [p, s]: [PlacedSong, SongSheet],
  [next, after]: [PlacedSong, SongSheet],
  movies: readonly Span[],
): string[] {
  const out: string[] = [];
  const loud = (at: number) => {
    const k = p.loud.findIndex(([when]) => when > at);
    const [a, b] = [p.loud[k - 1], p.loud[k]];
    return a && b ? a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0]) : 0;
  };
  // Under a movie nobody hears where one goes and the other comes.
  const under = p.under === undefined ? undefined : movies[p.under];
  if (under) {
    if (next.start < under.end - 2.01 || next.start > under.end)
      out.push('changes beside its movie');
    // Unless all of it was heard: then the movie is all there is until the next one.
    const whole = p.from + p.end - p.start > s.length - 0.01;
    if (p.end <= next.start && !whole) out.push('is gone before the next one comes');
    const gone = Math.max(under.end, next.start + 0.4);
    if (p.end > gone + 0.01) out.push('is still there after its movie');
    return out;
  }

  const inside = (at: number) => p.start + at - p.from;
  const soft = next.from > 0 && next.loud.some(([at, l]) => near(at, next.start + 4) && l > 0.1);
  const comes =
    soft && !after.doors.some((d) => near(d, next.from + 0.4))
      ? next.start + 2
      : firstBeat(next, after);
  const goes = [...s.doors, s.lastNote]
    .map(inside)
    .filter((at) => at <= comes + 0.02 && p.end <= at + 6.01);
  if (!goes.length) out.push(`stops within a tune, at ${p.end}`);
  if (p.end > comes + 1.21) out.push('is still there when the next has long begun');
  const full = Math.max(...p.loud.filter(([at]) => at > p.end - 12).map(([, l]) => l));
  const toNote = goes.length > 0 && near(goes.at(-1) as number, inside(s.lastNote));
  if (!toNote && loud(comes) > 0.4 * full) out.push('is as loud as the one that comes');
  // The next comes on a beat of this one, or halfway between two of a slow one.
  const beats = s.beats.map(inside);
  const k = beats.findIndex((b) => b > comes + 0.02);
  const [a, b] = [beats[k - 1], beats[k]];
  if (!toNote && a !== undefined && b !== undefined && !soft) {
    const off = Math.min(Math.abs(comes - a), b - a > 0.7 ? Math.abs(comes - (a + b) / 2) : 9);
    if (off > 0.02) out.push(`is ${off.toFixed(3)} s out of step with the next`);
  }
  return out;
}

/** The longest time without music, the ending left out. */
export const longestSilence = (placed: readonly PlacedSong[]) =>
  Math.max(...placed.map((p, i) => p.start - (placed[i - 1]?.end ?? 0)));
