import { useCallback, useEffect, useRef, useState } from 'react';

export interface Playback {
  t: number;
  playing: boolean;
  /** Playing, but the clock is held while a home movie gets ready. */
  waiting: boolean;
  ended: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  /** Holds at an exact moment, paused. */
  seek: (t: number) => void;
  restart: () => void;
}

/**
 * The player's clock. It only ever feeds `t` into seekTo: every picture comes from the engine, so
 * the screen, the TV video and the keepsake folder show exactly the same frames (invariant 1).
 *
 * `ready` says whether everything due at this moment can be shown, such as a home movie whose part
 * is on. While it can't, the clock stands still and carries on from the same moment once it can,
 * rather than skipping it. Waiting only holds `t` back: it never changes what any `t` looks like.
 */
export function usePlayback(
  duration: number,
  autoplay = true,
  ready?: (t: number) => boolean,
): Playback {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  const [waiting, setWaiting] = useState(false);
  const clock = useRef({ startedAt: 0, from: 0 });
  /** Read inside the frame loop, so a pause takes effect before the next frame, not after. */
  const running = useRef(autoplay);
  const tNow = useRef(0);
  tNow.current = t;
  const isReady = useRef(ready);
  isReady.current = ready;

  useEffect(() => {
    running.current = playing;
    if (!playing) {
      setWaiting(false);
      return;
    }
    clock.current = { startedAt: performance.now(), from: tNow.current };
    let raf = 0;
    let held = false;
    const tick = (now: number) => {
      if (!running.current) return;
      if (isReady.current && !isReady.current(tNow.current)) {
        // Hold this moment; carry on from it, not from where the clock would have got to.
        clock.current = { startedAt: now, from: tNow.current };
        if (!held) {
          held = true;
          setWaiting(true);
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      if (held) {
        held = false;
        setWaiting(false);
      }
      const next = clock.current.from + (now - clock.current.startedAt) / 1000;
      const at = Math.min(next, duration);
      tNow.current = at;
      setT(at);
      if (next < duration) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration]);

  const play = useCallback(() => {
    if (tNow.current >= duration) setT(0);
    setPlaying(true);
  }, [duration]);
  const pause = useCallback(() => {
    running.current = false;
    setPlaying(false);
  }, []);
  const toggle = useCallback(() => {
    if (running.current) pause();
    else play();
  }, [play, pause]);
  const seek = useCallback((time: number) => {
    running.current = false;
    setPlaying(false);
    tNow.current = time;
    setT(time);
  }, []);
  const restart = useCallback(() => {
    setT(0);
    tNow.current = 0;
    setPlaying(false);
    requestAnimationFrame(() => setPlaying(true));
  }, []);

  return { t, playing, waiting, ended: t >= duration, play, pause, toggle, seek, restart };
}
