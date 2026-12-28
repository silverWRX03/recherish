/**
 * A voice over the show (Phase 3g): somebody talks while the story goes on. It begins at a print, so many seconds
 * after the camera has come there, and wherever that print is told the voice goes along. The story keeps its pace
 * under it. It waits in two places only: a message on a back never speaks at the same time, and nobody is cut off at
 * the end. Pure, like all that is on the clock (invariant 1).
 */
import type { Clock } from './beat.ts';
import { type Dip, dipped, type Heard, ROOM, voiceLevel } from './sound.ts';

/** The quiet between two voices, in seconds. */
const BREATH_SEC = 0.9;

/** A voice somebody left over the show. */
export interface Spoken {
  id: string;
  assetId: string;
  /** How long it is, in seconds. */
  lasts: number;
  /** The view it begins at, by its number. */
  stop: number;
  /** So many seconds after the camera came there. */
  after: number;
}

/** When a voice over the show is heard. All of it, always. */
export interface VoiceWindow {
  id: string;
  assetId: string;
  /** On the story's clock, in seconds. */
  start: number;
  end: number;
}

/** One view of the story, as far as voices go. */
export interface Visit {
  /** How long the way there takes, in seconds. */
  way: number;
  hold: number;
  /** It is on a print: a voice that belongs before it has begun when the camera comes here. */
  print: boolean;
  /** When the message on its back begins, from when the camera comes there, and how long that is. */
  message?: { at: number; lasts: number };
}

export interface Seated {
  windows: VoiceWindow[];
  /** By view: how much later what is on its back is told. */
  later: number[];
  /** By view: how long the way there takes, and how long it is held. */
  ways: number[];
  holds: number[];
  /** When the last view is over, and the ending begins. */
  ends: number;
}

/** Everything takes just as long as it asks for. */
const AS_ASKED: Clock = {
  hold: (_, __, least) => least,
  way: (_, __, least) => least,
};

/**
 * Goes through the story view by view, and gives every way, every hold and every voice its time. `ending` is how long
 * the story goes on after its last view. `clock` makes ways and holds longer where the music or the look wants it.
 */
export function seat(
  visits: readonly Visit[],
  spoken: readonly Spoken[],
  ending: number,
  clock: Clock = AS_ASKED,
): Seated {
  const later = visits.map(() => 0);
  const ways: number[] = [];
  const holds: number[] = [];
  const windows: VoiceWindow[] = [];
  const inOrder = [...spoken].sort((a, b) => a.stop - b.stop || a.after - b.after);
  let waiting: (Spoken & { start: number })[] = [];
  /** Until then somebody talks. */
  let busy = Number.NEGATIVE_INFINITY;
  const free = (at: number) => (at < busy + BREATH_SEC ? Math.max(at, busy + BREATH_SEC) : at);
  /** All that begin before `until` have their time. */
  const begin = (until: number) => {
    waiting.sort((a, b) => a.start - b.start);
    while (waiting[0] && free(waiting[0].start) < until) {
      const { id, assetId, lasts, start: from } = waiting.shift() as (typeof waiting)[number];
      const start = free(from);
      busy = start + lasts;
      windows.push({ id, assetId, start, end: busy });
    }
  };

  let t = 0;
  visits.forEach((v, i) => {
    const way = clock.way(i, t, v.way);
    ways.push(way);
    t += way;
    // What was said on the way here isn't said over the next photo, however short the way has become.
    if (v.print) waiting = waiting.map((s) => ({ ...s, start: Math.min(s.start, t) }));
    for (const s of inOrder) if (s.stop === i) waiting.push({ ...s, start: t + s.after });
    let least = v.hold;
    if (v.message) {
      const at = t + v.message.at;
      begin(at);
      const from = free(at);
      later[i] = from - at;
      least += from - at;
      busy = from + v.message.lasts;
    }
    const hold = clock.hold(i, t, least);
    holds.push(hold);
    t += hold;
  });
  const last = visits.length - 1;
  waiting = waiting.map((s) => ({ ...s, start: Math.min(s.start, t + ending) }));
  begin(Number.POSITIVE_INFINITY);
  // The last word is heard before the story is over: the last view waits for it.
  const over = busy + BREATH_SEC - t - ending;
  if (windows.length && over > 0) {
    const held = holds[last] as number;
    const hold = clock.hold(last, t - held, held + over);
    holds[last] = hold;
    t += hold - held;
  }
  return { windows, later, ways, holds, ends: t };
}

/** The voices over the show, as sounds. */
export function voiceSounds(
  windows: readonly VoiceWindow[],
  assets: Parameters<typeof voiceLevel>[1],
): Heard[] {
  return windows.map(({ id, assetId, start, end }) => ({
    id: `voice-${id}`,
    kind: 'voice',
    source: assetId,
    start,
    end,
    from: 0,
    loud: [[start, voiceLevel(assetId, assets)]],
  }));
}

/** Home movies with room made in them for whoever talks over them. */
export function underVoices(movies: readonly Heard[], voices: readonly Heard[]): Heard[] {
  const dips = voices.map((v): Dip => ({ from: v.start, to: v.end, level: ROOM.message }));
  return movies.map((m) => dipped(m, dips));
}
