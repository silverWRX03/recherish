/** Days as the family's own clock showed them, and what the days written on the lid mean for the story. */
import { type Asset, type Project, takenAt } from '@recherish/schema';

export type Meta = Project['meta'];

/** The moment it was for them, for a photo that is known to have a date. */
export const whenOf = (asset: Asset): string => takenAt(asset) as string;
export const dayOf = (asset: Asset): string => whenOf(asset).slice(0, 10);

/** How old they were on the day it was for them, which is how `when` is written (`localTime`). */
export function ageAt(birthday: string, when: string): number {
  const years = Number(when.slice(0, 4)) - Number(birthday.slice(0, 4));
  return when.slice(5, 10) < birthday.slice(5, 10) ? years - 1 : years;
}

const DAY = 86_400_000;

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function daysApart(from: string, to: string): number {
  return Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY);
}

/** The year of the birthday this moment is within three days of: the party is often at the weekend. */
export function birthdayNear(birthday: string, when: string): number | undefined {
  const day = Date.parse(when.slice(0, 10));
  const year = Number(when.slice(0, 4));
  return [year - 1, year, year + 1].find((y) => {
    const then = Date.parse(`${y}-${birthday.slice(5) === '02-29' ? '03-01' : birthday.slice(5)}`);
    return Math.abs(day - then) <= 3 * DAY;
  });
}

/**
 * The day the story is told from: the one the lid asks for on this occasion. A birthday written before the
 * box became an anniversary or a trip stays in the box, but it isn't what these photos are sorted by.
 */
export function toldFrom(
  meta: Meta,
): { day: string; as: 'a life' | 'a couple' | 'work' } | undefined {
  const { occasion, birthday, since } = meta;
  if (occasion === 'anniversary') return since ? { day: since, as: 'a couple' } : undefined;
  if (occasion === 'retirement' && since) return { day: since, as: 'work' };
  if (occasion === 'family_trip' || !birthday) return undefined;
  return { day: birthday, as: 'a life' };
}

/** The day they died, when the family wrote it and it can be true. */
export function diedOn({ occasion, birthday, until }: Meta): string | undefined {
  if (occasion !== 'memorial' || !until || (birthday && until < birthday)) return undefined;
  return until;
}

/**
 * How old they were when a photo was taken. Photos from after they died are of the others, or of the place:
 * nobody is counted a day older than they became.
 */
export function livedAt(meta: Meta, birthday: string, when: string): number {
  const until = diedOn(meta);
  return ageAt(birthday, until && when.slice(0, 10) > until ? until : when);
}
