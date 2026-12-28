/** The story a box tells: what Watch plays, and what a saved keepsake holds. One place, so they agree. */
import { type Played, play, prepare } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { themeFor } from '@recherish/themes';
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

/** Which of its songs a story has room for: `told` is the same story, to whatever songs. */
export function songsWithRoom(project: Project, told: Played): Set<string> {
  const { sounds } = play({ ...told.keepsake, songs: songsOf(project) }).timeline;
  return new Set(sounds.flatMap((s) => (s.kind === 'song' ? [s.source] : [])));
}
