import { partAt, placeAt, placesIn, type StoryPlace, type Timeline } from '@recherish/engine';
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { softly, within } from './softly.ts';

/** Held down for so long it is no longer one press: the photos go by, one after another. */
const HELD_MS = 420;
/** The first ones come so slowly that each can be seen, and then they come faster. */
const EACH_MS = { first: 260, least: 75, faster: 0.93 } as const;
/** A press this soon after another goes on from there: nobody wants to see each photo in between. */
const QUICK_MS = 300;
/** The photo it goes to is brought first, while the old picture is still going. But not for long. */
const BRING_MS = 450;
/** A photo that is left out is gone after so long. */
const FADE_MS = 240;
/** Whoever presses so soon after a new picture came still meant the old one. */
const SETTLE_MS = 250;

/** Which way: to the one before, or to the next. */
export type Way = -1 | 1;

export interface Going {
  places: readonly StoryPlace[];
  /** The place the story is at, or on its way to. */
  at: number;
  /** The part of the story it is in, in order; -1 before the first. */
  part: number;
  /** While the photos go by under a finger: the place that would be gone to. */
  passing: number | null;
  /** One press. */
  press: (way: Way) => void;
  /** Held down, and let go of again: true when photos went by meanwhile. */
  hold: (way: Way) => void;
  letGo: () => boolean;
  /** To any moment, as softly. */
  to: (t: number) => void;
  /**
   * The story is told anew: `change` does it, and the picture goes over into that of the new story. The print that is
   * `gone` from it fades away at once: a very long story takes a slow PC seconds to lay out. `asked` is when somebody
   * pressed: a second press on what isn't there any more does nothing.
   */
  anew: (change: () => void, asked: number, gone?: string) => void;
}

interface Around {
  timeline: Timeline;
  /** Where the story is now. */
  t: number;
  /** It goes on by itself from the new place; paused it stays there. */
  goes: boolean;
  /** Puts the story at a moment, without starting or stopping it. */
  show: (t: number) => void;
  /** Brings the photo of a print. */
  bring: (nodeId: string) => Promise<unknown>;
  /** Has the sound of a home movie go out, before its picture is taken away. */
  hush: () => Promise<void>;
  /** Set from there until the new picture is seen: the clock stands as long. */
  coming: RefObject<boolean>;
  root: RefObject<HTMLElement | null>;
}

/** Back and forth in the story, a photo at a time (`docs/phases/phase-look-over.md`). */
export function useGoing(around: Around): Going {
  const { timeline, coming } = around;
  const places = useMemo(() => placesIn(timeline), [timeline]);
  const [passing, setPassing] = useState<number | null>(null);
  const now = useRef({ ...around, places });
  now.current = { ...around, places };
  /** Where the presses have got to, as long as the story isn't there. */
  const aim = useRef<number | null>(null);
  /** Where the newest journey goes, until it is there. */
  const bound = useRef<number | null>(null);
  /** Counts the journeys: only the newest arrives. */
  const journey = useRef(0);
  const last = useRef(Number.NEGATIVE_INFINITY);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef(false);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      journey.current++;
    },
    [],
  );
  // Told anew, the places are other ones.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the timeline is what it is for.
  useEffect(() => {
    aim.current = null;
    setPassing(null);
  }, [timeline]);

  /** Shows what `change` makes of the story, once it is there. `place` is the one it goes to. */
  const over = useCallback(
    async (change: () => void, nodeId?: string, place: number | null = null) => {
      const mine = ++journey.current;
      bound.current = place;
      const { bring, hush } = now.current;
      await Promise.all([
        hush(),
        nodeId === undefined ? undefined : within(BRING_MS, bring(nodeId)),
      ]);
      if (mine !== journey.current) return;
      const all = () => {
        coming.current = true;
        change();
        if (mine === journey.current) bound.current = null;
        // Whoever has pressed on since is further already: that is where they still go.
        if (place !== null && place !== aim.current) return;
        setPassing(null);
        aim.current = null;
      };
      const there = () => {
        const { places: every, t, root } = now.current;
        return pictureOf(root.current, every[placeAt(every, t)]?.nodeId);
      };
      await softly(all, there);
      if (mine !== journey.current) return;
      coming.current = false;
      // And those beside it, so that the next press finds them here.
      const at = placeAt(now.current.places, now.current.t);
      for (const i of [at + 1, at - 1]) {
        const next = now.current.places[i]?.nodeId;
        if (next !== undefined) await within(BRING_MS * 4, now.current.bring(next));
        if (mine !== journey.current) return;
      }
    },
    [coming],
  );
  const travel = useCallback(
    (t: number, place: number, nodeId?: string) => over(() => now.current.show(t), nodeId, place),
    [over],
  );
  const changing = useRef(false);
  const changed = useRef(Number.NEGATIVE_INFINITY);
  const anew = useCallback(
    async (change: () => void, asked: number, gone?: string) => {
      if (changing.current || asked < changed.current + SETTLE_MS) return;
      changing.current = true;
      clearTimeout(timer.current);
      const fading = fadeAway(now.current.root.current, gone);
      try {
        await within(FADE_MS * 2, fading?.finished ?? Promise.resolve());
        await over(() => {
          // Pressed on meanwhile: the new story goes on from there.
          const ahead = now.current.places[aim.current ?? -1];
          if (ahead) now.current.show(ahead.still);
          change();
          // Of another one's time, it may still lie among the small ones.
          fading?.cancel();
        });
      } finally {
        fading?.cancel();
        changing.current = false;
        changed.current = performance.now();
      }
    },
    [over],
  );

  const land = useCallback(() => {
    clearTimeout(timer.current);
    const to = aim.current;
    const place = to === null ? undefined : now.current.places[to];
    if (to === null || !place) return setPassing(null);
    void travel(now.current.goes ? place.t : place.still, to, place.nodeId);
  }, [travel]);

  /** One further that way. False at either end. */
  const step = useCallback((way: Way): boolean => {
    const { places: all, t } = now.current;
    const from = aim.current ?? placeAt(all, t);
    const to = Math.min(Math.max(from + way, 0), all.length - 1);
    if (to === from) return false;
    aim.current = to;
    return true;
  }, []);

  const press = useCallback(
    (way: Way) => {
      if (!step(way)) return;
      const at = performance.now();
      const quick = at - last.current < QUICK_MS;
      last.current = at;
      if (!quick) return land();
      setPassing(aim.current);
      clearTimeout(timer.current);
      timer.current = setTimeout(land, QUICK_MS);
    },
    [step, land],
  );

  const hold = useCallback(
    (way: Way) => {
      clearTimeout(timer.current);
      let each: number = EACH_MS.first;
      const next = () => {
        running.current = true;
        if (step(way)) setPassing(aim.current);
        each = Math.max(EACH_MS.least, each * EACH_MS.faster);
        timer.current = setTimeout(next, each);
      };
      timer.current = setTimeout(next, HELD_MS);
    },
    [step],
  );
  const letGo = useCallback((): boolean => {
    clearTimeout(timer.current);
    if (!running.current) {
      // Not held for long enough, and nothing went by. But the presses before it still count, also at either end.
      if (aim.current !== bound.current) timer.current = setTimeout(land, QUICK_MS);
      return false;
    }
    running.current = false;
    land();
    return true;
  }, [land]);

  const to = useCallback(
    (t: number) => {
      clearTimeout(timer.current);
      const { places: all } = now.current;
      const at = placeAt(all, t);
      const place = all[at];
      // A press before it is there counts from there.
      aim.current = at;
      void travel(t, at, place && Math.abs(place.t - t) < 1e-3 ? place.nodeId : undefined);
    },
    [travel],
  );

  const at = passing ?? placeAt(places, around.t);
  // While photos go by, the part of the one that goes by.
  const part =
    passing === null ? partAt(timeline.chapterTimes, around.t) : (places[at]?.chapter ?? -1);
  return { places, at, part, passing, press, hold, letGo, to, anew };
}

function fadeAway(root: HTMLElement | null, nodeId: string | undefined): Animation | undefined {
  if (nodeId === undefined) return undefined;
  const print = root?.querySelector(`.print[data-node-id="${CSS.escape(nodeId)}"]`);
  return print?.animate([{ opacity: 0 }], {
    duration: FADE_MS,
    easing: 'ease-out',
    fill: 'forwards',
  });
}

/** Resolves once the photo on that print is there to be seen, sharp enough or not. */
async function pictureOf(root: HTMLElement | null, nodeId: string | undefined): Promise<void> {
  const all = root?.querySelectorAll<HTMLImageElement>(
    nodeId === undefined ? '.print img' : `.print[data-node-id="${CSS.escape(nodeId)}"] img`,
  );
  await Promise.all([...(all ?? [])].map((img) => img.decode().catch(() => undefined)));
}
