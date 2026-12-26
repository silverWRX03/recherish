/** What a keepsake is made of: cut paper, or clay, or watercolor (Decided #43), or the real thing (Decided #45). */
import type { Favorite } from './favorite.ts';

export const MATERIALS_BESIDE_PAPER = ['clay', 'watercolor', 'real'] as const;
export type MadeOf = (typeof MATERIALS_BESIDE_PAPER)[number];

/** A look's own line (`themes/<look>/line.json`): a balloon, a gold thread and a map are made of something already. */
const ofALook = (id: string) => id.endsWith('-line');

/** Whether all that draws in a story can be made of clay or watercolor: every favorite can. */
export const canBeMade = (ids: readonly string[]): boolean =>
  ids.length > 0 && ids.every((id) => id !== '' && !ofALook(id));

/** Real has to be made for each favorite, so only a story where all of them have it can be. */
export const canBeReal = (all: readonly (Pick<Favorite, 'real'> | undefined)[]): boolean =>
  all.length > 0 && all.every((f) => f?.real !== undefined);

/** What a story is made of; nothing for paper, and for whatever this app doesn't know. */
export function madeFrom(
  all: readonly (Pick<Favorite, 'id' | 'real'> | undefined)[],
  wanted: string | undefined,
): MadeOf | undefined {
  const made = MATERIALS_BESIDE_PAPER.find((m) => m === wanted);
  if (!made || !canBeMade(all.map((f) => f?.id ?? ''))) return undefined;
  return made === 'real' && !canBeReal(all) ? undefined : made;
}
