/**
 * What a keepsake is made of: cut paper, or clay, or watercolor (Decided #43), or the real thing (Decided #45). Each
 * thing they love can be made of something else (Decided #48).
 */
import type { Favorite } from './favorite.ts';

export const MATERIALS_BESIDE_PAPER = ['clay', 'watercolor', 'real'] as const;
export type MadeOf = (typeof MATERIALS_BESIDE_PAPER)[number];

/** A look's own line (`themes/<look>/line.json`): a balloon, a gold thread and a map are made of something already. */
export const ofALook = (id: string): boolean => id.endsWith('-line');

/** Whether what draws in a story can be made of something else than paper: every favorite can. */
export const canBeMade = (ids: readonly string[]): boolean =>
  ids.length > 0 && ids.every((id) => id !== '' && !ofALook(id));

/** What one favorite can be made of beside paper. Real has to be made for each, so only one that has it can be. */
export const canBe = (fav: Pick<Favorite, 'real'>): readonly MadeOf[] =>
  MATERIALS_BESIDE_PAPER.filter((m) => m !== 'real' || fav.real !== undefined);

/** What the box says: for everything they love, and for one of them by its id. */
export interface Wanted {
  madeOf?: string | undefined;
  madeFor?: Readonly<Record<string, string>> | undefined;
}

/** What each favorite in a story is made of, by its id; none for paper, and for whatever this app doesn't know. */
export function madeFrom(
  all: readonly (Pick<Favorite, 'id' | 'real'> | undefined)[],
  { madeOf, madeFor }: Wanted,
): Readonly<Record<string, MadeOf>> {
  if (!canBeMade(all.map((f) => f?.id ?? ''))) return {};
  return Object.fromEntries(
    all.flatMap((fav) => {
      const made = fav && canBe(fav).find((m) => m === (madeFor?.[fav.id] ?? madeOf));
      return made ? [[fav.id, made]] : [];
    }),
  );
}
