/** How the threads of Golden Hour come in, and where the first words stand. */
import { layLine, STAGE } from '@recherish/engine';
import { createProject, type Occasion } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { asideAt, meeting, threadsFor } from '../src/meeting.ts';
import { writeWord } from '../src/script.ts';

const box = (subjects: string[], occasion: Occasion = 'birthday') =>
  createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 1,
    subjects,
    occasion,
    now: '2026-12-20T21:00:00.000Z',
  });

describe('how many threads', () => {
  it.each([
    [['June', 'Walter'], 2],
    [['Mom & Dad'], 2],
    [['Ana y Luis'], 2],
    [['The Johnsons'], 2],
    [['Emma', 'Jo', 'Max'], 2],
    [['Emma'], 1],
    [['Andy Eton'], 1],
    [['Mary Anne'], 1],
  ] as const)('%j has %i', (names, threads) => {
    expect(threadsFor(box([...names]))).toBe(threads);
  });

  it('is always two for a wedding day, whoever wrote the lid', () => {
    expect(threadsFor(box(['June'], 'anniversary'))).toBe(2);
    expect(threadsFor(box(['June'], 'retirement'))).toBe(1);
  });
});

const runs = (text: string) => text.length * 0.46;
const come = (name: string, threads: 1 | 2, scale = 1, lines = ['Forty summers']) => {
  const word = writeWord(name, 980 * scale);
  if (!word) throw new Error(`${name} can't be written`);
  const m = meeting(word, { threads, meets: { at: 0.93, apart: 1800 }, lines, runs, scale });
  return { word, m, course: layLine(m.start, m.lead) };
};
/** The first picture, in world units. */
const picture = ({ pose }: ReturnType<typeof meeting>) => {
  const [hw, hh] = [STAGE.width / 2 / pose.zoom, STAGE.height / 2 / pose.zoom];
  return { l: pose.x - hw, r: pose.x + hw, t: pose.y - hh, b: pose.y + hh };
};

describe('the way in', () => {
  for (const name of ['June & Walter', 'Emma', 'Joe', 'anna', 'Émilie']) {
    for (const scale of [1, 1.75, 2.65]) {
      for (const threads of [1, 2] as const) {
        it(`${name} at ${scale}, ${threads}: comes from outside, clear of the words, to the letter`, () => {
          const { word, m, course } = come(name, threads, scale);
          const seen = picture(m);
          expect(m.start[0]).toBeLessThan(seen.l - 300);
          const end = m.lead.at(-1);
          expect([end?.[4], end?.[5]]).toEqual([word.start[0], word.start[1]]);
          // Every thread that is there while the words are read is in the picture, and off the words.
          const inside = m.points.filter(([x]) => x > seen.l && x < course.at(m.home).x);
          expect(inside.length).toBeGreaterThan(20);
          for (const [x, y] of inside) {
            expect(y).toBeGreaterThan(seen.t + 60);
            expect(y).toBeLessThan(seen.b - 60);
            const off = Math.abs(y - m.box.y) - m.box.h / 2;
            if (Math.abs(x - m.box.x) < m.box.w / 2) expect(off).toBeGreaterThan(60 * scale ** 0.6);
          }
          expect(m.box.w).toBeLessThan((seen.r - seen.l) * 0.75);
          expect(m.left).toBeGreaterThan(seen.r);
          expect(m.home).toBeLessThan(m.meets.s);
        });
      }
    }
  }

  it('draws two together, and has them met before the name', () => {
    const { m, course } = come('June & Walter', 2);
    expect(asideAt(m.meets, 0)).toBeCloseTo(900, 0);
    let was = Number.POSITIVE_INFINITY;
    for (let s = 0; s < course.length; s += 60) {
      const now = asideAt(m.meets, s);
      expect(now).toBeLessThanOrEqual(was);
      was = now;
    }
    expect(asideAt(m.meets, m.meets.s)).toBe(0);
    expect(m.meets.s).toBeLessThan(course.length);
    expect(asideAt(come('Emma', 1).m.meets, 0)).toBe(0);
  });

  it('writes long words smaller, and on two lines between the threads', () => {
    const short = come('Joe', 2).m.title.size;
    expect(come('Joe', 2, 1, ['Seventy-five summers']).m.title.size).toBeLessThan(short);
    const two = come('Joe', 2, 1, ['Seventy-five', 'summers']).m;
    expect(two.box.h).toBeLessThan(two.meets.apart * 0.75);
  });
});
