import type { Timeline } from '@recherish/engine';
import { expect, test } from 'vitest';
import { whereToLook } from './whereToLook.ts';

const story = {
  segments: [
    { kind: 'hold', start: 0, dur: 3 },
    { kind: 'move', start: 3, dur: 8 },
    { kind: 'hold', start: 11, dur: 20 },
    { kind: 'ending', start: 31, dur: 10 },
    { kind: 'hold', start: 41, dur: 19 },
  ],
  movies: [{ start: 14, end: 18 }],
} as unknown as Timeline;

test('it looks all over the story, and where it opens, pulls back and shows a movie', () => {
  const evenly = [0, 10, 20, 30, 40, 50, 60];
  const opening = [3.5, 4, 5, 7, 9];
  expect(whereToLook(story, 60)).toEqual([...evenly, ...opening, 36, 16]);
});

test('it never looks beyond what is made', () => {
  expect(Math.max(...whereToLook(story, 6))).toBe(6);
  expect(whereToLook({ segments: [], movies: [] }, 6)).toHaveLength(7);
});
