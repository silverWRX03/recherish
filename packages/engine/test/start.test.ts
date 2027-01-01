import { describe, expect, it } from 'vitest';
import {
  type Body,
  type Bone,
  bodyOf,
  inPlace,
  movementOf,
  type Point,
  routine,
  STANCES,
  type Support,
  standing,
  touch,
} from '../src/index.ts';

const set = STANCES['in-the-blocks'] as NonNullable<(typeof STANCES)[string]>;
const marks = movementOf('on-your-marks');
const go = movementOf('out-of-the-blocks');
const on: Support[] = ['H', 'N', 'F'];
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** How straight a leg is: 180 is as straight as it gets. */
const knee = (thigh: Bone, shin: Bone) => 180 - Math.abs(thigh.deg - shin.deg);
const at = bodyOf(set, { x: 0, y: standing(set) });

describe('the start of a race', () => {
  it('has hands and feet where they stay, from "on your marks" until they push off', () => {
    // How much of their waiting there is goes from all of it to nothing as they come up.
    for (const much of [1, 0.75, 0.5, 0.25, 0])
      for (const t of [0, 1.3, 2.9, 4.2])
        for (const by of on) {
          const now = touch(inPlace(marks, t, set, much).body, by);
          expect(far(now, touch(at, by)), `${by} at ${t}, ${much}`).toBeLessThan(1.5);
        }
  });

  it('is on one knee first, and then the hips are a little higher than the shoulders', () => {
    for (const t of [0, 1.3, 2.9, 4.2]) {
      const { body } = inPlace(marks, t, set, 1);
      expect(-body.shinF.y).toBeLessThan(16);
      expect(-body.hips.y).toBeLessThan(-body.armN.y);
    }
    expect(-at.hips.y).toBeGreaterThan(-at.armN.y);
    expect(-at.hips.y).toBeLessThan(-at.armN.y + 30);
  });

  it('bends the knees as coaches ask for at "set", the front one more', () => {
    const [front, rear] = [knee(at.thighN, at.shinN), knee(at.thighF, at.shinF)];
    expect(front).toBeGreaterThan(85);
    expect(front).toBeLessThan(110);
    expect(rear).toBeGreaterThan(115);
    expect(rear).toBeLessThan(140);
  });

  it.each([0.8, 1, 1.25])('goes off without a slip, on a stretch %f times as long', (k) => {
    const all = routine([go], go.go * k, set);
    for (const x of [0, 2, 4, 6])
      for (const by of on) {
        const now = touch(all.at(x).body, by);
        if (by !== 'H') expect(far({ x: now.x + x, y: now.y }, touch(at, by)), by).toBeLessThan(2);
      }
  });

  it('pushes off with the rear foot first, and comes up step by step', () => {
    const last = (by: Support, from: number) =>
      go.holds.find((h) => h.by === by && h.from === from)?.to ?? 0;
    expect(last('F', 0)).toBeLessThan(last('N', 0));
    const steps = go.holds.filter((h) => h.by !== 'H').sort((a, b) => a.x - b.x);
    const [, front, first, second] = steps;
    if (!front || !first || !second) throw new Error('no two steps');
    // The first step is short, the second one longer.
    expect(first.x - front.x).toBeLessThan(second.x - first.x);
    const lean = (p: number) => {
      const { chest, hips } = bodyOf(go.poseAt(p)) as Body;
      return (Math.atan2(chest.x - hips.x, hips.y - chest.y) * 180) / Math.PI;
    };
    expect(lean(front.to)).toBeGreaterThan(40);
    expect(lean(first.to)).toBeLessThan(lean(front.to) - 5);
    expect(lean(second.to)).toBeLessThan(lean(first.to) - 5);
  });
});
