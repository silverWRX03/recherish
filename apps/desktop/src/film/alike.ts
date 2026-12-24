/** Whether both ways to a picture of the page (`ways.ts`) give the same. */

/** A picture as patches, each the average color of its dots: red, green and blue, row by row. */
export type Patches = Float32Array;
/** So many dots wide and high is one patch, and so many of them are in a row. */
export const PATCH = 24;
export const ACROSS = 1920 / PATCH;

/**
 * Two pictures this near each other, out of 255, are the same one. Measured at 21 moments of eight
 * keepsakes: at most 11 when drawn right, and with the lines too thick at least 119 somewhere in each.
 */
export const ALIKE = 25;

/**
 * How far apart two pictures are where they differ most, and which patch that is. One patch is enough to decide:
 * half a letter can be missing in no more than that.
 */
function apart(one: Patches, other: Patches): { far: number; patch: number } {
  let [far, patch] = [0, 0];
  for (let i = 0; i < one.length; i++) {
    const by = Math.abs((one[i] ?? 0) - (other[i] ?? 0));
    if (by > far) [far, patch] = [by, Math.floor(i / 3)];
  }
  return { far, patch };
}

/** Where a patch is, by its corner, and the color it has in a picture. */
function patchAt(n: number, ...pictures: Patches[]): string {
  const colors = pictures.map((p) => Array.from(p.slice(n * 3, n * 3 + 3), Math.round).join(' '));
  const [x, y] = [(n % ACROSS) * PATCH, Math.floor(n / ACROSS) * PATCH];
  return `${x} across, ${y} down: ${colors.join(' for ')}`;
}

/**
 * On a full PC a picture can lack what hadn't been drawn yet. So a moment that differs is taken both ways again,
 * and each time the page is given longer, in milliseconds. A real difference stays, however long it is given.
 */
const LONGER = [0, 300, 1200];

/** The page at a moment of the story, after so many milliseconds more than usual. */
type Look = (at: number, longer: number) => Promise<Patches>;

/**
 * How far apart the two ways are at `most` in all the moments `looks` names, where `exact` is what the slower one
 * gave before. After the first moment that really differs it goes no further. `again` says which were taken again,
 * and what was there instead of what.
 */
export async function sideBySide(
  looks: readonly number[],
  exact: readonly Patches[],
  { faster, slower }: { faster: Look; slower: Look },
): Promise<{ most: number; again: string[] }> {
  const again: string[] = [];
  let most = 0;
  for (const [n, at] of looks.entries()) {
    let [one, other] = [await faster(at, 0), exact[n] as Patches];
    let { far, patch } = apart(one, other);
    for (const longer of LONGER) {
      if (far <= ALIKE) break;
      again.push(`${far.toFixed(1)} at ${at.toFixed(2)} s, ${patchAt(patch, one, other)}`);
      other = await slower(at, longer);
      one = await faster(at, longer);
      ({ far, patch } = apart(one, other));
    }
    most = Math.max(most, far);
    if (most > ALIKE) break;
  }
  return { most, again };
}
