/** Where a ball comes down along the line, for the marks it leaves there and for what is heard of it. */
import { landingsIn, type MoveFeel } from '@recherish/engine';

/** The last stretch, flown over by a runner that is thrown at the finish. */
export const THROWN = 1500;

/** After how much of the `way` it comes down, and how hard, 1 at first. None where it only rolls the last bit. */
export function ballLands(feel: MoveFeel, way: number): { s: number; hard: number }[] {
  const { hop } = feel;
  if (hop.height <= 0) return [];
  return landingsIn(feel, way, false)
    .filter((s) => way - s > hop.length * 0.3)
    .map((s, n) => ({ s, hard: (1 - hop.fade) ** n }));
}
