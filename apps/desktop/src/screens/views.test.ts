import type { Placement } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { toSort } from './views.ts';

const print = (width: number, height: number): Placement => ({
  id: 'n1',
  x: 500,
  y: -200,
  scale: 0.9,
  rotationDeg: 3,
  base: { width, height },
});
/** Where a print held up to be sorted is on the screen. */
function seen(p: Placement, width: number, height: number) {
  const pose = toSort(p, { width, height });
  const [w, h] = [p.base.width * p.scale * pose.zoom, p.base.height * p.scale * pose.zoom];
  const middle = height / 2 + (p.y - pose.y) * pose.zoom;
  return { top: middle - h / 2, bottom: middle + h / 2, right: width / 2 + w / 2 };
}

describe('a photo held up to be sorted', () => {
  it('a phone’s picture stands beside the box’s name in the smallest window, and is larger for it', () => {
    const { top, bottom, right } = seen(print(172, 374), 640, 480);
    expect(top).toBeLessThan(100);
    expect(top).toBeGreaterThan(80);
    // Off the longest name there can be, and off the words under it.
    expect(right).toBeLessThan(640 * 0.64 - 18);
    expect(bottom).toBeLessThan(480 - 138);
  });

  it.each([
    [360, 270],
    [280, 374],
    [374, 125],
  ])('one of %i by %i stays under the name', (w, h) => {
    expect(seen(print(w, h), 640, 480).top).toBeGreaterThan(121);
  });

  it('in a wide window the name is in the bar, and every photo has the same room', () => {
    expect(seen(print(172, 374), 1440, 900).top).toBeCloseTo(
      seen(print(280, 374), 1440, 900).top,
      5,
    );
  });
});
