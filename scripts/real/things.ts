/** The things that are made from a sheet's own drawings: what each piece of them is of, and how each is seen. */
import type { Of } from './stuffs.ts';

export interface Look {
  /** What its pieces are of, over what the favorite says. */
  of?: Of;
  /** Dots for each of the drawing's own units. */
  dots?: number;
  /** It stands in front of us, and throws no shadow on what is behind it. */
  stands?: boolean;
  /** It is above the ground, as a pick or a brush is, and the app throws its shadow. */
  floats?: boolean;
  /** How many ways it is seen, for one that points along the line. */
  views?: number;
  /** Room round it for its shadow, in the drawing's units. */
  room?: number;
  rays?: number;
  calm?: number;
  bright?: number;
}
export interface Things extends Look {
  /** Where they are, which is what is mirrored in them. */
  place: 'stage' | 'room' | 'day';
  of: Of;
  /** For each drawing, by its name; `run*` is for all that begin so. The last that fits counts. */
  pictures?: Record<string, Look>;
}

export const lookOf = (things: Things, name: string): Look & { place: Things['place']; of: Of } => {
  const { pictures = {}, ...all } = things;
  let look: Look = {};
  for (const [key, own] of Object.entries(pictures))
    if (key === name || (key.endsWith('*') && name.startsWith(key.slice(0, -1))))
      look = { ...look, ...own, of: { ...look.of, ...own.of } };
  return { ...all, ...look, of: { ...all.of, ...look.of } };
};
