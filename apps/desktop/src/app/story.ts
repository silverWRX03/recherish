/** The story a box tells: what Watch plays, and what a saved keepsake holds. One place, so they agree. */
import { fitSongs, stretchesOf, type Timeline } from '@recherish/engine';
import { type Played, prepare } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { NO_MUSIC, themeFor } from '@recherish/themes';
import { lettersFor } from './letters.ts';
import { songsOf } from './songs.ts';

export function storyOf(project: Project): Played {
  const spelled = project.reveal.kind === 'name';
  return prepare(
    project,
    themeFor(project.theme.themeId),
    spelled ? lettersFor(project) : undefined,
    songsOf(project),
  );
}

/** A story before any music: how long it is and where its parts turn doesn't hang on its songs. */
export const untold = (project: Project): Timeline =>
  storyOf({ ...project, theme: { ...project.theme, music: NO_MUSIC } }).timeline;

/** Which of its songs a story has room for. */
export function songsWithRoom(project: Project, story: Timeline): Set<string> {
  const placed = fitSongs(stretchesOf(project, story), songsOf(project), story.duration);
  return new Set(placed.map((p) => p.song));
}
