/** Made-up songs' sheets, as different from each other as real ones: long and short, many doors and none. */
import {
  type PlacedSong,
  RING_SEC,
  type Rng,
  rng,
  type SongSheet,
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
    if (before && p.start - before.end < 1 - 1e-6) out.push(`${name} comes on top of another`);

    const leaves = p.from + (p.end - p.start);
    const rings = Math.min(s.length - s.lastNote, RING_SEC);
    const note = p.start + s.lastNote - p.from;
    if (last) {
      if (!near(note, ending)) out.push(`the last note falls at ${note}, not ${ending}`);
      if (!near(leaves, s.lastNote + rings)) out.push('the last note is cut off');
      if (picked.length ? p.song !== picked.at(-1) : own.length && !s.own) {
        out.push('the story ends without their own song');
      }
    } else if (![...s.doors, s.lastNote + rings].some((d) => near(d, leaves))) {
      out.push(`${name} stops within a tune, at ${leaves}`);
    }

    const [first] = p.loud;
    const atDoor = p.from === 0 || s.doors.some((d) => near(d, p.from + 0.4));
    if (!atDoor && !(last && p.loud.some(([at, l]) => near(at, p.start + 4) && l > 0))) {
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

/** The longest time without music, the ending left out. */
export const longestSilence = (placed: readonly PlacedSong[]) =>
  Math.max(...placed.map((p, i) => p.start - (placed[i - 1]?.end ?? 0)));
