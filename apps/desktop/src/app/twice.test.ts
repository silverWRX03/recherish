import { expect, test } from 'vitest';
import { type Press, sameAsBefore } from './twice.ts';

const [box, lid] = [{} as Element, {} as Element];
const press = (thing: Element | null, at: number, x = 100, y = 100): Press => ({ thing, at, x, y });

test('the second press of a double-click presses nothing that has come under the hand', () => {
  expect(sameAsBefore(press(box, 0), press(lid, 190), false)).toBe(true);
  expect(sameAsBefore(press(box, 0), press(null, 190, 103, 98), false)).toBe(true);
});

test('a print picked up is not put down by it, and a button hears both', () => {
  expect(sameAsBefore(press(box, 0), press(box, 190), true)).toBe(true);
  expect(sameAsBefore(press(box, 0), press(box, 190), false)).toBe(false);
});

test('later, or somewhere else, it is a press of its own', () => {
  expect(sameAsBefore(null, press(box, 0), false)).toBe(false);
  expect(sameAsBefore(press(box, 0), press(lid, 900), false)).toBe(false);
  expect(sameAsBefore(press(box, 0), press(lid, 190, 160), false)).toBe(false);
});
