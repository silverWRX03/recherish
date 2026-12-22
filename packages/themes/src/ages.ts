/** What is written under a photo: how old they were in it, or only its year. */
import type { Project } from '@recherish/schema';

/**
 * `of` says whether the photo is of them at all. One from before they were born, or from after they died,
 * isn't: only its year goes under it.
 */
export function ageUnder(meta: Project['meta'], day: string): { of: boolean; when: string } {
  const { occasion, birthday: born, until } = meta;
  const year = day.slice(0, 4);
  // On an anniversary or a trip the photos are of more than one person, whoever's birthday is in the box.
  if (!born || occasion === 'anniversary' || occasion === 'family_trip')
    return { of: true, when: year };
  if (day < born) return { of: false, when: year };
  if (occasion === 'memorial' && until && until >= born && day > until)
    return { of: false, when: year };
  const [y, m, d] = born.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = day.split('-').map(Number) as [number, number, number];
  const months = (ty - y) * 12 + tm - m - (td < d ? 1 : 0);
  if (months < 1) return { of: true, when: 'Newborn' };
  if (months < 12) return { of: true, when: months === 1 ? '1 month' : `${months} months` };
  const age = Math.floor(months / 12);
  return { of: true, when: age < 110 ? `Age ${age}` : year };
}
