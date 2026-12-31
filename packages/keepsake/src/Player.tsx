import { REST, roundAt, roundLength } from '@recherish/engine';
import type { Light, MovieFile } from '@recherish/table';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KeepsakeView } from './KeepsakeView.tsx';
import type { Played } from './keepsake.ts';
import { useSmall } from './small/useSmall.ts';
import type { Moment, SoundFor } from './sounds.ts';
import { type StayAwake, useAwake } from './useAwake.ts';
import { HOLD_ESC_SEC, type KeepPlaying, useHidden, useKeepPlaying } from './useKeepPlaying.ts';
import { useLaidOut } from './useLaidOut.ts';
import type { FetchFor, SrcFor } from './useLastView.ts';
import { useLoudness, useMovies } from './useMovies.ts';
import { type Playback, usePlayback } from './usePlayback.ts';
import { useSoundClock, useSounds } from './useSounds.ts';

/** Talking over the show. Only the app has it: a keepsake folder has no microphone. */
export interface Talk {
  /** What its button says at this moment of the show. */
  label: string;
  onPress: () => void;
  /** What lies over the show while somebody gets ready, or talks. The button is away as long. */
  slip: ReactNode;
  /** Somebody gets ready or talks: nothing of the show is heard, and no key or click stops it. */
  hushed: boolean;
}

export interface PlayerProps {
  played: Played;
  light: Light;
  srcFor: SrcFor;
  fetchFor?: FetchFor;
  /**
   * A home movie's file: undefined while it is on its way (Watch waits for it), or null when it
   * can't be had (its print keeps its still, and the story goes on).
   */
  movieFor?: (assetId: string, nodeId?: string) => MovieFile | null | undefined;
  /** The window couldn't play the file it was given for a movie. It may be given another. */
  onMovieFail?: (assetId: string, nodeId?: string) => void;
  /**
   * Where the file of a message or a song is: undefined while it is on its way, or null when it can't be
   * had (the story goes on without it).
   */
  soundFor?: SoundFor;
  /** The window couldn't play the file it was given for a sound. It may be given another. */
  onSoundFail?: (source: string) => void;
  mediaVersion: number;
  /** Starts playing at once (Watch), or waits on the opening for Play (a keepsake folder). */
  autoplay?: boolean;
  /** In the app: back to the table. A keepsake folder has nowhere to go back to. */
  close?: { label: string; onClose: () => void };
  /** Offers "Keep playing": round and round all evening, on the TV if there is one. */
  keepPlaying?: KeepPlaying;
  /** The app's own way to keep the PC awake. Without it the browser is asked. */
  stayAwake?: StayAwake;
  talk?: Talk;
  /** Extra class names for the player's root. */
  className?: string;
  /** Hands the clock out, for the app's own browser tests. */
  onPlayback?: (playback: Playback) => void;
}

const NOBODY = { idleSeconds: 60, takeScreen: () => undefined };

/**
 * The keepsake player: Watch in the app, and the page the keepsake folder opens. The keepsake fills
 * the screen; a few plain buttons show when the pointer moves, while paused, and at the end.
 *
 * When it keeps playing, the same clock runs on past the end and `roundAt` says which moment of the
 * story is shown (`useKeepPlaying.ts` has the rest of that evening).
 */
export function Player({
  played,
  light,
  srcFor,
  fetchFor,
  movieFor,
  onMovieFail,
  soundFor,
  onSoundFail,
  mediaVersion,
  autoplay = true,
  close,
  keepPlaying,
  stayAwake,
  talk,
  className,
  onPlayback,
}: PlayerProps) {
  const { timeline } = played;
  const hushed = talk?.hushed ?? false;
  const asked = Boolean(talk?.slip);
  const [keeping, setKeeping] = useState(keepPlaying?.fromStart ?? false);
  const movies = useMovies(timeline, keeping, movieFor);
  const sounds = useSounds(timeline, keeping, movies.shown);
  const { begun, laid } = useLaidOut(played.keepsake.line);
  const holdAt = useCallback(
    (from: number, to: number, waited: number) => {
      if (!laid.current) return from;
      const a = movies.holdAt(from, to, waited);
      const b = hushed ? null : sounds.holdAt(from, to, waited);
      return a === null || b === null ? (a ?? b) : Math.min(a, b);
    },
    [movies.holdAt, sounds.holdAt, hushed, laid],
  );
  const playback = usePlayback(timeline.duration, autoplay, holdAt, keeping);
  const { t, asOf, playing, waiting, ended, play, pause, toggle, seek, playFrom, restart } =
    playback;
  const { round, at, dark } = keeping
    ? roundAt(timeline.duration, t)
    : { round: 0, at: t, dark: 0 };
  const [chromeVisible, setChromeVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onClose = close?.onClose;
  // With the window out of sight the clock stands still, and a movie would talk on by itself.
  const hidden = useHidden();
  const running = playing && !hidden;

  useLoudness(movies.shown, timeline, at, hushed);
  const over = ended && !keeping;
  const moment: Moment = {
    round,
    // Told once, or from one opening to the next: the last note rings on after the last picture.
    at: keeping ? t - round * roundLength(timeline.duration) : at,
    clock: hidden || hushed ? 'stands' : waiting ? 'waits' : playing || over ? 'goes' : 'stands',
    over,
    asOf,
  };
  useSoundClock(sounds, soundFor, onSoundFail, moment);
  useSmall(played, begun, moment);
  // Nothing of it is heard while somebody talks, and what is heard may be another show afterwards.
  const { leave: silence } = sounds;
  // biome-ignore lint/correctness/useExhaustiveDependencies: these two are what it is for.
  useLayoutEffect(silence, [timeline, hushed]);
  useAwake(playing || keeping, stayAwake);
  useEffect(() => onPlayback?.(playback), [onPlayback, playback]);

  const showChrome = useCallback(() => {
    setChromeVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChromeVisible(false), 2200);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    if (keeping || asked) return;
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
  }, [keeping, asked, onClose, showChrome, toggle, restart, ended]);

  const keepOn = () => {
    keepPlaying?.takeScreen();
    setKeeping(true);
    setChromeVisible(false);
    // From the end, the light goes down on the last picture at once; from anywhere else it plays on.
    if (ended) playFrom(timeline.duration + REST.still);
    else play();
  };
  const stop = () => {
    sounds.leave();
    setKeeping(false);
    // Where there is a table to go back to, that happens now; a page stands on its opening again.
    seek(0);
    keepPlaying?.onStop();
  };
  const { holding } = useKeepPlaying(keeping, playing, keepPlaying ?? NOBODY, {
    play,
    pause,
    stop,
  });

  const chromeOn = keeping ? !playing && !holding : !hushed && (chromeVisible || ended || !playing);
  const root = [
    'player',
    className,
    keeping ? 'player--keeping' : '',
    keeping && playing ? 'player--alone' : '',
  ];
  return (
    <div
      className={root.filter(Boolean).join(' ')}
      onPointerMove={keeping ? undefined : showChrome}
      data-t={t.toFixed(3)}
      data-round={keeping ? round : undefined}
      data-duration={timeline.duration.toFixed(3)}
      data-waiting={waiting ? 'true' : undefined}
    >
      {begun ? (
        <KeepsakeView
          played={played}
          t={at}
          dark={dark}
          running={running}
          light={light}
          srcFor={srcFor}
          fetchFor={fetchFor}
          movieFor={movies.movieIn(round)}
          onMovieFail={onMovieFail}
          onMovieElement={movies.onMovieElement}
          mediaVersion={mediaVersion}
        />
      ) : (
        <p className="player-moment">One moment…</p>
      )}
      {keeping ? (
        <>
          <div className={chromeOn ? 'player-chrome player-chrome--on' : 'player-chrome'}>
            {/* Out of reach of a bumped key while nothing is asked of anybody. */}
            <button type="button" className="player-button" inert={!chromeOn} onClick={stop}>
              Stop
            </button>
            <button type="button" className="player-button" inert={!chromeOn} onClick={play}>
              Play
            </button>
          </div>
          <HoldToStop holding={holding} lingers={playing} />
        </>
      ) : (
        <div
          className={chromeOn ? 'player-chrome player-chrome--on' : 'player-chrome'}
          inert={hushed}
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
          {/* A keepsake just opened from its folder asks one thing only: Play. */}
          {keepPlaying && t > 0 ? (
            <button type="button" className="player-button" onClick={keepOn}>
              Keep playing
            </button>
          ) : null}
          {talk && !talk.slip ? (
            <button type="button" className="player-button" onClick={talk.onPress}>
              {talk.label}
            </button>
          ) : null}
        </div>
      )}
      {keeping ? null : talk?.slip}
    </div>
  );
}

/** After no more than a tap on Esc the words stay this long, to be read. */
const READ_MS = 1500;

/**
 * While Esc is held: that it is working, and how long there is still to go. Paused it goes as soon as Esc
 * is let go of: the buttons come back in its place.
 */
function HoldToStop({ holding, lingers }: { holding: boolean; lingers: boolean }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (holding || !lingers) {
      setShown(holding);
      return;
    }
    const id = setTimeout(() => setShown(false), READ_MS);
    return () => clearTimeout(id);
  }, [holding, lingers]);
  const on = shown ? 'player-chrome--on' : '';
  const held = holding ? 'player-hold--held' : '';
  return (
    <div
      className={`player-chrome player-hold ${on} ${held}`}
      aria-hidden={!shown}
      style={{ ['--hold' as string]: `${HOLD_ESC_SEC}s` }}
    >
      <div className="player-button">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7.5" />
          <circle cx="10" cy="10" r="7.5" pathLength="1" className="player-ring" />
        </svg>
        Hold to stop
      </div>
    </div>
  );
}
