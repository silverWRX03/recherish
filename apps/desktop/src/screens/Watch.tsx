import { compile, placements as placeAll, STAGE, seekTo, storyOnly } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { type Light, Table } from '@recherish/table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaCache } from '../app/media.ts';

declare global {
  interface Window {
    /** Development only: lets browser tests hold Watch at an exact moment. */
    __recherishWatch?: { duration: number; seek: (t: number) => void };
  }
}

/**
 * Watch: the screen clock only feeds `t` into seekTo; the picture comes from the engine alone, so
 * the TV video (Phase 4) will show exactly the same frames.
 */
export function Watch({
  project: whole,
  media,
  light,
  onClose,
}: {
  project: Project;
  media: MediaCache;
  light: Light;
  onClose: () => void;
}) {
  const project = useMemo(() => storyOnly(whole), [whole]);
  const timeline = useMemo(() => compile(project, STAGE), [project]);
  const placements = useMemo(() => placeAll(project), [project]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [mediaVersion, setMediaVersion] = useState(media.version);
  const clock = useRef({ startedAt: 0, from: 0 });
  /** Read inside the frame loop, so a pause takes effect before the next frame, not after. */
  const running = useRef(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => media.subscribe(() => setMediaVersion(media.version)), [media]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `t` is read once when play starts; with it the clock would restart every frame.
  useEffect(() => {
    running.current = playing;
    if (!playing) return;
    clock.current = { startedAt: performance.now(), from: t };
    let raf = 0;
    const tick = (now: number) => {
      if (!running.current) return;
      const next = clock.current.from + (now - clock.current.startedAt) / 1000;
      setT(Math.min(next, timeline.duration));
      if (next < timeline.duration) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, timeline]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__recherishWatch = {
      duration: timeline.duration,
      seek: (time: number) => {
        running.current = false;
        setPlaying(false);
        setT(time);
      },
    };
    return () => {
      delete window.__recherishWatch;
    };
  }, [timeline]);

  const showChrome = useCallback(() => {
    setChromeVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChromeVisible(false), 2200);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ') {
        e.preventDefault();
        if (t >= timeline.duration) setT(0);
        setPlaying((p) => !p);
        showChrome();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showChrome, t, timeline.duration]);

  const frame = seekTo(timeline, t);
  const ended = frame.ended;

  return (
    <div
      className="watch"
      onPointerMove={showChrome}
      data-t={t.toFixed(3)}
      data-duration={timeline.duration.toFixed(3)}
    >
      <Table
        project={project}
        placements={placements}
        camera={frame.camera}
        mode="watch"
        light={light}
        stage={STAGE}
        frameNodes={frame.nodes}
        horizon={frame.light}
        srcFor={media.srcFor}
        mediaVersion={mediaVersion}
      />
      <div
        className={`watch-chrome ${chromeVisible || ended || !playing ? 'watch-chrome--on' : ''}`}
      >
        <button type="button" className="button button--on-photo" onClick={onClose}>
          Back to the table
        </button>
        {ended ? (
          <button
            type="button"
            className="button button--on-photo"
            onClick={() => {
              setT(0);
              setPlaying(true);
            }}
          >
            Watch again
          </button>
        ) : (
          <button
            type="button"
            className="button button--on-photo"
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>
    </div>
  );
}
