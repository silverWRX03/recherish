/** "Fifty years": counted as the family counts them. */
import { createProject, type Occasion, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { yearSpan, yearsOf, yearsTold } from '../src/parts.ts';

interface Lid {
  birthday?: string;
  since?: string;
  until?: string;
}
function box(occasion: Occasion, made: string, days: string[], lid: Lid = {}): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Ann', 'Bob'],
    occasion,
    ...lid,
    now: `${made}T21:00:00.000Z`,
  });
  return {
    ...p,
    assets: days.map((day, i) => ({
      id: `a${i}`,
      type: 'image',
      path: `media/originals/a${i}.jpg`,
      capturedAt: `${day}T12:00:00.000Z`,
      dateSource: 'exif',
    })),
    nodes: days.map((_, i) => ({
      id: `n${i}`,
      kind: 'photo',
      assetId: `a${i}`,
      groupId: 'root',
      quarterTurns: 0,
      transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
    })),
  };
}

describe('how many years', () => {
  const wed = { since: '1976-06-12' };
  it.each([
    ['months before a golden wedding', '2026-02-01', ['1975-01-01', '2025-08-01'], 50],
    ['the week after it', '2026-06-20', ['1976-06-12', '2025-12-25'], 50],
    ['half a year late', '2026-12-10', ['1976-06-12', '2026-06-12'], 50],
    ['with no photo from the last years', '2026-05-01', ['1976-06-12', '2019-12-25'], 50],
  ])('%s', (_, made, days, years) => {
    const p = box('anniversary', made, days, wed);
    expect(yearsTold(p)).toBe(years);
    expect(yearsOf(p)).toBe('1976 – 2026');
  });

  it('a graduate is as old as they are, whatever the calendar years say', () => {
    const born = (birthday: string) =>
      yearsTold(box('graduation', '2026-05-20', ['2009-01-01', '2026-05-01'], { birthday }));
    expect(born('2008-05-12')).toBe(18);
    expect(born('2008-07-30')).toBe(18);
    expect(born('2007-11-30')).toBe(18);
  });

  it('a birthday that is still to come', () => {
    const p = box('birthday', '2026-09-01', ['2009-01-01'], { birthday: '2008-10-15' });
    expect(yearsTold(p)).toBe(18);
  });

  it('a life is counted to the day, and only when both days are written', () => {
    const life = (lid: Lid) =>
      yearsTold(box('memorial', '2020-04-01', ['1950-01-01', '2019-12-25'], lid));
    expect(life({ birthday: '1940-12-01', until: '2020-03-10' })).toBe(79);
    expect(life({ birthday: '1940-12-01' })).toBeUndefined();
    expect(life({ until: '2020-03-10' })).toBeUndefined();
  });

  // A box made before such dates were left out as they came in still has them.
  it.each(['2098-07-01', '2031-07-01'])('a camera whose clock says %s adds none', (ahead) => {
    const days = ['2009-01-01', '2026-05-01', ahead];
    const p = box('graduation', '2026-05-20', days, { birthday: '2008-05-12' });
    expect(yearsTold(p)).toBe(18);
    expect(yearSpan(p)).toEqual(['2008', '2026']);
    expect(yearSpan(box('family_trip', '2026-05-20', days))).toEqual(['2009', '2026']);
  });

  it('counts photos added since the box was last saved', () => {
    // Begun in January, and the day itself is added in June: the open box still says January.
    const born = { birthday: '2008-05-12' };
    expect(yearsTold(box('graduation', '2026-01-10', ['2009-01-01', '2026-06-06'], born))).toBe(18);
    expect(yearsTold(box('birthday', '2025-05-20', ['2009-01-01', '2026-06-06'], born))).toBe(18);
  });

  it('is never guessed from the photos', () => {
    for (const occasion of ['anniversary', 'retirement', 'birthday', 'family_trip'] as const) {
      expect(yearsTold(box(occasion, '2026-05-01', ['1980-01-01', '2025-01-01']))).toBeUndefined();
    }
  });
});
