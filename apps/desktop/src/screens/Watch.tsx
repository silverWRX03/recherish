import type { MovieWindow } from '@recherish/engine';
import { type Playback, Player, prepare } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import type { Light } from '@recherish/table';
import { themeFor } from '@recherish/themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lettersFor } from '../app/letters.ts';
import type { MediaCache } from '../app/media.ts';

declare global {
  interface Window {
    /** Development only: lets browser tests hold Watch at an exact moment. */
    __recherishWatch?: {
      duration: number;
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
      /** Plays on from wherever it is held. */
      play: () => void;
    };
  }
}

/**
 * Watch plays the keepsake, not the table (Decided #19): the box laid out afresh by its look, in
 * the same player the keepsake folder will use. Tidying the table never changes what plays here.
 */
export function Watch({
  project,
  media,
  light,
  onClose,
}: {
  project: Project;
  media: MediaCache;
  light: Light;
  onClose: () => void;
}) {
  const theme = themeFor(project.theme.themeId);
  const played = useMemo(
    () => prepare(project, theme, project.reveal.kind === 'name' ? lettersFor(project) : undefined),
    [project, theme],
  );
  const { timeline } = played;
  const [mediaVersion, setMediaVersion] = useState(media.version);
  const seek = useRef<(t: number) => void>(() => undefined);
  const playOn = useRef<() => void>(() => undefined);

  useEffect(() => media.subscribe(() => setMediaVersion(media.version)), [media]);
  useEffect(() => media.readyMovies(timeline.movies.map((m) => m.assetId)), [media, timeline]);

  // Esc gives the screen back before any key reaches the page: that means back to the table too.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) onClose();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [onClose]);

  const onPlayback = useCallback((p: Playback) => {
    seek.current = p.seek;
    playOn.current = p.play;
  }, []);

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
      seek: (t) => seek.current(t),
      play: () => playOn.current(),
    };
    return () => {
      delete window.__recherishWatch;
    };
  }, [timeline, theme.id]);

  return (
    <Player
      className="watch"
      played={played}
      light={light}
      srcFor={media.srcFor}
      movieFor={media.movieFor}
      onMovieFail={media.movieFailed}
      mediaVersion={mediaVersion}
      close={{ label: 'Back to the table', onClose }}
      onPlayback={onPlayback}
    />
  );
}
