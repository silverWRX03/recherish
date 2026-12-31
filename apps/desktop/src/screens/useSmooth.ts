import type { Playback } from '@recherish/keepsake';
import { useCallback, useEffect, useRef } from 'react';
import { isCopyingOnPC, noteWatchOnPC } from '../app/onPC.ts';
import { Smooth, type StoryTold } from '../app/smooth.ts';
import { keptOnPC } from '../app/storage.ts';
import type { storyOf } from '../app/story.ts';

/** The movies are looked at this often, and whether any are being copied. */
const LOOK_MS = 500;
const ASK_MS = 5000;
/** Somebody went to another photo: the story moved further than its clock did, and the new picture is let come. */
const LEAP_SEC = 0.5;
const SETTLES_MS = 600;

/**
 * Counts how smoothly the story plays, and tells the app when Watch closes. `Save report` has it then. In a browser
 * there is nobody to tell.
 */
export function useSmooth(
  { timeline }: ReturnType<typeof storyOf>,
  inside: readonly { from: number; to: number }[],
  story: StoryTold,
): (p: Playback) => void {
  const now = useRef<Playback | null>(null);
  const about = useRef({ inside, story });
  about.current = { inside, story };

  useEffect(() => {
    if (!keptOnPC) return;
    const smooth = new Smooth(timeline, about.current.inside);
    let [raf, last, looked] = [0, 0, 0];
    let [was, settled] = [0, 0];
    const tick = (at: number) => {
      raf = requestAnimationFrame(tick);
      const p = now.current;
      const gap = at - last;
      last = at;
      // A window out of sight gets no pictures, and a PC that slept has stood for hours.
      const counts = p?.playing && document.visibilityState === 'visible' && gap < 5000;
      if (!counts) return;
      const moved = p.t - was;
      was = p.t;
      if (moved < 0 || moved > gap / 1000 + LEAP_SEC) settled = at + SETTLES_MS;
      if (at < settled) return;
      const t = p.t % timeline.duration;
      if (p.waiting) smooth.waits(t, gap);
      else smooth.picture(t, gap);
      if (at - looked < LOOK_MS) return;
      looked = at;
      smooth.look(t, document.querySelectorAll<HTMLVideoElement>('.watch video'));
    };
    raf = requestAnimationFrame(tick);
    const ask = setInterval(() => {
      void isCopyingOnPC().then(
        (yes) => {
          if (yes) smooth.copying += ASK_MS / 1000;
        },
        () => undefined,
      );
    }, ASK_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(ask);
      const told = smooth.told(about.current.story);
      // That it can't be written down is no fault to tell of.
      if (told) void noteWatchOnPC(told).catch(() => undefined);
    };
  }, [timeline]);

  return useCallback((p: Playback) => {
    now.current = p;
  }, []);
}
