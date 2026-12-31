import { useEffect, useRef } from 'react';
import type { Played } from '../keepsake.ts';
import type { Moment } from '../sounds.ts';
import { smallOf } from './list.ts';
import { SmallSounds } from './player.ts';

/** Whenever the page has a moment to spare. */
const spare = (work: () => void): (() => void) => {
  if (typeof requestIdleCallback !== 'function') {
    const id = setTimeout(work, 60);
    return () => clearTimeout(id);
  }
  const id = requestIdleCallback(work, { timeout: 1500 });
  return () => cancelIdleCallback(id);
};

/** The small sounds of the story, played along with it. `begun` once it stands there: they never make it wait. */
export function useSmall({ keepsake, timeline }: Played, begun: boolean, moment: Moment): void {
  const small = useRef<SmallSounds>(undefined);
  useEffect(() => {
    if (!begun) return;
    const all = new SmallSounds();
    let stop = () => undefined as void;
    const make = () => {
      if (all.prepare()) stop = spare(make);
    };
    stop = spare(() => {
      all.list = smallOf(keepsake, timeline);
      small.current = all;
      make();
    });
    const unseen = () => {
      if (document.visibilityState === 'hidden') all.hush();
    };
    document.addEventListener('visibilitychange', unseen);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', unseen);
      small.current = undefined;
      all.leave();
    };
  }, [keepsake, timeline, begun]);
  useEffect(() => small.current?.step(moment));
}
