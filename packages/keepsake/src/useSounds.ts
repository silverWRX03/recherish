import { holdInRounds, roundLength, type Timeline } from '@recherish/engine';
import { useCallback, useEffect, useRef } from 'react';
import { type Moment, type SoundFor, Sounds } from './sounds.ts';

type Heard = ReturnType<typeof useSounds>;

/**
 * The messages and the songs of the story, played in the page (`host` goes on an element of it), and for
 * the clock that waits for them.
 */
export function useSounds(timeline: Timeline, keeping: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const sounds = useRef<Sounds>(undefined);
  /** Where the story is, for pictures that nobody but a fading sound has asked for. */
  const now = useRef<Moment>({ round: 0, at: 0, clock: 'stands' });
  /** Has the sounds follow, also when the story stands still, until nothing is left to do. */
  const stir = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!host.current) return;
    const all = new Sounds(host.current);
    sounds.current = all;
    let raf = 0;
    const look = () => {
      // By the clock as it is now, not as this picture began: a sound plays on however long that takes.
      const at = performance.now();
      // Once nobody sees the page nothing begins again, not even in the last picture before it is told so.
      const on = document.visibilityState !== 'hidden' && all.step(at, now.current);
      raf = on ? requestAnimationFrame(look) : 0;
    };
    stir.current = () => {
      if (!raf) raf = requestAnimationFrame(look);
    };
    const unseen = () => {
      if (document.visibilityState === 'hidden') all.hush();
      else stir.current();
    };
    const pressed = () => all.pressed();
    document.addEventListener('visibilitychange', unseen);
    window.addEventListener('pointerup', pressed);
    window.addEventListener('keydown', pressed);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', unseen);
      window.removeEventListener('pointerup', pressed);
      window.removeEventListener('keydown', pressed);
      stir.current = () => undefined;
      sounds.current = undefined;
      all.close();
    };
  }, []);

  const holdAt = useCallback(
    (from: number, to: number, waited: number): number | null => {
      const all = sounds.current;
      if (!all) return null;
      const hold = (a: number, b: number, round = 0) => all.holdAt(a, b, waited, round);
      return keeping ? holdInRounds(timeline.duration, from, to, hold) : hold(from, to);
    },
    [timeline, keeping],
  );

  return { host, sounds, now, stir, holdAt, timeline, keeping };
}

/** Tells the sounds where the story is, at every picture. */
export function useSoundClock(
  { sounds, now, stir, timeline, keeping }: Heard,
  soundFor: SoundFor | undefined,
  onFail: ((source: string) => void) | undefined,
  moment: Moment,
) {
  useEffect(() => {
    const all = sounds.current;
    if (!all) return;
    all.list = timeline.sounds;
    all.whole = keeping ? roundLength(timeline.duration) : Number.POSITIVE_INFINITY;
    all.soundFor = soundFor ?? (() => null);
    all.onFail = onFail;
    now.current = moment;
    if (timeline.sounds.some((s) => s.kind !== 'movie')) stir.current();
  });
}
