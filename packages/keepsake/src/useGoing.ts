import { placeAt, placesIn, type StoryPlace, type Timeline } from '@recherish/engine';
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

/** Which way: to the one before, or to the next. */
export type Way = -1 | 1;

export interface Going {
  places: readonly StoryPlace[];
  /** The place the story is at, or on its way to. */
  at: number;
  /** While the photos go by under a finger: the place that would be gone to. */
  passing: number | null;
  /** One press. */
  press: (way: Way) => void;
  /** Held down, and let go of again: true when photos went by meanwhile. */
  hold: (way: Way) => void;
  letGo: () => boolean;
  /** To any moment, as softly. */
  to: (t: number) => void;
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

  const travel = useCallback(
    async (t: number, nodeId?: string) => {
      const mine = ++journey.current;
      const { bring, hush } = now.current;
      await Promise.all([
        hush(),
        nodeId === undefined ? undefined : within(BRING_MS, bring(nodeId)),
      ]);
      if (mine !== journey.current) return;
      const change = () => {
        coming.current = true;
        now.current.show(t);
        setPassing(null);
        aim.current = null;
      };
      await softly(change, () => pictureOf(now.current.root.current, nodeId));
      if (mine !== journey.current) return;
      coming.current = false;
      // And those beside it, so that the next press finds them here.
      const at = placeAt(now.current.places, t);
      for (const i of [at + 1, at - 1]) {
        const next = now.current.places[i]?.nodeId;
        if (next !== undefined) await within(BRING_MS * 4, now.current.bring(next));
        if (mine !== journey.current) return;
      }
    },
    [coming],
  );

  const land = useCallback(() => {
    clearTimeout(timer.current);
    const place = aim.current === null ? undefined : now.current.places[aim.current];
    if (!place) return setPassing(null);
    void travel(now.current.goes ? place.t : place.still, place.nodeId);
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
    if (!running.current) return false;
    running.current = false;
    land();
    return true;
  }, [land]);

  const to = useCallback(
    (t: number) => {
      clearTimeout(timer.current);
      aim.current = null;
      const { places: all } = now.current;
      const place = all[placeAt(all, t)];
      void travel(t, place && Math.abs(place.t - t) < 1e-3 ? place.nodeId : undefined);
    },
    [travel],
  );

  const at = passing ?? placeAt(places, around.t);
  return { places, at, passing, press, hold, letGo, to };
}

/** Resolves once the photo on that print is there to be seen, sharp enough or not. */
async function pictureOf(root: HTMLElement | null, nodeId: string | undefined): Promise<void> {
  const all = root?.querySelectorAll<HTMLImageElement>(
    nodeId === undefined ? '.print img' : `.print[data-node-id="${CSS.escape(nodeId)}"] img`,
  );
  await Promise.all([...(all ?? [])].map((img) => img.decode().catch(() => undefined)));
}
