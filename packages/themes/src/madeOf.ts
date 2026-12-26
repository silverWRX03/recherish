/** What a keepsake is made of: cut paper, or clay, or watercolor (Decided #43). */

export const MATERIALS_BESIDE_PAPER = ['clay', 'watercolor'] as const;
export type MadeOf = (typeof MATERIALS_BESIDE_PAPER)[number];

/** A look's own line (`themes/<look>/line.json`): a balloon, a gold thread and a map are made of something already. */
const ofALook = (id: string) => id.endsWith('-line');

/** Whether all that draws in a story can be made of clay or watercolor: every favorite can. */
export const canBeMade = (ids: readonly string[]): boolean =>
  ids.length > 0 && ids.every((id) => id !== '' && !ofALook(id));

/** What a story is made of; nothing for paper, and for whatever this app doesn't know. */
export function madeFrom(ids: readonly string[], wanted: string | undefined): MadeOf | undefined {
  const made = MATERIALS_BESIDE_PAPER.find((m) => m === wanted);
  return made && canBeMade(ids) ? made : undefined;
}
