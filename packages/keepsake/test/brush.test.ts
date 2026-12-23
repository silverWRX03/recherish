import { describe, expect, it } from 'vitest';
import { blend } from '../src/show/brush.ts';

describe('mixing two colors', () => {
  it('goes from one to the other', () => {
    expect(blend('#000000', '#ffffff', 0)).toBe('rgb(0,0,0)');
    expect(blend('#4f9a3f', '#428a37', 1)).toBe('rgb(66,138,55)');
    expect(blend('#4f9a3f', '#4f9a3f', 0, 0.5)).toBe('rgba(79,154,63,0.500)');
  });

  it('takes a mixed color as well as a plain one', () => {
    const mixed = blend('#ffffff', '#000000', 0.2);
    expect(blend(mixed, mixed, 0)).toBe(mixed);
    expect(blend(mixed, '#000000', 0, 0.4)).toBe('rgba(204,204,204,0.400)');
    expect(blend(blend('#ffffff', '#000000', 0.2, 0.3), '#000000', 0)).toBe(mixed);
  });
});
