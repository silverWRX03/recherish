import { describe, expect, it } from 'vitest';
import { dashes } from '../src/show/strokes.ts';

const same = (d: number) => d;

describe('a broken stroke', () => {
  it('cut off, starts with no length at all where a gap comes first', () => {
    expect(dashes([10, 30], 0, 20, 100, same)).toEqual({
      array: '0 40.0 10.0 30.0 10.0 99999',
      offset: '0',
    });
  });

  it('with round ends starts further along instead: even no length at all would be a dot', () => {
    const { array, offset } = dashes([1, 39], 0, 20, 100, same, true);
    expect(array).toBe('1.0 39.0 1.0 99999');
    expect(offset).toBe('-40.0');
  });

  it('with nothing to draw yet, draws nothing, not even a round end', () => {
    expect(dashes([1, 99], 50, 0, 40, same, true)).toEqual({ array: '0 99999', offset: '-50000' });
  });
});
