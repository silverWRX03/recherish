/**
 * The messages and the songs of a story, played as its list says (`packages/engine/src/sound.ts`). Each is
 * a plain `<audio>` element with a volume of its own, because that is all a page opened from the disk can
 * have (`docs/measurements/keepsake-sound.md`). The movies' own sound stays with their pictures.
 *
 * The story's clock leads and sound follows. A song is never hurried: if it has drifted, it is put right
 * where it is quiet anyway. A message is never cut short: the story waits for its last word.
 */
import { type Heard, loudnessOf } from '@recherish/engine';
import { goOut, letGo } from './breath.ts';

/** Where a sound's file is: undefined while it is on its way, or null when it can't be had. */
export type SoundFor = (source: string) => string | null | undefined;

/** Where the story is, for whatever is heard in it. */
export interface Moment {
  /** Which time through the story, from 0. */
  round: number;
  /** Seconds into that round. It runs on past the end of the story, where the last note dies away. */
  at: number;
  /** The clock goes, waits for something that isn't ready yet, or stands still. */
  clock: 'goes' | 'waits' | 'stands';
  /** The story was told once and is over. `goes` then lets the last note ring on over its last picture. */
  over?: boolean;
  /**
   * When the story was there, by the clock of `step`; now, if it isn't said. A page tells of each picture only
   * once it is drawn, and if that took long the sound has played on meanwhile.
   */
  asOf?: number;
}

/** A file is fetched this long before it is heard, in seconds. */
const AHEAD_SEC = 10;
/** How long a sound takes to go quiet: when somebody stops it, when the story waits, and for a voice. */
const FADE = { stop: 0.25, wait: 0.4, voice: 0.08 } as const;
/** How long the story waits for one that isn't ready. Music is worth less of a wait than a voice. */
const PATIENCE = { message: 10, song: 1.5 } as const;
/** Less than this out of place, a sound is left alone, in seconds: that can't be heard, and putting it right can. */
const NEAR = 0.1;
/** Where its place is looked for anyway, it is to be as near as this. */
const FOUND = 0.12;
/** So far out of place, a song is put right wherever it is: something has held it up. */
const FAR = 0.5;
/** But not again within this many seconds: on a PC that can't keep up it would come and go all the time. */
const LEFT_ALONE_SEC = 10;
/** Unless that brought it to its place, and it has kept pace for so many seconds since, wherever it is by now. */
const KEPT_PACE_SEC = 2;
/** It keeps pace as long as it gets no further off or nearer than this, in seconds. */
const PACE = 0.2;
/** A song that begins this late is still let be, as its first note matters more. */
const LATE = 0.25;
/** It takes about this long to set off, once it is asked to play. */
const SETS_OFF_SEC = 0.02;
/** It begins no sooner than this before its time. Pictures so far apart that it would are a hitch, and no pace. */
const SOONEST_SEC = 0.12;
/**
 * A song that comes in at a door sets off this much sooner, in seconds, and unheard. In Firefox, and on a full PC, it
 * takes most of one to come and may have to be sent on once more: its first beat would be gone by then.
 */
const SOONER_SEC = 2;
/**
 * After some seconds of silence the PC's own sound has fallen asleep, and what comes next sets off a tenth of a second
 * late and more. So a song that can't set off sooner is played for a moment, unheard, and set back again: not longer
 * before its time than the first of these, in seconds, and no later than the second.
 */
const WAKES_SEC = [3, 1] as const;
/** And this loud: nobody hears it, but at nothing at all Edge and Chrome leave the PC's sound asleep. */
const WAKES_AT = 0.0001;
/** The story never goes on further than this between two pictures (`stepFor`), in seconds. */
const LONGEST_SEC = 1;
/** After a picture later than this, in seconds, a browser may still say where a sound was before it. */
const HELD_UP_SEC = 0.25;
/** But after so many seconds of doubt it is taken at its word: the song may really stand still. */
const DOUBT_SEC = 1;
/** So often its place is looked for before a song is heard. */
const TRIES = 3;
/** As loud as this against its fullest, a song is quiet enough to be put right unheard. */
const QUIET = 0.3;
/** But not when so little of it is left, in seconds: a hole in its last note is heard, and nothing comes after. */
const LAST_NOTE_SEC = 2;

interface Speaker {
  heard: Heard;
  round: number;
  el: HTMLAudioElement;
  src: string;
  /** Its own share of its loudness, 0..1: how it fades in and out when the story is stopped. */
  share: number;
  /** Its turn has come, and it was asked to play. */
  begun: boolean;
  /** It has played to its end. */
  done: boolean;
  /** It is played unheard to wake the PC's sound, or was. */
  wakes: 'not yet' | 'now' | 'done';
  /** Ends that in time, also when no picture comes to do it. */
  sleeps?: ReturnType<typeof setTimeout>;
  /** It is on its way and in its place. Until then a song is silent, and nothing is lost by putting it right. */
  there: boolean;
  /** Where it was last asked to play from, how often since it was silent, and how much later than asked it came. */
  from: number;
  tries: number;
  lag: number;
  /** Where it was when it was put right although it could be heard. */
  righted: number;
  /** That brought it to its place. */
  helped: boolean;
  /** How far out of place it has been lately, and for how long, in seconds. */
  off: number;
  steady: number;
  /** Where it was when it was last looked at, and for how long that has been in doubt, in seconds. */
  place: number;
  doubt: number;
  /** The story has leapt, so this one belongs somewhere else in its file. */
  astray: boolean;
  /** On its way to its place: going quiet first, then finding it. */
  moving: 'no' | 'down' | 'finding';
  /** It was put right in this quiet stretch already. */
  tried: boolean;
  /** The browser lets nothing be heard until somebody presses something. */
  refused: boolean;
  broken: boolean;
}

const isVoice = (h: Heard) => h.kind === 'message' || h.kind === 'voice';
/** A message that was begun and hasn't come to its end, nor been stopped by anything but the story. */
const unfinished = (s: Speaker) =>
  isVoice(s.heard) && s.begun && !s.done && !s.refused && !s.broken;
/**
 * Asked to play, and not on its way yet: that takes a fiftieth of a second in Edge, and at times most of one in
 * Firefox.
 */
const setsOff = (s: Speaker) =>
  s.begun && !s.done && !s.refused && !s.broken && s.el.currentTime <= s.heard.from + 0.01;
/** How much sooner than it is heard it sets off: not before its file begins, nor before the story does. */
const soonerBy = (h: Heard) => (isVoice(h) ? 0 : Math.min(SOONER_SEC, h.from, h.start));
/** Where in its file it is to set off from, if the story is at `at` now. */
const firstPlace = (h: Heard, at: number) =>
  h.from + Math.min(0, Math.max(-soonerBy(h), at - h.start));
const fullest = (h: Heard) => Math.max(...h.loud.map(([, loud]) => loud));
const toward = (from: number, to: number, by: number) =>
  from < to ? Math.min(to, from + by) : Math.max(to, from - by);

export class Sounds {
  /** What is heard. The movies in it are left to their pictures. */
  list: readonly Heard[] = [];
  /** From one opening to the next, in seconds, or Infinity when the story is told once. */
  whole = Number.POSITIVE_INFINITY;
  soundFor: SoundFor = () => null;
  onFail: ((source: string) => void) | undefined;

  private readonly speakers = new Map<string, Speaker>();
  private readonly host: Pick<HTMLElement, 'append'>;
  private readonly make: () => HTMLAudioElement;
  private last: { now: number; asOf: number; place: number; clock: Moment['clock'] } | undefined;
  /** When the clock was last seen not to go. */
  private stood = 0;
  /** How far the story has got since the picture we were told of, in seconds. */
  private since = 0;
  /** How long it was from the picture before to this one, and how much ahead of it a song begins. */
  private gap = 0;
  private ahead = 0;
  /** How long the last note has rung on over the last picture. */
  private rung = -1;
  /** Those the story has waited for long enough. */
  private readonly passed = new Set<string>();

  constructor(host: Pick<HTMLElement, 'append'>, make = () => document.createElement('audio')) {
    this.host = host;
    this.make = make;
  }

  /**
   * Brings every sound to this moment; `now` is a clock that only runs forward, in milliseconds. Says
   * whether anything is still to be done, also if the story stands still.
   */
  step(now: number, moment: Moment): boolean {
    const gap = this.last ? Math.max(0, now - this.last.now) / 1000 : 0;
    const { asOf = now } = moment;
    const place = this.placeOf(moment);
    const went = this.last ? place - this.last.place : 0;
    // Between two pictures it goes on by as much as lies between them, however late we hear of it.
    const between = this.last ? Math.max(0, asOf - this.last.asOf) / 1000 : 0;
    const most = this.last?.clock === 'goes' ? between : Math.min(between, LONGEST_SEC);
    const leapt = went < -0.05 || went > most + 0.5;
    if (moment.clock !== 'goes' || this.last?.clock !== 'goes') this.stood = now;
    this.since = Math.min(Math.max(0, now - Math.max(asOf, this.stood)) / 1000, LONGEST_SEC);
    // It can only begin with a picture. Where these are far apart, as without a graphics card, the first one after
    // its time comes late, and so would every song. So it begins with the one nearest to its first note. But after a
    // hitch nobody knows where the story is before the next one: it may have gone back to that note.
    const near = this.since + Math.min(SOONEST_SEC, SETS_OFF_SEC + Math.min(gap, this.gap) / 2);
    this.ahead = this.since > HELD_UP_SEC ? 0 : near;
    this.gap = gap;
    const m = this.ringing(moment, gap, leapt);
    this.last = { now, asOf, place, clock: m.clock };

    for (const h of this.list) {
      if (h.kind === 'movie') continue;
      this.ready(h, m.round, m);
      if (Number.isFinite(this.whole)) this.ready(h, m.round + 1, m);
    }
    let busy = false;
    for (const [key, s] of this.speakers) {
      this.follow(s, m, gap, leapt);
      const at = this.timeFor(s, m);
      const near =
        at >= s.heard.start - AHEAD_SEC &&
        (at < s.heard.end || (unfinished(s) && at < s.heard.end + PATIENCE.message));
      if (!near && s.el.paused) {
        letGo(s.el);
        this.speakers.delete(key);
      }
      busy ||= !s.el.paused;
    }
    return busy || m.clock !== 'stands';
  }

  /**
   * The first moment from `from` to `to`, in this round, that has to be waited at: a sound is to begin that
   * isn't there yet, or somebody is still speaking. Null when the story can go on.
   */
  holdAt(from: number, to: number, waited: number, round: number): number | null {
    let hold: number | null = null;
    const wait = (at: number, key: string, patience: number) => {
      if (this.passed.has(key)) return;
      if (waited >= patience) this.passed.add(key);
      else if (hold === null || at < hold) hold = at;
    };
    for (const h of this.list) {
      if (h.kind === 'movie') continue;
      const key = keyOf(h, round);
      const s = this.speakers.get(key);
      const begins = Math.max(h.start, from);
      if (!s?.begun && begins <= to && begins < h.end && (isVoice(h) || begins < h.start + 0.3)) {
        if (this.isLate(h, s)) wait(begins, key, PATIENCE[isVoice(h) ? 'message' : 'song']);
      }
      // A picture that comes too late for the first note goes back to it: sent after the story, the song would lose
      // its opening, and in Firefox it may take seconds to get there.
      if (s && !s.begun && !s.broken && !isVoice(h) && from <= h.start && to > h.start + LATE)
        wait(h.start, `${key} begins`, PATIENCE.song);
      // Its first word and the story together, and the first song and the opening. Only there: the picture
      // is as good as still, so nobody sees it wait. Not where somebody jumped to before it had set off.
      const opens = h.start < 0.05 && begins < 0.3;
      if (s && setsOff(s) && begins <= to && begins < h.end && (isVoice(h) || opens))
        wait(begins, `${key} sets off`, PATIENCE.song);
      // The last word: a voice that was held up isn't cut off for it.
      if (s && unfinished(s) && !s.el.paused && h.end <= to && from <= h.end + 0.001) {
        const left = s.el.duration - s.el.currentTime;
        if (left > 0.25) wait(Math.max(h.end, from), `${key} end`, PATIENCE.message);
      }
    }
    return hold;
  }

  /** Nobody sees the page: everything stops at once, as nothing could turn it down any more. */
  hush() {
    for (const s of this.speakers.values()) {
      if (s.wakes === 'now') this.woken(s, false);
      s.el.pause();
      s.share = 0;
      s.moving = 'no';
    }
  }

  /** Somebody pressed something: what the browser held back may be heard now. */
  pressed() {
    for (const s of this.speakers.values()) {
      if (!s.refused) continue;
      s.refused = false;
      if (s.begun && !s.done && this.last?.clock === 'goes') this.play(s);
    }
  }

  /**
   * Somebody leaves the story, or it is stopped and stands on its opening again. What is heard goes out in one
   * breath, by itself, and `movies` with it; `done` is told once nothing of it is left. All else is let go of now,
   * and what comes next begins anew.
   */
  leave(movies: readonly HTMLMediaElement[] = [], done?: () => void) {
    const heard: HTMLMediaElement[] = [...movies];
    for (const s of this.speakers.values()) {
      clearTimeout(s.sleeps);
      if (s.el.paused || s.el.volume <= WAKES_AT || setsOff(s)) letGo(s.el);
      else {
        // It is none of the story's any more, should another be playing already.
        delete s.el.dataset.sound;
        heard.push(s.el);
      }
    }
    goOut(heard, done);
    this.speakers.clear();
    this.passed.clear();
    this.last = undefined;
    this.stood = 0;
    this.since = 0;
    this.gap = 0;
    this.rung = -1;
  }

  private placeOf({ round, at }: Moment): number {
    return round > 0 ? round * this.whole + at : at;
  }

  /** Told once, the story's clock stops with the last picture, and the last note rings on over it. */
  private ringing(m: Moment, gap: number, leapt: boolean): Moment {
    if (!m.over) {
      this.rung = -1;
      return m;
    }
    const { since } = this;
    // How long it has rung on is counted here, and is always up to now.
    this.since = 0;
    if (this.rung < 0) {
      if (!this.last || this.last.clock === 'stands' || leapt) return { ...m, clock: 'stands' };
      this.rung = since;
    } else if (m.clock === 'goes') this.rung += gap;
    const end = Math.max(0, ...this.list.map((h) => h.end));
    const at = m.at + this.rung;
    return { ...m, at, clock: m.clock === 'goes' && at < end ? 'goes' : 'stands' };
  }

  /** The time in the round a sound belongs to. */
  private timeFor(s: { round: number }, m: Moment): number {
    return s.round === m.round ? m.at : m.at - (s.round - m.round) * this.whole;
  }

  private isLate(h: Heard, s: Speaker | undefined): boolean {
    const src = this.soundFor(h.source);
    if (src === null) return false;
    // On its way, or another copy of one that didn't play.
    if (!src || !s || s.src !== src) return true;
    return !s.broken && (s.el.seeking || s.el.readyState < 3);
  }

  /** Fetches a sound that is heard soon. */
  private ready(h: Heard, round: number, m: Moment) {
    const at = this.timeFor({ round }, m);
    if (at < h.start - AHEAD_SEC || at >= h.end) return;
    const src = this.soundFor(h.source);
    if (!src) return;
    const key = keyOf(h, round);
    const was = this.speakers.get(key);
    if (was) {
      was.heard = h;
      if (was.src === src) return;
      // It didn't play, and here is another copy.
      clearTimeout(was.sleeps);
      letGo(was.el);
    }
    const el = this.make();
    const s: Speaker = {
      heard: h,
      round,
      el,
      src,
      share: 0,
      begun: false,
      done: false,
      wakes: 'not yet',
      there: false,
      from: firstPlace(h, at),
      tries: 0,
      lag: 0,
      righted: Number.NEGATIVE_INFINITY,
      helped: true,
      off: 0,
      steady: 0,
      place: Number.NaN,
      doubt: 0,
      astray: at > h.start + 0.3 && !this.passed.has(key),
      moving: 'no',
      tried: false,
      refused: false,
      broken: false,
    };
    el.preload = 'auto';
    el.volume = 0;
    el.dataset.sound = h.id;
    el.dataset.round = String(round);
    el.addEventListener('loadedmetadata', () => {
      if (!s.begun || !s.there) el.currentTime = s.from;
    });
    el.addEventListener('error', () => {
      if (s.broken || this.speakers.get(key) !== s) return;
      s.broken = true;
      this.onFail?.(h.source);
    });
    el.src = src;
    this.host.append(el);
    this.speakers.set(key, s);
  }

  private follow(s: Speaker, m: Moment, gap: number, leapt: boolean) {
    const { el, heard: h } = s;
    const voice = isVoice(h);
    const at = this.timeFor(s, m);
    const sooner = soonerBy(h);
    if (leapt) {
      if (!s.begun && firstPlace(h, at) !== s.from) el.currentTime = s.from = firstPlace(h, at);
      s.done = false;
      s.righted = Number.NEGATIVE_INFINITY;
      s.astray = s.begun || at > h.start + 0.3;
    } else if (s.begun && el.ended) s.done = true;
    const begins = h.start - sooner;
    const soon =
      !voice &&
      at < begins &&
      (at + this.ahead >= begins ||
        (!leapt && !el.paused && at > begins - HELD_UP_SEC - SOONEST_SEC));
    const due = soon || (at >= begins && (at < h.end || unfinished(s)));
    // While the story waits, for a movie or for the last word, whoever is speaking speaks on. And a song that
    // it waits for isn't stopped as it sets off: that the story goes on again we only hear a picture later.
    const goes = m.clock === 'goes' || (m.clock === 'waits' && s.begun && (voice || !s.there));
    const want = h.from + at - h.start + this.since;
    // Past the end of its file there is nothing to play, and it would begin anew.
    const over = !voice && want >= el.duration;
    const plays = due && goes && !over && !s.done && !s.broken;
    if (this.wake(s, begins - at, m.clock === 'goes' && !leapt)) return;
    // A voice that was held up speaks on past its time, as loud as it was.
    const loud = loudnessOf(h, voice ? Math.min(at, h.end - 1e-6) : soon && !sooner ? h.start : at);

    if (plays && el.paused) this.begin(s, want);
    else if (plays)
      this.keepUp(s, want, loud <= QUIET * fullest(h) && h.end - at > LAST_NOTE_SEC, gap);
    else if (at < begins && s.begun && el.paused) {
      s.begun = false;
      s.there = false;
      s.astray = false;
      s.from = firstPlace(h, at);
      el.currentTime = s.from;
    }

    const heard = plays && !el.paused && s.moving === 'no' && (voice || s.there);
    const fade = voice ? FADE.voice : m.clock === 'waits' ? FADE.wait : FADE.stop;
    s.share = toward(s.share, heard ? 1 : 0, gap / fade);
    if (!plays && s.share === 0) {
      s.moving = 'no';
      if (!el.paused) el.pause();
    }
    const volume = Math.min(1, Math.max(0, loud * s.share));
    if (el.volume !== volume) el.volume = volume;
  }

  /** Whether it is being played unheard just now, `before` its time. */
  private wake(s: Speaker, before: number, goes: boolean): boolean {
    const { el } = s;
    const [first, last] = WAKES_SEC;
    const inTime = goes && before > last;
    if (s.wakes === 'now') {
      const awake = el.currentTime > s.from + 0.01;
      if (inTime && !awake) return true;
      this.woken(s, awake);
      return false;
    }
    if (!inTime || before > first || s.wakes === 'done' || s.begun || isVoice(s.heard))
      return false;
    if (el.readyState < 3 || el.seeking || s.broken) return false;
    // While another is heard nothing falls asleep.
    for (const other of this.speakers.values()) if (!other.el.paused) return false;
    s.wakes = 'now';
    el.volume = WAKES_AT;
    // Where a browser wants somebody to press something first, that is seen when its turn comes.
    el.play().catch(() => {
      if (s.wakes === 'now') this.woken(s, true);
    });
    // On a full PC it takes seconds to set off, and so may the next picture. Set back no sooner than with that, it
    // would still be on its way to its beginning when its turn comes, and the story would stand and wait for it.
    s.sleeps = setTimeout(() => this.woken(s, true), (before - last) * 1000);
    return true;
  }

  /** It stands at its beginning again, as if nothing had been. */
  private woken(s: Speaker, awake: boolean) {
    clearTimeout(s.sleeps);
    s.wakes = awake ? 'done' : 'not yet';
    s.el.pause();
    s.el.volume = 0;
    s.el.currentTime = s.from;
  }

  /** Its turn has come, or the story goes on. */
  private begin(s: Speaker, want: number) {
    const { el, heard: h } = s;
    if (s.refused) return;
    // While nobody hears it yet, it may as well be put right in its place.
    const near = want < h.from ? NEAR / 2 : NEAR;
    // At its beginning it only has to be let go. A message begins with its first word, however late.
    const inTime = want - s.from < (want < h.from ? near : 0.3);
    const fresh = !s.begun && (inTime || (isVoice(h) && !s.astray));
    if (fresh) {
      // The story waits for it, up to a point.
      if (this.isLate(h, s) && !this.passed.has(keyOf(h, s.round))) return;
    } else {
      if (el.readyState < 1 || el.seeking) return;
      // And it goes on from the word it was stopped at.
      const moves = isVoice(h) ? s.astray : Math.abs(el.currentTime - want) > near;
      if (moves && s.moving !== 'finding') {
        el.currentTime = want;
        s.moving = 'finding';
        return;
      }
    }
    s.moving = 'no';
    s.astray = false;
    s.there = isVoice(h);
    s.from = el.currentTime;
    // The first note of a song is as loud as the rest, once it is there.
    s.tries = fresh ? 0 : 1;
    s.share = fresh && isVoice(h) ? 1 : 0;
    s.begun = true;
    this.play(s);
  }

  private play(s: Speaker) {
    s.el.play().catch((err: unknown) => {
      if ((err as { name?: string } | null)?.name === 'NotAllowedError') s.refused = true;
    });
  }

  /** It plays. A song that is out of place is put right, but only where nobody hears it. */
  private keepUp(s: Speaker, want: number, quiet: boolean, gap: number) {
    const { el } = s;
    if (s.moving === 'finding') {
      if (!el.seeking) s.moving = 'no';
      return;
    }
    if (s.moving === 'down') {
      if (s.share > 0) return;
      // Where it is missed it is looked for once: a hole in the music is worse than a song a little late.
      s.tries = quiet ? 0 : TRIES - 1;
      this.find(s, want);
      return;
    }
    const off = Math.abs(el.currentTime - want);
    // Once the page was held up, Firefox goes on for a picture or two saying where the sound was before that. So
    // after a late picture its place counts only once it has moved. While they come in time, one that stands
    // still really does: Edge's sound takes most of a second to wake on a full PC.
    const moved = el.currentTime !== s.place;
    s.place = el.currentTime;
    if (gap > HELD_UP_SEC) s.doubt += HELD_UP_SEC;
    else if (moved) s.doubt = 0;
    else if (s.doubt > 0) s.doubt += gap;
    const sure = s.doubt === 0 || s.doubt > DOUBT_SEC;
    const { astray } = s;
    s.astray = false;
    if (isVoice(s.heard)) {
      if (astray) s.moving = 'down';
      return;
    }
    if (!s.there) {
      if (el.readyState < 3 || el.currentTime <= s.from + 0.01) return;
      const unheard = want < s.heard.from;
      const first = s.tries === 0;
      if (off > (first && !unheard ? LATE : FOUND) && s.tries < TRIES) {
        // It takes about as long to come every time, so it is sent ahead by that much.
        s.lag = Math.min(FAR, Math.max(0, s.lag + want - el.currentTime));
        this.find(s, want + s.lag);
        return;
      }
      s.there = true;
      s.helped = off <= FOUND;
      if (first || unheard) {
        s.share = 1;
        // Nor is it put right while it is still quiet from its beginning.
        s.tried = true;
      }
      return;
    }
    if (Math.abs(off - s.off) > PACE) {
      s.off = off;
      s.steady = 0;
    } else s.steady += gap;
    if (s.helped && s.steady > KEPT_PACE_SEC) s.righted = Number.NEGATIVE_INFINITY;
    const held = sure && off > FAR && Math.abs(want - s.righted) > LEFT_ALONE_SEC;
    if (held) s.righted = want;
    if (held || (astray && off > FOUND) || (sure && quiet && !s.tried && off > NEAR)) {
      s.moving = 'down';
      s.tried = true;
    }
    if (!quiet) s.tried = false;
  }

  /** Sends a silent song to a place in its file. */
  private find(s: Speaker, to: number) {
    s.el.currentTime = to;
    s.from = to;
    s.tries++;
    s.there = false;
    s.moving = 'finding';
  }
}

const keyOf = (h: Heard, round: number) => `${round} ${h.id}`;
