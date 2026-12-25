/**
 * Hearing one song before picking it. Only one at a time, only when asked, and it comes and goes softly: also
 * when what it was asked from is gone.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { MediaCache } from './media.ts';

const COMES_MS = 250;
const GOES_MS = 350;

/** Moves how loud it is there in so many thousandths of a second. The last word on it wins. */
function turn(song: HTMLAudioElement, to: number, ms: number, then?: () => void) {
  const [from, began] = [song.volume, performance.now()];
  const mine = `${began}-${to}`;
  song.dataset.turn = mine;
  const step = () => {
    if (song.dataset.turn !== mine) return;
    const part = Math.min(1, (performance.now() - began) / ms);
    song.volume = from + (to - from) * part;
    if (part < 1) setTimeout(step, 16);
    else then?.();
  };
  step();
}

export interface Listen {
  /** The song that is being listened to. */
  now: string | null;
  start: (id: string, loud: number) => void;
  stop: () => void;
}

/** `failed` hears of a song that can't be played. */
export function useListen(media: MediaCache, failed: () => void): Listen {
  const [asked, setAsked] = useState<{ id: string; loud: number } | null>(null);
  const stop = useCallback(() => setAsked(null), []);
  const start = useCallback((id: string, loud: number) => setAsked({ id, loud }), []);
  useSyncExternalStore(
    useCallback((heard) => media.subscribe(heard), [media]),
    () => media.version,
  );
  const src = asked ? media.soundFor(asked.id) : undefined;
  useEffect(() => {
    if (src !== null) return;
    setAsked(null);
    failed();
  }, [src, failed]);
  useEffect(() => {
    if (!asked || !src) return;
    const song = document.createElement('audio');
    song.dataset.listen = asked.id;
    song.src = src;
    song.volume = 0;
    document.body.append(song);
    const gone = () => {
      song.pause();
      song.removeAttribute('src');
      song.load();
      song.remove();
    };
    song.onended = stop;
    // The file is asked for once more, and then said to be missing.
    song.onerror = () => media.soundFailed(asked.id);
    song.onplaying = () => turn(song, asked.loud, COMES_MS);
    // Stopped before it had begun: nothing is wrong with it.
    song.play().catch(() => undefined);
    return () => {
      song.onended = song.onerror = song.onplaying = null;
      turn(song, 0, GOES_MS, gone);
    };
  }, [asked, src, media, stop]);
  return { now: asked?.id ?? null, start, stop };
}
