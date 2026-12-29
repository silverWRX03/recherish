/** The light on a ball in Real: photos lie on it, and from so near the little squares it was stored in would be seen. */
import { expect, test } from 'vitest';
import { evened } from '../src/show/made/real.ts';

const W = 192;
const at = (d: Float32Array, x: number, y: number) => d[y * W + x] as number;
const drawn = (light: (x: number, y: number) => number) =>
  Float32Array.from({ length: W * W }, (_, i) => light(i % W, Math.floor(i / W)));

test('little squares a shade apart run into each other', () => {
  const squares = drawn((x, y) => 200 + 3 * ((Math.floor(x / 16) + Math.floor(y / 16)) % 2));
  const soft = evened(squares, W, W);
  for (let x = 50; x < 140; x++) {
    expect(Math.abs(at(soft, x + 1, 96) - at(soft, x, 96))).toBeLessThan(0.3);
    expect(at(soft, x, 96)).toBeCloseTo(201.5, 0);
  }
});

test('a shine stays as sharp as it is, and so does the edge of the ball', () => {
  const ball = drawn((x, y) => {
    if (Math.hypot(x - 95.5, y - 95.5) > 95) return 0;
    return Math.hypot(x - 70, y - 60) < 9 ? 250 : 190;
  });
  const soft = evened(ball, W, W);
  expect(at(soft, 70, 60)).toBe(250);
  // Close beside it there is a glow nobody can see: under five shades of 255.
  for (let x = 80; x < 120; x++) expect(Math.abs(at(soft, x, 60) - 190)).toBeLessThan(5);
  expect(at(soft, 95, 3)).toBeCloseTo(190, 3);
  expect(at(soft, 2, 2)).toBe(0);
});
