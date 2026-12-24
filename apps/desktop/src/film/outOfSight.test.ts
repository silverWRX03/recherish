import { expect, it } from 'vitest';
import { outside, roomFor } from './outOfSight.ts';

const picture = { left: 0, top: 0, right: 1920, bottom: 1080 };
const at = (left: number, top: number, wide = 400, high = 300) => ({
  left,
  top,
  right: left + wide,
  bottom: top + high,
});

it('hides what lies well outside the picture, on any side', () => {
  expect(outside(at(-900, 300), picture)).toBe(true);
  expect(outside(at(2300, 300), picture)).toBe(true);
  expect(outside(at(700, -800), picture)).toBe(true);
  expect(outside(at(700, 1500), picture)).toBe(true);
});

it('keeps what is in it, what is larger than it, and what is about to come in', () => {
  expect(outside(at(700, 300), picture)).toBe(false);
  expect(outside(at(-390, 300), picture)).toBe(false);
  expect(outside(at(-5000, -5000, 12_000, 12_000), picture)).toBe(false);
  expect(outside(at(1970, 300), picture)).toBe(false);
  expect(outside(at(700, -350), picture)).toBe(false);
});

/** Where a point of the leaning world is seen, down from the middle, and whether it is before the camera. */
const seen = (down: number, lean: number, distance: number) => {
  const before = 1 - (down * lean) / distance;
  return { at: (down * Math.sqrt(1 - lean * lean)) / before, before: before > 0 };
};

it('knows how large something may be before it reaches past the camera', () => {
  for (const [degrees, distance] of [
    [4, 2000],
    [10.786, 1404],
    [30, 1404],
    [50, 900],
  ] as const) {
    const lean = Math.sin((degrees * Math.PI) / 180);
    const room = roomFor(lean, distance);
    // From everywhere in the picture, and a little under it, something that large ends before the camera.
    for (let down = -3000; seen(down, lean, distance).at <= 640; down += 7) {
      expect(seen(down + room - 1, lean, distance).before).toBe(true);
    }
  }
});

it('lets anything be hidden in a world that does not lean', () => {
  expect(roomFor(0, 1404)).toBe(Number.POSITIVE_INFINITY);
});
