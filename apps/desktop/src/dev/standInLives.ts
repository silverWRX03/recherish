/**
 * Development only. Other lives than Emma's for the stand-in photos (`standIns.ts`): open the app with
 * `?standins=90&life=baby`. Each is what the lid says, and the days its photos are from. There is only one
 * made-up family to draw, so the pictures show a child whatever the life; it is the sorting they are for.
 */
import type { Lid } from '@recherish/autobuilder';
import { rng } from '@recherish/engine';

interface Life {
  lid: Lid;
  /** From one day to another, and how many of every hundred photos. */
  days: [from: string, to: string, percent: number][];
}

const LIVES: Record<string, Life> = {
  baby: {
    lid: { subjects: ['Emma'], occasion: 'birthday', birthday: '2025-03-10' },
    days: [
      ['2024-12-10', '2025-03-09', 6],
      ['2025-03-10', '2026-03-12', 94],
    ],
  },
  work: {
    lid: { subjects: ['Walter'], occasion: 'retirement', since: '1985-09-03' },
    days: [
      ['1961-03-05', '2003-12-20', 40],
      ['2004-01-05', '2026-11-05', 60],
    ],
  },
  couple: {
    lid: { subjects: ['June', 'Walter'], occasion: 'anniversary', since: '1976-06-12' },
    days: [
      ['1970-01-05', '1976-06-01', 10],
      ['1976-06-12', '1976-06-12', 10],
      ['1976-07-01', '2026-06-01', 80],
    ],
  },
  long: {
    lid: {
      subjects: ['June'],
      occasion: 'memorial',
      birthday: '1940-03-04',
      until: '2024-05-02',
    },
    days: [['1940-06-05', '2024-04-05', 100]],
  },
  trip: {
    lid: { subjects: ['Emma', 'Jo'], occasion: 'family_trip' },
    days: [['2026-06-10', '2026-06-19', 100]],
  },
  day: {
    lid: { subjects: ['Emma'], occasion: 'custom' },
    days: [['2026-06-14', '2026-06-14', 100]],
  },
};

export function standInLife(): Life | undefined {
  const asked = new URLSearchParams(location.search);
  const life = LIVES[asked.get('life') ?? ''];
  // The same life with other names on its lid: `&name=Bartholomew %26 Persephone`.
  const subjects = asked
    .get('name')
    ?.split('&')
    .map((q) => q.trim());
  return life && subjects ? { ...life, lid: { ...life.lid, subjects } } : life;
}

/** The moments of its photos, and how old someone was who was born with the first of them. */
export function momentsOf({ lid, days }: Life, n: number): { date: Date; age: number }[] {
  const r = rng(2008, 'stand-in life');
  const born = Date.parse(lid.birthday ?? '2014-05-12');
  return days.flatMap(([from, to, percent]) =>
    Array.from({ length: Math.round((n * percent) / 100) }, () => {
      const date = new Date(`${from}T00:00:00`);
      date.setDate(date.getDate() + r.int(0, (Date.parse(to) - Date.parse(from)) / 86_400_000));
      date.setHours(r.int(8, 20), r.int(0, 59));
      const age = Math.floor((date.getTime() - born) / (365.25 * 86_400_000));
      return { date, age: Math.max(-1, Math.min(age, 40)) };
    }),
  );
}
