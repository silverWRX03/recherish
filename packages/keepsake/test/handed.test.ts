import { describe, expect, it } from 'vitest';
import { nearness } from '../src/show/doll.ts';

describe('somebody whose hands hold things in ways of their own', () => {
  const right = ['armN', 'forearmN', 'handN', 'tool'];
  const left = ['armF', 'forearmF', 'handF'];

  it('has the right arm before them as they go right, and the left one in a mirror', () => {
    for (const r of right)
      for (const l of left) {
        expect(nearness(r, false), `${r} ${l}`).toBeGreaterThan(nearness(l, false));
        expect(nearness(l, true), `${r} ${l}`).toBeGreaterThan(nearness(r, true));
      }
  });

  it('has both hands before what they carry there, whichever way they go', () => {
    for (const mirrored of [false, true])
      for (const hand of ['handN', 'handF', 'tool'])
        expect(nearness(hand, mirrored)).toBeGreaterThan(nearness('chest', mirrored));
  });
});
