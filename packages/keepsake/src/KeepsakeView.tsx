import { placements as placeAll, STAGE, seekTo } from '@recherish/engine';
import { type Light, Table } from '@recherish/table';
import { useMemo } from 'react';
import { Burst } from './Burst.tsx';
import { type Played, worldOf } from './keepsake.ts';
import { LineShow } from './show/LineShow.tsx';
import './keepsake.css';

export interface KeepsakeViewProps {
  played: Played;
  /** The moment to show, in seconds. */
  t: number;
  /** The clock is running: a home movie whose part is on plays, with its sound. */
  running?: boolean;
  light: Light;
  /** Returns the best photo URL already loaded for a wanted size; asks for the rest. */
  srcFor: (assetId: string, longEdgePx: number) => string | undefined;
  /** A home movie's file: its URL, undefined while on its way, or null when it can't be had. */
  movieFor?: ((assetId: string) => string | null | undefined) | undefined;
  /** Hands out each movie's element while it is shown, so the clock can wait for it. */
  onMovieElement?: ((nodeId: string, el: HTMLVideoElement | null) => void) | undefined;
  /** Bumps when new photo URLs become available. */
  mediaVersion: number;
}

/** One moment of the keepsake, drawn from seekTo(t) alone (invariant 1). */
export function KeepsakeView(props: KeepsakeViewProps) {
  return props.played.keepsake.line ? <LineShow {...props} /> : <TableShow {...props} />;
}

/** The keepsake as its look lays it out, on the table's own drawing. */
function TableShow({
  played,
  t,
  running = false,
  light,
  srcFor,
  movieFor,
  onMovieElement,
  mediaVersion,
}: KeepsakeViewProps) {
  const { keepsake, timeline } = played;
  const theme = keepsake.theme;
  const placements = useMemo(() => placeAll(keepsake.project), [keepsake.project]);
  const world = useMemo(() => worldOf(theme), [theme]);
  const frame = seekTo(timeline, t);
  return (
    <div className="keepsake" data-look={theme.id} data-chapter={frame.chapter}>
      <Table
        project={keepsake.project}
        placements={placements}
        camera={frame.camera}
        mode="watch"
        light={light}
        world={world}
        corners={theme.prints.corners}
        words={keepsake.words}
        stage={STAGE}
        frameNodes={frame.nodes}
        frameMovies={frame.movies}
        running={running}
        horizon={frame.light}
        srcFor={srcFor}
        {...(movieFor ? { movieFor } : {})}
        {...(onMovieElement ? { onMovieElement } : {})}
        mediaVersion={mediaVersion}
      />
      {theme.motion.chapterTurn === 'confetti' ? (
        <Burst timeline={timeline} t={frame.t} seed={keepsake.project.seed} />
      ) : null}
    </div>
  );
}
