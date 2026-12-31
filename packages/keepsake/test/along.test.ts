import { describe, expect, it } from 'vitest';
import { along } from '../src/show/made/along.ts';

/** The browser said the same of each of these (`getTotalLength`, and `getPointAtLength` halfway). */
const SAID: readonly [d: string, length: number, x: number, y: number][] = [
  ['M0,0 L30,40', 50, 15, 20],
  ['M10,10 h20 v20 h-20 z', 80, 30, 30],
  ['M0 0 C0 40 60 40 60 0', 95.15, 30, 30],
  ['M0 0 Q30 60 60 0', 88.74, 30, 30],
  ['M-50,0 A50,50 0 0 1 50,0', Math.PI * 50, 0, -50],
  ['M-50,0 a50 50 0 1 0 100 0', Math.PI * 50, 0, 50],
  ['M-50,0a50 50 0 01100 0', Math.PI * 50, 0, -50],
  // Too small to reach: it is made just large enough.
  ['M-50,0 A20,20 0 0 1 50,0', Math.PI * 50, 0, -50],
  ['M0 0 C0 20 20 20 20 0 S40 -20 40 0', 80, 20, 0],
  ['m5 5 l10 0 10 0', 20, 15, 5],
];

describe('how long a path is, and where one is along it', () => {
  it.each(SAID)('%s', (d, length, x, y) => {
    const line = along(d);
    expect(Math.abs(line.length - length) / length).toBeLessThan(0.01);
    const half = line.at(line.length / 2);
    expect(Math.hypot(half.x - x, half.y - y)).toBeLessThan(0.6);
  });

  it('can be asked in any order, and stays on the path past its ends', () => {
    const line = along('M0 0 L10 0 L10 10');
    expect(line.at(15)).toEqual({ x: 10, y: 5 });
    expect(line.at(5)).toEqual({ x: 5, y: 0 });
    expect(line.at(99)).toEqual({ x: 10, y: 10 });
    expect(line.at(-3)).toEqual({ x: 0, y: 0 });
    expect(along('').length).toBe(0);
  });
});
