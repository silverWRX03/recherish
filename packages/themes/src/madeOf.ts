/** What a keepsake is made of: cut paper, or clay, or watercolor (Decided #43). */

export const MATERIALS_BESIDE_PAPER = ['clay', 'watercolor'] as const;
export type MadeOf = (typeof MATERIALS_BESIDE_PAPER)[number];

/**
 * The favorites that can be made of something else than paper. Three to begin with: the others follow once the owner
 * has watched these (`docs/phases/phase-more-favorites.md`, step 8). A look's own line is never among them: a
 * balloon, a gold thread and a map are made of something already.
 */
const THESE: ReadonlySet<string> = new Set(['soccer', 'dance', 'guitar']);

/** Whether all that draws in a story can be made of clay or watercolor. */
export const canBeMade = (ids: readonly string[]): boolean =>
  ids.length > 0 && ids.every((id) => THESE.has(id));

/** What a story is made of; nothing for paper, and for whatever this app doesn't know. */
export function madeFrom(ids: readonly string[], wanted: string | undefined): MadeOf | undefined {
  const made = MATERIALS_BESIDE_PAPER.find((m) => m === wanted);
  return made && canBeMade(ids) ? made : undefined;
}
