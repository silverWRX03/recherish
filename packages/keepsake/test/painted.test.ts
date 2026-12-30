import { FAVORITES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { Ahead } from '../src/show/made/ahead.ts';
import { dressOf } from '../src/show/made/dress.ts';
import { weave, wovenLater } from '../src/show/made/pixels.ts';
import { named } from '../src/show/made/rules.ts';
import { brushfuls, brushstroke, type Dot, penciled } from '../src/show/made/stroke.ts';

const line = (long: number, step = 10): Dot[] =>
  Array.from({ length: Math.round(long / step) + 1 }, (_, i) => [i * step, 0]);
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const across = (d: string) => numbers(d).filter((_, i) => i % 2 === 0);

describe('one stroke of the brush', () => {
  const stroke = brushstroke(line(600), 30, 7, 'one');

  it('is the same one every time, and another for another seed', () => {
    expect(brushstroke(line(600), 30, 7, 'one').upTo(0.6)).toBe(stroke.upTo(0.6));
    expect(brushstroke(line(600), 30, 8, 'one').upTo(0.6)).not.toBe(stroke.upTo(0.6));
  });

  it('begins at its beginning and gets all the way to its end', () => {
    expect(stroke.upTo(0)).toBe('');
    const half = Math.max(...across(stroke.upTo(0.5)));
    expect(half).toBeGreaterThan(200);
    expect(half).toBeLessThan(400);
    expect(Math.max(...across(stroke.upTo(1)))).toBeGreaterThan(560);
  });

  it('is never much wider than the brush', () => {
    const down = numbers(stroke.upTo(1)).filter((_, i) => i % 2 === 1);
    expect(Math.max(...down.map(Math.abs))).toBeLessThan(30);
  });
});

describe('a long line', () => {
  it('takes many brushfuls, each begun before the one before it ends', () => {
    const all = brushfuls(line(6000), 20, 3, 'long');
    expect(all.length).toBeGreaterThan(3);
    for (const [i, run] of all.entries()) {
      const next = all[i + 1];
      if (next) expect((next[0] as Dot)[0]).toBeLessThan((run[run.length - 1] as Dot)[0]);
    }
    expect(((all[0] as Dot[])[0] as Dot)[0]).toBeCloseTo(0, -1);
    const last = all[all.length - 1] as Dot[];
    expect((last[last.length - 1] as Dot)[0]).toBeGreaterThan(5980);
  });

  it('was drawn in pencil first, never far from where the paint goes', () => {
    const down = numbers(penciled(line(600), 6, 3, 'long')).filter((_, i) => i % 2 === 1);
    expect(down.length).toBeGreaterThan(4);
    expect(Math.max(...down.map(Math.abs))).toBeLessThan(20);
  });
});

describe('what is woven for a ground', () => {
  it('goes round and round without a seam', () => {
    const w = weave('laid', 8, 3);
    for (const [x, y] of [
      [3.4, 90.2],
      [255.7, 12],
      [128, 255.9],
    ] as const) {
      expect(w.at(x + 256, y)).toBeCloseTo(w.at(x, y), 5);
      expect(w.at(x, y + 512)).toBeCloseTo(w.at(x, y), 5);
      expect(Math.abs(w.at(x, y))).toBeLessThanOrEqual(1.6);
    }
  });

  it('is the same when it is woven only once it is needed', () => {
    expect(wovenLater('rag', 24, 4).at(17.3, 5.1)).toBe(weave('rag', 24, 4).at(17.3, 5.1));
  });
});

describe('what is made ahead of time', () => {
  function* work(steps: number, did: string[], name: string): Generator<void, () => void> {
    for (let i = 0; i < steps; i++) {
      did.push(`${name}${i}`);
      yield;
    }
    return () => did.push(`${name} there`);
  }

  it('is finished at once when it is asked for, and only once', () => {
    const did: string[] = [];
    const now = new Ahead().add(5, work(3, did, 'a'));
    expect(did).toEqual([]);
    now();
    now();
    expect(did).toEqual(['a0', 'a1', 'a2', 'a there']);
  });

  it('makes no more of it than is enough', () => {
    const did: string[] = [];
    const now = new Ahead().add(5, work(9, did, 'a'));
    now(() => did.length >= 4);
    expect(did).toHaveLength(4);
  });
});

describe('what a photo wears', () => {
  const soccer = FAVORITES.find((f) => f.id === 'soccer') as (typeof FAVORITES)[number];

  it('is tape and torn paper in watercolor, the same for the same photo', () => {
    const one = dressOf('watercolor', soccer, 4, 'photo-1');
    expect(one?.cls).toContain('show-print--taped');
    expect(dressOf('watercolor', soccer, 4, 'photo-1')).toEqual(one);
    const all = new Set(
      Array.from({ length: 30 }, (_, i) => dressOf('watercolor', soccer, 4, `${i}`)?.cls),
    );
    expect(all.size).toBeGreaterThan(5);
  });

  it('is tape where a sheet has its photos taped down, or a strip of clay in clay', () => {
    const art = FAVORITES.find((f) => f.id === 'art') as (typeof FAVORITES)[number];
    expect(art.prints.frame).toBe('instant');
    for (const [made, kind] of [
      [undefined, 'paper'],
      ['clay', 'clay'],
      ['real', 'real'],
    ] as const) {
      const strip = new RegExp(`^show-print--strip show-strip-${kind}-\\w+-\\d$`);
      const all = Array.from({ length: 30 }, (_, i) => dressOf(made, art, 4, `${i}`));
      for (const one of all) expect(one?.cls).toMatch(strip);
      // Not the same piece everywhere, and not always in the middle.
      expect(new Set(all.map((one) => one?.cls)).size).toBeGreaterThan(3);
      expect(new Set(all.map((one) => one?.vars['--tape-left'])).size).toBeGreaterThan(20);
      expect(dressOf(made, soccer, 4, 'photo-1')).toBeNull();
    }
  });

  it('goes by names that can stand in a rule', () => {
    expect(named('#112233,#445566')).toMatch(/^[a-z0-9]+$/);
    expect(named('a')).not.toBe(named('b'));
  });
});
