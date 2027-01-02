/**
 * What the keepsake is made of, in three levels, each inside the one before (Decided #61): the reason for it, the
 * theme all of it has, and the activities, each in a stage of their life. A stage without one keeps the theme.
 */
import type { Chapter, Dress, Occasion, Project } from '@recherish/schema';
import { FAVORITES, type Favorite, favoritesOf } from '@recherish/themes';

export const REASONS: readonly { id: Occasion; label: string }[] = [
  { id: 'graduation', label: 'Graduation' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'retirement', label: 'Retirement' },
  { id: 'memorial', label: 'Memorial' },
  { id: 'family_trip', label: 'Family trip' },
  { id: 'custom', label: 'Something else' },
];

const known = (id: string | undefined) => FAVORITES.find((f) => f.id === id);

/** The stages of their life, in order. */
export const stagesOf = ({ chapters }: Pick<Project, 'chapters'>): Chapter[] =>
  [...chapters].sort((a, b) => a.order - b.order);

/** The activity in a stage; none where the theme has it. An older box may have one for the whole life. */
export const activityId = (project: Project, stage: Chapter): string | undefined =>
  (known(stage.favoriteId) ?? known(project.theme.favoriteId))?.id;

/** The same, in the colors it has there. */
export const activityIn = (project: Project, stage: Chapter): Favorite | undefined =>
  activityId(project, stage) ? favoritesOf(project)?.(stage) : undefined;

/** Every activity there is in this box, each once, in the order of their life. */
export function activitiesIn(project: Project): Favorite[] {
  const ids = stagesOf(project).map((c) => activityId(project, c));
  return [...new Set(ids)].flatMap((id) => known(id) ?? []);
}

/** The stages with this activity. */
export const stagesWith = (project: Project, id: string): Chapter[] =>
  stagesOf(project).filter((c) => activityId(project, c) === id);

/** What is for the whole life is said of each stage from here on, so that one of them can be changed alone. */
function toEachStage(draft: Project): void {
  const { favoriteId, ...theme } = draft.theme;
  if (!favoriteId || !draft.chapters.length) return;
  for (const c of draft.chapters) c.favoriteId ??= favoriteId;
  draft.theme = theme;
}

const stage = (draft: Project, id: string) => draft.chapters.find((c) => c.id === id);

/**
 * Puts an activity into a stage, in the place of what was there. It comes in the colors it has elsewhere: in the
 * stage it was told from, else in the nearest before it.
 */
export function putIn(draft: Project, stageId: string, id: string, like?: string): void {
  toEachStage(draft);
  const to = stage(draft, stageId);
  if (!to || to.favoriteId === id) return;
  const others = stagesWith(draft, id);
  const from = others.find((c) => c.id === like) ?? others.filter((c) => c.order < to.order).at(-1);
  to.favoriteId = id;
  if (from?.colors) to.colors = [...from.colors];
  else delete to.colors;
}

/** The stage keeps the theme again. */
export function takeOut(draft: Project, stageId: string): void {
  toEachStage(draft);
  const from = stage(draft, stageId);
  if (!from) return;
  delete from.favoriteId;
  delete from.colors;
}

type Colors = [string, string];

/** An activity's colors: in this stage alone where it has its own there, else wherever it has none of its own. */
export function giveColors(draft: Project, stageId: string, colors: Colors): void {
  const at = stage(draft, stageId);
  const id = at && activityId(draft, at);
  if (!at || !id) return;
  if (at.colors) at.colors = colors;
  else dressUp(draft, (d) => ({ ...d, teams: { ...d.teams, [id]: colors } }));
}

/** From now on these colors are for this stage only: another school, another team. */
export function colorsHereOnly(draft: Project, stageId: string, colors: Colors): void {
  toEachStage(draft);
  const at = stage(draft, stageId);
  if (at) at.colors = colors;
}

/** The colors it has in this stage, in every other stage with it too. */
export function colorsEverywhere(draft: Project, stageId: string, colors: Colors): void {
  const at = stage(draft, stageId);
  const id = at && activityId(draft, at);
  if (!id) return;
  for (const c of stagesWith(draft, id)) delete c.colors;
  dressUp(draft, (d) => ({ ...d, teams: { ...d.teams, [id]: colors } }));
}

/** How whoever is drawn looks, and the colors of each team. What is left empty isn't kept in the box. */
export function dressUp(draft: Project, change: (dress: Dress) => Dress): void {
  const { dress, ...theme } = draft.theme;
  const next = filledIn(change({ ...dress }));
  draft.theme = Object.keys(next).length ? { ...theme, dress: next } : theme;
}

function filledIn(dress: Dress): Dress {
  const full = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined);
  return Object.fromEntries(
    full(dress)
      .map(([k, v]) => [k, v && typeof v === 'object' ? Object.fromEntries(full(v)) : v] as const)
      .filter(([, v]) => typeof v !== 'object' || Object.keys(v).length > 0),
  );
}

/** The third level in a few words, for the line at the table. */
export function activitiesSaid(names: readonly string[]): string {
  if (!names.length) return 'No activities';
  const more = names.length - 2;
  return names.slice(0, 2).join(', ') + (more > 0 ? ` and ${more} more` : '');
}
