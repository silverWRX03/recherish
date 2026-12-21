import { useCallback, useEffect, useRef, useState } from 'react';

export interface Playback {
  t: number;
  playing: boolean;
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
 */
export function usePlayback(duration: number, autoplay = true): Playback {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  const clock = useRef({ startedAt: 0, from: 0 });
  /** Read inside the frame loop, so a pause takes effect before the next frame, not after. */
  const running = useRef(autoplay);
  const tNow = useRef(0);
  tNow.current = t;

  useEffect(() => {
    running.current = playing;
    if (!playing) return;
    clock.current = { startedAt: performance.now(), from: tNow.current };
    let raf = 0;
    const tick = (now: number) => {
      if (!running.current) return;
      const next = clock.current.from + (now - clock.current.startedAt) / 1000;
      setT(Math.min(next, duration));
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
    setT(time);
  }, []);
  const restart = useCallback(() => {
    setT(0);
    tNow.current = 0;
    setPlaying(false);
    requestAnimationFrame(() => setPlaying(true));
  }, []);

  return { t, playing, ended: t >= duration, play, pause, toggle, seek, restart };
}
