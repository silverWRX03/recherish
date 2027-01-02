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

  it('a little wider, the line has its levels too, and a phone’s picture stays off it all the same', () => {
    const phone = print(172, 374);
    // Just before the levels come, and just after: beside the line, or else under it.
    for (const width of [900, 901, 1000, 1180, 1420]) {
      const { top, right } = seen(phone, width, 600);
      const longest = width <= 900 ? width * 0.36 : 620;
      if (right > width - 18 - longest) expect(top, `${width} wide`).toBeGreaterThan(74 + 39);
      expect(top, `${width} wide`).toBeGreaterThan(61);
    }
  });

  it('a wide picture stays under the line until that is in the bar', () => {
    expect(seen(print(360, 270), 1420, 900).top).toBeGreaterThan(74 + 39);
  });

  it('in a wide window the name is in the bar, and every photo has the same room', () => {
    expect(seen(print(172, 374), 1440, 900).top).toBeCloseTo(
      seen(print(280, 374), 1440, 900).top,
      5,
    );
  });
});
