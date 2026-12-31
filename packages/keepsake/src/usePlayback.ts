import { useCallback, useEffect, useRef, useState } from 'react';

export interface Playback {
  t: number;
  /** When the story was at `t`, by the page's own clock (`performance.now()`): a picture is drawn after that. */
  asOf: number;
  playing: boolean;
  /** Playing, but the clock is held while a home movie gets ready. */
  waiting: boolean;
  ended: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  /** Holds at an exact moment, paused. */
  seek: (t: number) => void;
  /** Plays on from an exact moment. */
  playFrom: (t: number) => void;
  /** Goes to an exact moment, and goes on there as it did here: playing, or paused. */
  goTo: (t: number) => void;
  restart: () => void;
  /** For the browser tests alone, which can't wait a whole evening: a clock this many times as fast. */
  hurry: (times: number) => void;
}

/** The most one picture moves the story on: after a longer gap the PC has slept, or was very busy. */
const LONGEST_MS = 1000;

/**
 * How far the clock moves on for a gap between two pictures. While nobody can see the page: not at
 * all. In sight never further than a second, so that a PC waking up skips nothing, and one that is slow at
 * every single picture still gets on.
 */
export function stepFor(gapMs: number, unseen: boolean): number {
  return unseen ? 0 : Math.min(Math.max(gapMs, 0), LONGEST_MS);
}

/**
 * The player's clock. It only ever feeds `t` into seekTo: every picture comes from the engine, so
 * the screen, the TV video and the keepsake folder show exactly the same frames (invariant 1).
 *
 * `holdAt` is asked before each step: the moment, from the one shown to the next, where something due
 * can't be shown yet, such as a home movie whose part begins; null when there is none. The clock
 * stands still on that very moment and carries on from it, so however slow the PC is, nothing is
 * skipped. Waiting only holds `t` back: it never changes what any `t` looks like. It is told for how
 * many seconds the clock has stood at `from` already.
 *
 * While the window is out of sight or the PC sleeps, the clock stands still, and the story goes on from
 * where it was (`stepFor`).
 *
 * `endless` is for a keepsake that keeps playing: `t` runs on past the end (`roundAt` in the engine
 * says what is shown then).
 */
export function usePlayback(
  duration: number,
  autoplay = true,
  holdAt?: (from: number, to: number, waited: number) => number | null,
  endless = false,
): Playback {
  const [{ t, asOf }, setShown] = useState({ t: 0, asOf: 0 });
  const [playing, setPlaying] = useState(autoplay);
  const [waiting, setWaiting] = useState(false);
  const clock = useRef({ startedAt: 0, from: 0 });
  const pace = useRef(1);
  /** Read inside the frame loop, so a pause takes effect before the next frame, not after. */
  const running = useRef(autoplay);
  const tNow = useRef(0);
  tNow.current = t;
  const holds = useRef(holdAt);
  holds.current = holdAt;
  const end = endless ? Number.POSITIVE_INFINITY : duration;
  const setT = useCallback((to: number, asOf = performance.now()) => {
    // While it stands still there is nothing to draw anew.
    setShown((was) => (was.t === to ? was : { t: to, asOf }));
  }, []);

  useEffect(() => {
    running.current = playing;
    if (!playing) {
      setWaiting(false);
      return;
    }
    clock.current = { startedAt: performance.now(), from: tNow.current };
    let raf = 0;
    let held = false;
    let waited = 0;
    let last = clock.current.startedAt;
    /** Whether the page was out of sight at any time since the last picture. */
    let unseen = document.visibilityState === 'hidden';
    const look = () => {
      if (document.visibilityState === 'hidden') unseen = true;
    };
    document.addEventListener('visibilitychange', look);
    const tick = (now: number) => {
      if (!running.current) return;
      const gap = Math.max(now - last, 0);
      const step = stepFor(gap, unseen);
      last = now;
      unseen = document.visibilityState === 'hidden';
      // What doesn't count is as if it had never been; but it never puts off a start made meanwhile.
      if (gap > step) {
        clock.current.startedAt = Math.min(clock.current.startedAt + gap - step, now);
      }
      const next = clock.current.from + ((now - clock.current.startedAt) / 1000) * pace.current;
      const at = Math.min(Math.max(next, tNow.current), end);
      const hold = holds.current?.(tNow.current, at, waited) ?? null;
      if (hold !== null) {
        waited = held && hold === tNow.current ? waited + step / 1000 : 0;
        // Hold that moment; carry on from it, not from where the clock would have got to.
        clock.current = { startedAt: now, from: hold };
        tNow.current = hold;
        setT(hold, now);
        if (!held) {
          held = true;
          setWaiting(true);
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      if (held) {
        held = false;
        waited = 0;
        setWaiting(false);
      }
      tNow.current = at;
      setT(at, now);
      if (next < end) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', look);
    };
  }, [playing, end, setT]);

  const play = useCallback(() => {
    if (tNow.current >= end) setT(0);
    setPlaying(true);
  }, [end, setT]);
  const pause = useCallback(() => {
    running.current = false;
    setPlaying(false);
  }, []);
  const toggle = useCallback(() => {
    if (running.current) pause();
    else play();
  }, [play, pause]);
  const seek = useCallback(
    (time: number) => {
      running.current = false;
      setPlaying(false);
      tNow.current = time;
      setT(time);
    },
    [setT],
  );
  const playFrom = useCallback(
    (time: number) => {
      clock.current = { startedAt: performance.now(), from: time };
      tNow.current = time;
      setT(time);
      setPlaying(true);
    },
    [setT],
  );
  const goTo = useCallback(
    (time: number) => {
      clock.current = { startedAt: performance.now(), from: time };
      tNow.current = time;
      setT(time);
    },
    [setT],
  );
  const restart = useCallback(() => {
    setT(0);
    tNow.current = 0;
    setPlaying(false);
    requestAnimationFrame(() => setPlaying(true));
  }, [setT]);
  const hurry = useCallback((times: number) => {
    clock.current = { startedAt: performance.now(), from: tNow.current };
    pace.current = times;
  }, []);

  return {
    t,
    asOf,
    playing,
    // Stopped or sent elsewhere it waits for nothing, from that very picture on.
    waiting: waiting && playing,
    ended: t >= end,
    play,
    pause,
    toggle,
    seek,
    playFrom,
    goTo,
    restart,
    hurry,
  };
}
