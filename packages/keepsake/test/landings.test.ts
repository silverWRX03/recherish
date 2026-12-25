import { describe, expect, it } from 'vitest';
import { comeAndGo, thereFrom } from '../src/show/line.ts';

describe('what comes and goes where a hop comes down', () => {
  it('rings out: not there before the hit, then wider and fainter until it is gone', () => {
    expect(comeAndGo('rings', -0.01)).toBeNull();
    const [soon, later] = [comeAndGo('rings', 0.1), comeAndGo('rings', 0.7)];
    expect(later?.size).toBeGreaterThan(soon?.size ?? 9);
    expect(later?.clear).toBeLessThan(soon?.clear ?? 0);
    expect(comeAndGo('rings', 1)).toBeNull();
  });

  it('is held out in time for the catch, and goes again after it', () => {
    expect(comeAndGo('after', -1)).toBeNull();
    const caught = comeAndGo('after', 0);
    expect(caught?.size).toBeCloseTo(1, 2);
    expect(caught?.clear).toBe(1);
    expect(comeAndGo('after', 0.6)?.clear).toBeLessThan(0.5);
    expect(comeAndGo('after', 1)).toBeNull();
  });

  it('is left behind right where it comes down, and never waits there ahead of the runner', () => {
    expect(thereFrom({ at: 'landings', goes: 'never' }, 2000, 1)).toBe(2000);
    expect(thereFrom({ at: 'landings', goes: 'rings' }, 2000, 1)).toBe(1380);
    expect(thereFrom({ at: 'leaps', goes: 'never' }, 2000, 2)).toBe(760);
    expect(thereFrom({ at: 'leaps', goes: 'never' }, 300, 1)).toBe(0);
  });
});
