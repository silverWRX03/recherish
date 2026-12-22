import { holdForMovie } from '@recherish/engine';
import type { Light, MovieFile, OnMovieElement } from '@recherish/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeepsakeView } from './KeepsakeView.tsx';
import type { Played } from './keepsake.ts';
import { useAwake } from './useAwake.ts';
import { type Playback, usePlayback } from './usePlayback.ts';

export interface PlayerProps {
  played: Played;
  light: Light;
  srcFor: (assetId: string, longEdgePx: number) => string | undefined;
  /**
   * A home movie's file: undefined while it is on its way (Watch waits for it), or null when it
   * can't be had (its print keeps its still, and the story goes on).
   */
  movieFor?: (assetId: string) => MovieFile | null | undefined;
  /** The window couldn't play the file it was given for a movie. It may be given another. */
  onMovieFail?: (assetId: string) => void;
  mediaVersion: number;
  /** Starts playing at once (Watch), or waits on the opening for Play (a keepsake folder). */
  autoplay?: boolean;
  /** In the app: back to the table. A keepsake folder has nowhere to go back to. */
  close?: { label: string; onClose: () => void };
  /** Extra class names for the player's root. */
  className?: string;
  /** Hands the clock out, for the app's own browser tests. */
  onPlayback?: (playback: Playback) => void;
}

/**
 * The keepsake player: Watch in the app, and the page the keepsake folder opens. The keepsake fills
 * the screen; a few plain buttons show when the pointer moves, while paused, and at the end.
 */
export function Player({
  played,
  light,
  srcFor,
  movieFor,
  onMovieFail,
  mediaVersion,
  autoplay = true,
  close,
  className,
  onPlayback,
}: PlayerProps) {
  // The home movies being shown, by print. The clock waits for one whose part is on (V3).
  const movies = useRef(new Map<string, { el: HTMLVideoElement; startSec: number }>());
  const onMovieElement: OnMovieElement = useCallback((nodeId, el, startSec) => {
    if (el) movies.current.set(nodeId, { el, startSec });
    else movies.current.delete(nodeId);
  }, []);
  const holdAt = useCallback(
    (from: number, to: number) =>
      holdForMovie(played.timeline.movies, from, to, (nodeId, time) => {
        const movie = movies.current.get(nodeId);
        return movie !== undefined && movieWaits(movie.el, time - movie.startSec);
      }),
    [played.timeline],
  );

  const playback = usePlayback(played.timeline.duration, autoplay, holdAt);
  const { t, playing, waiting, ended, toggle, restart } = playback;
  const [chromeVisible, setChromeVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onClose = close?.onClose;

  useAwake(playing);
  useEffect(() => onPlayback?.(playback), [onPlayback, playback]);

  const showChrome = useCallback(() => {
    setChromeVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChromeVisible(false), 2200);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === ' ') {
        e.preventDefault();
        if (ended) restart();
        else toggle();
        showChrome();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showChrome, toggle, restart, ended]);

  return (
    <div
      className={`player ${className ?? ''}`}
      onPointerMove={showChrome}
      data-t={t.toFixed(3)}
      data-duration={played.timeline.duration.toFixed(3)}
      data-waiting={waiting ? 'true' : undefined}
    >
      <KeepsakeView
        played={played}
        t={t}
        running={playing}
        light={light}
        srcFor={srcFor}
        movieFor={movieFor}
        onMovieFail={onMovieFail}
        onMovieElement={onMovieElement}
        mediaVersion={mediaVersion}
      />
      <div
        className={`player-chrome ${chromeVisible || ended || !playing ? 'player-chrome--on' : ''}`}
      >
        {close ? (
          <button type="button" className="player-button" onClick={close.onClose}>
            {close.label}
          </button>
        ) : null}
        {ended ? (
          <button type="button" className="player-button" onClick={restart}>
            Watch again
          </button>
        ) : (
          <button type="button" className="player-button" onClick={toggle}>
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>
    </div>
  );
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
