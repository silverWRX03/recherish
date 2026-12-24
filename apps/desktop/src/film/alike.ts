/** Whether both ways to a picture of the page (`ways.ts`) give the same. */

/** A picture as patches, each the average color of its dots. */
export type Patches = Float32Array;

/** How far apart two pictures are where they differ most, out of 255. */
export function apart(one: Patches, other: Patches): number {
  return one.reduce((most, v, i) => Math.max(most, Math.abs(v - (other[i] ?? 0))), 0);
}

/**
 * Two pictures this near each other, out of 255, are the same one. Measured at 21 moments of eight
 * keepsakes: at most 11 when drawn right, and with the lines too thick at least 119 somewhere in each.
 */
export const ALIKE = 25;
/**
 * On a full PC a picture can lack what hadn't been drawn yet. So a moment that differs is taken both ways again,
 * and each time the page is given longer, in milliseconds. A real difference stays, however long it is given.
 */
const LONGER = [0, 300, 1200];

/** The page at a moment of the story, after so many milliseconds more than usual. */
type Look = (at: number, longer: number) => Promise<Patches>;

/**
 * How far apart the two ways are at `most` in all the moments `looks` names, where `exact` is what the slower one
 * gave before. After the first moment that really differs it goes no further. `again` says which were taken again.
 */
export async function sideBySide(
  looks: readonly number[],
  exact: readonly Patches[],
  { faster, slower }: { faster: Look; slower: Look },
): Promise<{ most: number; again: string[] }> {
  const again: string[] = [];
  let most = 0;
  for (const [n, at] of looks.entries()) {
    let far = apart(await faster(at, 0), exact[n] as Patches);
    for (const longer of LONGER) {
      if (far <= ALIKE) break;
      again.push(`${far.toFixed(1)} at ${at.toFixed(2)} s`);
      const now = await slower(at, longer);
      far = apart(await faster(at, longer), now);
    }
    most = Math.max(most, far);
    if (most > ALIKE) break;
  }
  return { most, again };
}
