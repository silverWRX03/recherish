/** The things that are made from a sheet's own drawings: what each piece of them is of, and how each is seen. */
import type { Of } from './stuffs.ts';

export interface Look {
  /** What its pieces are of, over what the favorite says. */
  of?: Of;
  /** Where the drawing is, when it lies outside the box its sheet gives it. */
  box?: readonly [number, number, number, number];
  /** Dots for each of the drawing's own units. */
  dots?: number;
  /** It stands in front of us, and throws no shadow on what is behind it. */
  stands?: boolean;
  /** Shapes that are pieces of their own though they lie on their like: by their place in the drawing, from 0. */
  apart?: readonly number[];
  /** It is above the ground, as a pick or a brush is, and the app throws its shadow. */
  floats?: boolean;
  /** How many ways it is seen, for one that points along the line. */
  views?: number;
  /** Room round it for its shadow, in the drawing's units. */
  room?: number;
  rays?: number;
  calm?: number;
  bright?: number;
  /** The color of the floor they lie on, where it isn't the one of that place: clay, ice, a court. */
  floor?: string;
  /** How far the warmth of the hall is taken out of the light on them, from 0 to 1: in brown light silver is brass. */
  cool?: number;
}
export interface Things extends Look {
  /** Where they are, which is what is mirrored in them. */
  place: 'stage' | 'room' | 'day';
  of: Of;
  /**
   * For each drawing, by its name; `run*` is for all that begin so. The last that fits counts. `run1-male` is what is
   * said only of him, where a drawing is of both.
   */
  pictures?: Record<string, Look>;
}

export const lookOf = (
  things: Things,
  name: string,
  him = false,
): Look & { place: Things['place']; of: Of } => {
  const { pictures = {}, ...all } = things;
  let look: Look = {};
  const fits = (key: string, one: string) =>
    key === one || (key.endsWith('*') && one.startsWith(key.slice(0, -1)));
  const each = Object.entries(pictures);
  const his = each.filter(([key]) => key.endsWith('-male'));
  for (const [, own] of [
    ...each.filter(([key]) => !key.endsWith('-male') && fits(key, name)),
    ...(him ? his.filter(([key]) => fits(key.slice(0, -5), name)) : []),
  ])
    look = { ...look, ...own, of: { ...look.of, ...own.of } };
  return { ...all, ...look, of: { ...all.of, ...look.of } };
};
