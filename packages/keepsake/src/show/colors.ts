/** Which colors a ground has in a part of the life. */
import type { Favorite } from '@recherish/themes';

/** The part's own, in turn, else the ground's: light, then dark. */
export function groundColors(ground: Favorite['ground'], part: number): readonly [string, string] {
  return ground.parts?.[part % ground.parts.length] ?? ground.colors;
}
