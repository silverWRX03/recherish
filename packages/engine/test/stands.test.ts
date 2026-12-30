import { describe, expect, it } from 'vitest';
import {
  type Ground,
  HORSE,
  HORSE_STANDS,
  horseDoes,
  movementOf,
  routine,
  STANCES,
  strideOut,
  touch,
  UPRIGHT,
  wideOf,
} from '../src/index.ts';

describe('where somebody stands on their way', () => {
  for (const list of [
    ['run', 'run', 'run'],
    ['run', 'split-leap'],
    ['over-hurdle', 'over-hurdle'],
    ['run', 'run', 'handspring', 'somersault'],
  ])
    it(`is where the foot truly is: ${list.join(', ')}`, () => {
      const all = list.map((name) => movementOf(name));
      const way = all.reduce((sum, m) => sum + m.go, 0) * 1.08;
      const r = routine(all, way, STANCES['race-ready'] ?? UPRIGHT);
      expect(r.stands.length).toBeGreaterThan(2);
      for (const s of r.stands) {
        // As somebody sets off and comes to rest their feet find their own place.
        const gone = (s.from + s.to) / 2;
        if (gone < 150 || gone > way - 150) continue;
        const { body, spin } = r.at(gone);
        const at = gone + touch(body, s.by).x * wideOf(spin);
        expect(Math.abs(at - (s.x + s.leaves) / 2)).toBeLessThan(4);
      }
    });

  it('comes in the order in which the feet come down, each of them after the last', () => {
    const run = movementOf('run');
    const { stands } = routine([run, run, run], run.go * 3, UPRIGHT);
    for (const [i, s] of stands.entries()) {
      expect(s.to).toBeGreaterThan(s.from);
      if (i) expect(s.x).toBeGreaterThan((stands[i - 1] as typeof s).x);
    }
    // One foot and then the other, and none of them twice.
    expect(stands.map((s) => s.by).join('')).toMatch(/^(NF)+N?$/);
  });

  it('is so for a horse too, on four feet', () => {
    const gallop = horseDoes('gallop');
    const r = strideOut(
      { sets: [horseDoes('sets-off')], halts: [horseDoes('halt')], phrases: [[gallop]] },
      6000,
      0,
      HORSE_STANDS,
    );
    const level: Ground = (x) => ({ x, y: 0 });
    let seen = 0;
    for (const s of r.stands) {
      const gone = (s.from + s.to) / 2;
      if (gone < 900 || gone > 5000) continue;
      const { body } = r.at(gone, level);
      expect(Math.abs(gone + HORSE.touch(body, s.by).x - (s.x + s.leaves) / 2)).toBeLessThan(14);
      seen++;
    }
    expect(seen).toBeGreaterThan(8);
  });
});
