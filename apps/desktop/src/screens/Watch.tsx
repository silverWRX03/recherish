import type { GrowingUp, Heard, MovieWindow, Small } from '@recherish/engine';
import { type KeepPlaying, type Playback, Player, smallOf } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import type { Light } from '@recherish/table';
import { makingsOf, themeFor } from '@recherish/themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaCache } from '../app/media.ts';
import { stayAwakeOnPC } from '../app/onPC.ts';
import { keptOnPC } from '../app/storage.ts';
import { storyOf } from '../app/story.ts';
import { fillScreen } from '../app/wholeScreen.ts';
import { useOnlyHere } from '../ui/useOnlyHere.ts';
import { Shorten } from './Shorten.tsx';
import { useChanges } from './useChanges.ts';
import { useSmooth } from './useSmooth.ts';
import { useVoiceOver } from './useVoiceOver.tsx';

declare global {
  interface Window {
    /** Development only: lets browser tests hold Watch at an exact moment. */
    __recherishWatch?: {
      duration: number;
      /** When somebody grows up in seconds. */
      growing: GrowingUp | null;
      seek: (t: number) => void;
      /** The look being played. */
      look: string;
      /** The middle of every hold, and the print it is on (if any). */
      holds: {
        t: number;
        start: number;
        dur: number;
        nodeId: string | null;
        chapter: number;
        flip: boolean;
      }[];
      /** When the camera arrives at each chapter. */
      chapterTimes: number[];
      /** When each home movie plays, which part of it, and the print it is on. */
      movies: MovieWindow[];
      /** The things with photos inside: when the camera comes up to one, rests on each, and is out again. */
      nests: { name: string; from: number; holds: number[]; to: number }[];
      /** All that is heard, when and how loud. */
      sounds: Heard[];
      /** The small sounds under it. */
      small: Small[];
      /** Plays on from wherever it is held. */
      play: () => void;
      /** Runs the clock this many times as fast: an evening of rounds in a minute. */
      hurry: (times: number) => void;
      /** Where the story is at this very moment, between two pictures, as its sounds reckon. */
      now: () => number;
    };
  }
}

/** Windows itself is asked to stay awake; a browser has its own way. */
const stayAwake = keptOnPC
  ? (on: boolean) => void stayAwakeOnPC(on).catch(() => undefined)
  : undefined;

/**
 * Watch plays the keepsake, not the table (Decided #19): the box laid out afresh by its look, in
 * the same player the keepsake folder will use. Tidying the table never changes what plays here.
 */
/** For the tests: each thing with photos inside, or page with little ones, and when the camera is there. */
function nestsOf({ keepsake, timeline }: ReturnType<typeof storyOf>) {
  const rests = timeline.segments.filter((s) => s.kind === 'hold');
  const pages = keepsake.pages?.map(({ photos }) => ({ name: 'page', kind: 'page', photos }));
  return (keepsake.line?.nests ?? pages ?? []).map((nest) => {
    const at = nest.photos.map((id) => rests.findIndex((s) => s.nodeId === id));
    const out = rests[(at[at.length - 1] as number) + 1];
    return {
      name: nest.name ?? nest.kind,
      from: rests[(at[0] as number) - 1]?.start ?? 0,
      holds: at.map((i) => rests[i]?.start ?? 0),
      to: out ? out.start + out.dur : 0,
    };
  });
}

export function Watch({
  project,
  media,
  light,
  keep,
  onClose: closed,
}: {
  project: Project;
  media: MediaCache;
  light: Light;
  /** It keeps playing from the start, and has the screen for that already. */
  keep: boolean;
  onClose: () => void;
}) {
  // The table lies under it, buttons and all: nobody is to press them unseen.
  const only = useOnlyHere<HTMLDivElement>();
  const theme = themeFor(project.theme.themeId);
  const played = useMemo(() => storyOf(project), [project]);
  const { timeline } = played;
  const { changes, shortening } = useChanges(project, played);
  const [mediaVersion, setMediaVersion] = useState(media.version);
  const { talk, onPlayback: tellVoices, end } = useVoiceOver(project.projectId, timeline);
  // What is being said goes into the box first.
  const onClose = useCallback(() => void end().then(closed), [end, closed]);
  const seek = useRef<(t: number) => void>(() => undefined);
  const playOn = useRef<() => void>(() => undefined);
  const hurry = useRef<(times: number) => void>(() => undefined);
  const now = useRef<() => number>(() => 0);

  useEffect(() => media.subscribe(() => setMediaVersion(media.version)), [media]);
  useEffect(() => media.readyMovies(timeline.movies.map((m) => m.nodeId)), [media, timeline]);

  // In a browser, Esc gives the screen back before any key reaches the page: that means back to the
  // table too. Not when it keeps playing: it goes on in the window, and the next press fills the screen.
  const keeping = useRef(keep);
  const { idleReturnSeconds } = project.partyMode;
  const keepPlaying = useMemo(
    (): KeepPlaying => ({
      fromStart: keep,
      idleSeconds: idleReturnSeconds,
      takeScreen: () => {
        keeping.current = true;
        void fillScreen(true);
      },
      onStop: onClose,
    }),
    [keep, idleReturnSeconds, onClose],
  );
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && !keeping.current) onClose();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [onClose]);

  const inside = useMemo(() => nestsOf(played), [played]);
  const countAlong = useSmooth(played, inside, {
    seconds: Math.round(timeline.duration),
    prints: played.keepsake.project.nodes.length,
    movies: timeline.movies.length,
    look: theme.id,
    made: makingsOf(project).map((q) => q.now),
  });
  const onPlayback = useCallback(
    (p: Playback) => {
      tellVoices(p);
      countAlong(p);
      seek.current = p.seek;
      playOn.current = p.play;
      hurry.current = p.hurry;
      const goes = p.playing && !p.waiting;
      now.current = () => p.t + (goes ? (performance.now() - p.asOf) / 1000 : 0);
    },
    [tellVoices, countAlong],
  );

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__recherishWatch = {
      duration: timeline.duration,
      look: theme.id,
      holds: timeline.segments.flatMap((s) =>
        s.kind === 'hold'
          ? [
              {
                t: s.start + s.dur / 2,
                start: s.start,
                dur: s.dur,
                nodeId: s.nodeId ?? null,
                chapter: s.chapter,
                flip: s.flip,
              },
            ]
          : [],
      ),
      chapterTimes: [...timeline.chapterTimes],
      movies: [...timeline.movies],
      nests: nestsOf(played),
      sounds: [...timeline.sounds],
      small: smallOf(played.keepsake, timeline),
      growing: timeline.growing?.when ?? null,
      seek: (t) => seek.current(t),
      play: () => playOn.current(),
      hurry: (times) => hurry.current(times),
      now: () => now.current(),
    };
    return () => {
      delete window.__recherishWatch;
    };
  }, [played, timeline, theme.id]);

  return (
    <div ref={only} className="watch-only">
      <Player
        className="watch"
        played={played}
        light={light}
        srcFor={media.srcFor}
        fetchFor={media.fetchFor}
        movieFor={media.movieFor}
        onMovieFail={media.movieFailed}
        soundFor={media.soundFor}
        onSoundFail={media.soundFailed}
        mediaVersion={mediaVersion}
        close={{ label: 'Back to the table', onClose }}
        keepPlaying={keepPlaying}
        stayAwake={stayAwake}
        talk={talk}
        changes={changes}
        sheet={
          shortening ? (
            <Shorten
              project={project}
              media={media}
              node={shortening.node}
              partSec={theme.motion.moviePart}
              onDone={shortening.onDone}
            />
          ) : null
        }
        onPlayback={onPlayback}
      />
    </div>
  );
}
