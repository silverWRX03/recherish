import { placements as placeAll, STAGE, seekTo } from '@recherish/engine';
import { type Light, type MovieFile, type OnMovieElement, Table } from '@recherish/table';
import { useMemo } from 'react';
import { Burst } from './Burst.tsx';
import { type Played, worldOf } from './keepsake.ts';
import { LineShow } from './show/LineShow.tsx';
import { builtForLooking, comingAt } from './show/steps.ts';
import { type FetchFor, type SrcFor, useLastView } from './useLastView.ts';
import './keepsake.css';

export interface KeepsakeViewProps {
  played: Played;
  /** The moment to show, in seconds. */
  t: number;
  /** How far a round has closed at its end, 0..1: the picture goes dark, or the look closes it its own way. */
  dark?: number;
  /** The clock is running: a home movie whose part is on plays, with its sound. */
  running?: boolean;
  light: Light;
  /** Returns the best photo URL already loaded for a wanted size; asks for the rest. */
  srcFor: SrcFor;
  /** Brings a photo before a print asks for it, where the best one here may be a smaller one. */
  fetchFor?: FetchFor | undefined;
  /** A home movie's file: undefined while on its way, or null when it can't be had. */
  /** `nodeId` says which print asks: a movie may have a print for each of two scenes. */
  movieFor?: ((assetId: string, nodeId?: string) => MovieFile | null | undefined) | undefined;
  /** The window couldn't play the file it was given for a movie. */
  onMovieFail?: ((assetId: string, nodeId?: string) => void) | undefined;
  /** Hands out each movie's element while it is shown, so the clock can wait for it. */
  onMovieElement?: OnMovieElement | undefined;
  /** Bumps when new photo URLs become available. */
  mediaVersion: number;
}

/** One moment of the keepsake, drawn from seekTo(t) alone (invariant 1). */
export function KeepsakeView(props: KeepsakeViewProps) {
  const { dark = 0, played } = props;
  useLastView(played, props.t, props.running ?? false, props.srcFor, props.fetchFor);
  if (closesItself(played.keepsake)) return <LineShow {...props} />;
  return (
    <>
      {played.keepsake.line ? <LineShow {...props} /> : <TableShow {...props} />}
      {dark > 0 ? <div className="player-dark" style={{ opacity: dark }} /> : null}
    </>
  );
}

/** Whether the look has something of its own between two rounds, instead of the dark. */
const closesItself = ({ line, theme }: Played['keepsake']): boolean =>
  line !== undefined && theme.motion.ending === 'lights-down';

/** The keepsake as its look lays it out, on the table's own drawing. */
function TableShow({
  played,
  t,
  running = false,
  light,
  srcFor,
  movieFor,
  onMovieFail,
  onMovieElement,
  mediaVersion,
}: KeepsakeViewProps) {
  const { keepsake, timeline } = played;
  const theme = keepsake.theme;
  const placements = useMemo(() => placeAll(keepsake.project), [keepsake.project]);
  const world = useMemo(() => worldOf(theme), [theme]);
  const frame = seekTo(timeline, t);
  const lookedAt = useMemo(() => builtForLooking(timeline), [timeline]);
  const coming = comingAt(timeline, t);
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
        hands={keepsake.hands}
        aged={keepsake.aged}
        {...(keepsake.pages ? { pages: keepsake.pages } : {})}
        flowers={keepsake.flowers}
        day={
          theme.world.daylight && keepsake.bounds
            ? { gone: t / timeline.duration, t, lasts: timeline.duration, wall: keepsake.bounds }
            : undefined
        }
        stage={STAGE}
        frameNodes={frame.nodes}
        builtFor={(id) =>
          id === coming || (frame.nodes[id]?.lift ?? 0) > 0 ? lookedAt.get(id) : undefined
        }
        frameMovies={frame.movies}
        running={running}
        horizon={frame.light}
        srcFor={srcFor}
        {...(movieFor ? { movieFor } : {})}
        onMovieFail={onMovieFail}
        {...(onMovieElement ? { onMovieElement } : {})}
        mediaVersion={mediaVersion}
      />
      {theme.motion.chapterTurn === 'confetti' ? (
        <Burst timeline={timeline} t={frame.t} seed={keepsake.project.seed} />
      ) : null}
    </div>
  );
}
