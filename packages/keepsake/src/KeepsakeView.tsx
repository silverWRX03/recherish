import { placements as placeAll, STAGE, seekTo } from '@recherish/engine';
import { type Light, Table } from '@recherish/table';
import { useMemo } from 'react';
import { Burst } from './Burst.tsx';
import { type Played, worldOf } from './keepsake.ts';
import './keepsake.css';

export interface KeepsakeViewProps {
  played: Played;
  /** The moment to show, in seconds. */
  t: number;
  light: Light;
  /** Returns the best photo URL already loaded for a wanted size; asks for the rest. */
  srcFor: (assetId: string, longEdgePx: number) => string | undefined;
  /** Bumps when new photo URLs become available. */
  mediaVersion: number;
}

/** One moment of the keepsake, drawn from seekTo(t) alone (invariant 1). */
export function KeepsakeView({ played, t, light, srcFor, mediaVersion }: KeepsakeViewProps) {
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
        horizon={frame.light}
        srcFor={srcFor}
        mediaVersion={mediaVersion}
      />
      {theme.motion.chapterTurn === 'confetti' ? (
        <Burst timeline={timeline} t={frame.t} seed={keepsake.project.seed} />
      ) : null}
    </div>
  );
}
