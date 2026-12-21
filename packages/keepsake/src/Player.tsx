import { moviesAt } from '@recherish/engine';
import type { Light } from '@recherish/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeepsakeView } from './KeepsakeView.tsx';
import type { Played } from './keepsake.ts';
import { type Playback, usePlayback } from './usePlayback.ts';

export interface PlayerProps {
  played: Played;
  light: Light;
  srcFor: (assetId: string, longEdgePx: number) => string | undefined;
  /**
   * A home movie's file: its URL, undefined while it is on its way (Watch waits for it), or null
   * when it can't be had (its print keeps its still, and the story goes on).
   */
  movieFor?: (assetId: string) => string | null | undefined;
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
  mediaVersion,
  autoplay = true,
  close,
  className,
  onPlayback,
}: PlayerProps) {
  // The home movies being shown, by print. The clock waits for one whose part is on (V3).
  const movies = useRef(new Map<string, HTMLVideoElement>());
  const onMovieElement = useCallback((nodeId: string, el: HTMLVideoElement | null) => {
    if (el) movies.current.set(nodeId, el);
    else movies.current.delete(nodeId);
  }, []);
  const ready = useCallback(
    (at: number) => {
      for (const [nodeId, want] of Object.entries(moviesAt(played.timeline.movies, at))) {
        const el = movies.current.get(nodeId);
        if (!want.playing || !el || !movieWaits(el, want.time)) continue;
        return false;
      }
      return true;
    },
    [played.timeline],
  );

  const playback = usePlayback(played.timeline.duration, autoplay, ready);
  const { t, playing, waiting, ended, toggle, restart } = playback;
  const [chromeVisible, setChromeVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onClose = close?.onClose;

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
 */
function movieWaits(el: HTMLVideoElement, time: number): boolean {
  if (el.error) return false;
  const end = el.duration;
  if (Number.isFinite(end) && (el.ended || time >= end - 0.1)) return false;
  return el.seeking || el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
}
