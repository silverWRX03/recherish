import { compile, STAGE, type Timeline } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import type { WorldSpec } from '@recherish/table';
import { type Keepsake, type Letters, layoutKeepsake, type Theme } from '@recherish/themes';

export interface Played {
  keepsake: Keepsake;
  timeline: Timeline;
}

/** The box laid out in its theme's world, and the timeline that plays it. Pure: same in, same out. */
export function prepare(project: Project, theme: Theme, letters?: Letters): Played {
  return play(layoutKeepsake(project, theme, letters ? { letters } : {}));
}

/** The timeline of a keepsake already laid out: in the app, or read back from a keepsake folder. */
export function play(keepsake: Keepsake): Played {
  const timeline = compile(keepsake.project, STAGE, {
    maxTiltDeg: keepsake.theme.world.lean,
    ...(keepsake.bounds ? { bounds: keepsake.bounds } : {}),
    stopChapters: keepsake.stopChapters,
    // In soft light the light goes down over the ending, whichever ending the story has.
    lightAtEveryEnding: keepsake.theme.world.light === 'soft',
  });
  return { keepsake, timeline };
}

/** The table's drawing of a theme's world. */
export function worldOf(theme: Theme): WorldSpec {
  return {
    surface: theme.world.surface,
    maxTiltDeg: theme.world.lean,
    confetti: theme.world.confetti,
    grain: theme.world.grain,
    light: theme.world.light,
  };
}
