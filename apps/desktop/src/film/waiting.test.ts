import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { begins, isThere, waitsFor, watch } from './waiting.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('a picture that never comes says what it waited for, once', () => {
  const told: string[] = [];
  watch((what) => told.push(what));
  begins('picture 1');
  vi.advanceTimersByTime(20_000);
  // The app takes its time over it. That is nobody's trouble.
  isThere();
  vi.advanceTimersByTime(60_000);
  begins('picture 2');
  waitsFor('a photo');
  vi.advanceTimersByTime(29_000);
  expect(told).toEqual([]);
  vi.advanceTimersByTime(90_000);
  expect(told).toEqual(['picture 2 never came: it waited for a photo']);
});
