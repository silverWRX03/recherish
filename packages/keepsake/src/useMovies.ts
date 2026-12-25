import { holdForMovie, holdInRounds, loudnessOf, roundAt, type Timeline } from '@recherish/engine';
import type { MovieFile, OnMovieElement } from '@recherish/table';
import { useCallback, useEffect, useRef } from 'react';

/**
 * While it keeps playing, how long the story waits for a home movie that isn't ready, in seconds. Then
 * its print shows its still and the story goes on: a disk that has gone to sleep, or a movie that is
 * torn, must not stop the evening. (In Watch somebody is there, and it waits as long as it takes.)
 */
export const PATIENCE_SEC = 10;
/**
 * One that was late before is not waited for like that in every round. It plays if it is there when its
 * turn comes, and has this long to find its place: even a movie that is there needs a moment for that.
 */
const PATIENCE_AGAIN_SEC = 1;

/** A home movie's file, null when it can't be had, or undefined while it is on its way. */
type MovieFor = (assetId: string, nodeId?: string) => MovieFile | null | undefined;

/**
 * The home movies being shown, for the clock that waits for them (V3), and what an evening of rounds
 * asks more: that one which never gets ready is passed over, that none is heard to click as it ends, and
 * that each is let go of when it has been shown.
 */
export function useMovies(timeline: Timeline, keeping: boolean, movieFor: MovieFor | undefined) {
  const shown = useRef(new Map<string, { el: HTMLVideoElement; startSec: number }>());
  /** Prints whose movie wasn't ready in time, and the last round in which its still was shown instead. */
  const late = useRef(new Map<string, number>());

  const onMovieElement: OnMovieElement = useCallback((nodeId, el, startSec) => {
    const was = shown.current.get(nodeId)?.el;
    if (el) shown.current.set(nodeId, { el, startSec });
    else shown.current.delete(nodeId);
    // In a moment: it may only be handed over again.
    if (was && !el) setTimeout(() => letGo(was), 0);
  }, []);

  const holdAt = useCallback(
    (from: number, to: number, waited: number) => {
      const waits = (nodeId: string, time: number) => {
        const movie = shown.current.get(nodeId);
        return movie !== undefined && movieWaits(movie.el, time - movie.startSec);
      };
      if (!keeping) return holdForMovie(timeline.movies, from, to, waits);
      return holdInRounds(timeline.duration, from, to, (a, b) =>
        holdForMovie(timeline.movies, a, b, (nodeId, time) => {
          if (!waits(nodeId, time)) return false;
          if (waited < (late.current.has(nodeId) ? PATIENCE_AGAIN_SEC : PATIENCE_SEC)) return true;
          late.current.set(nodeId, roundAt(timeline.duration, to).round);
          return false;
        }),
      );
    },
    [timeline, keeping],
  );

  /** What to show for a movie in a round: nothing but its still when it was late in this one. */
  const movieIn = (round: number): MovieFor | undefined => {
    if (!keeping || !movieFor) return movieFor;
    return (assetId, nodeId = '') =>
      late.current.get(nodeId) === round ? null : movieFor(assetId, nodeId);
  };

  return { shown, onMovieElement, holdAt, movieIn };
}

/** Sets how loud each movie is at this moment of the story. One that isn't in the list has no sound. */
export function useLoudness(
  shown: React.RefObject<ReadonlyMap<string, { el: HTMLVideoElement }>>,
  timeline: Timeline,
  at: number,
  /** Nothing is to be heard. */
  hushed: boolean,
) {
  useEffect(() => {
    for (const [nodeId, { el }] of shown.current) {
      const own = timeline.sounds.filter((s) => s.kind === 'movie' && s.nodeId === nodeId);
      const loud = hushed ? 0 : Math.max(0, ...own.map((s) => loudnessOf(s, at)));
      if (el.volume !== loud) el.volume = loud;
    }
  });
}

/**
 * A movie taken off the page keeps its file and its memory until the browser gets round to it. Over an
 * evening that is hundreds of them, so it is emptied at once.
 */
function letGo(el: HTMLVideoElement) {
  if (el.isConnected) return;
  el.removeAttribute('src');
  el.load();
}

/**
 * Whether a movie due to play isn't ready yet: its file still on its way, still loading, or still
 * finding its moment. A movie that can't play at all, or is at its very end, is not waited for.
 * `time` is in the file.
 */
function movieWaits(el: HTMLVideoElement, time: number): boolean {
  if (el.error) return false;
  const end = el.duration;
  if (Number.isFinite(end) && (el.ended || time >= end - 0.1)) return false;
  return el.seeking || el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
}
