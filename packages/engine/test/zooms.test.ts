/** How high the camera has to rise to be seen to zoom out between two photos, however near they lie. */
import { describe, expect, it } from 'vitest';
import { flyPath, riseTo, STAGE } from '../src/index.ts';

const pose = (x: number, zoom: number) => ({ x, y: 0, zoom, rotationDeg: 0 });

describe('the way out of one photo and into the next', () => {
  it.each([
    ['side by side', pose(0, 1), pose(700, 1)],
    ['far apart', pose(0, 1), pose(2400, 1)],
    ['a small one and a large one', pose(0, 2), pose(900, 0.9)],
    ['one over the other', pose(0, 1), pose(3, 1)],
  ])('sees so much more, and no more than that: %s', (_, from, to) => {
    for (const out of [1.3, 1.7, 2.5]) {
      const path = flyPath(from, to, STAGE, riseTo(from, to, STAGE, out));
      const seen = Array.from({ length: 401 }, (_, k) => path.at(k / 400).zoom);
      expect(Math.min(from.zoom, to.zoom) / Math.min(...seen)).toBeCloseTo(out, 2);
      expect(path.at(0)).toEqual(from);
      expect(path.at(1)).toEqual(to);
    }
  });
});
