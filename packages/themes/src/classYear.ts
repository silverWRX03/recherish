import type { Project } from '@recherish/schema';
import { daysShown, yearsOf } from './parts.ts';

/** From this month on, whoever makes a graduate's box makes it for the summer that is coming. */
const SCHOOL_BEGINS = 9;
/** Someone younger finished some other school, and those have no class year. */
const LEAST_AGE = 17;

/** What stands under their name: a graduate's class, or the years of a couple or of a life. */
export const yearsUnder = (project: Project): string | undefined =>
  classYear(project) ?? yearsOf(project);

/**
 * "Class of 2026". Nobody can put it right on the screen, so it is only said when the box really tells: a wrong
 * year under their name is worse than none.
 */
export function classYear(project: Project): string | undefined {
  const { occasion, birthday, createdAt } = project.meta;
  if (occasion !== 'graduation') return undefined;
  const latest = [createdAt.slice(0, 10), daysShown(project).at(-1) ?? ''].sort().at(-1) as string;
  const [year, month] = latest.split('-').map(Number) as [number, number];
  const born = birthday?.split('-').map(Number) as [number, number, number] | undefined;
  const age = born ? year - born[0] : undefined;
  if (month < SCHOOL_BEGINS) {
    return age === undefined || age >= LEAST_AGE ? `Class of ${year}` : undefined;
  }
  // Begun in the fall: next summer's, if they are 18 by then. If not, they may have been through already.
  if (!born || age === undefined) return undefined;
  const then = age + 1;
  const fits = then === 18 || (then === 19 && born[1] >= SCHOOL_BEGINS);
  return fits ? `Class of ${year + 1}` : undefined;
}
