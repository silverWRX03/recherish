import { holdInRounds, roundLength, type Timeline } from '@recherish/engine';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { type Moment, type SoundFor, Sounds } from './sounds.ts';

type Heard = ReturnType<typeof useSounds>;

/** The home movies on the page, for their own sound. */
type Movies = React.RefObject<ReadonlyMap<string, { el: HTMLVideoElement }>>;

/**
 * The messages and the songs of the story, played in the page, and for the clock that waits for them. `leave` has
 * them go out in a breath; when the player goes away, that happens by itself, and to its `movies` too.
 */
export function useSounds(timeline: Timeline, keeping: boolean, movies: Movies) {
  const sounds = useRef<Sounds>(undefined);
  /** Where the story is, for pictures that nobody but a fading sound has asked for. */
  const now = useRef<Moment>({ round: 0, at: 0, clock: 'stands' });
  /** Has the sounds follow, also when the story stands still, until nothing is left to do. */
  const stir = useRef<() => void>(() => undefined);

  // Before the picture is taken away: what stands in it falls silent with it.
  useLayoutEffect(() => {
    // Beside the player and not in it, to be heard for a breath after that.
    const host = document.createElement('div');
    host.hidden = true;
    document.body.append(host);
    const all = new Sounds(host);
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
      const shown = [...movies.current.values()].map((m) => m.el);
      all.leave(takeOut(shown, host), () => host.remove());
    };
  }, [movies]);

  const leave = useCallback(() => {
    // Until the next picture tells where the story is now, nothing of it begins again.
    now.current = { ...now.current, clock: 'stands' };
    sounds.current?.leave();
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

  return { sounds, now, stir, leave, holdAt, timeline, keeping };
}

/** Takes the movies that are heard out of a picture that goes away, still playing. Says which those are. */
function takeOut(movies: readonly HTMLVideoElement[], host: HTMLElement): HTMLVideoElement[] {
  // Moved in any other way a movie stops, and then it may as well go with its picture.
  if (typeof host.moveBefore !== 'function') return [];
  const heard = movies.filter((el) => !el.paused && !el.muted && el.volume > 0 && el.isConnected);
  for (const el of heard) host.moveBefore(el, null);
  return heard;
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
