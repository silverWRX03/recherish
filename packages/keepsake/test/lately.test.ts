/** What is kept of the keepsakes watched lately: watching one again starts at once, and an evening fills no memory. */
import { describe, expect, it } from 'vitest';
import { Lately } from '../src/show/lately.ts';

const holding = (room: number) => new Lately<string>(room, (one) => one.length);

describe('what was painted lately', () => {
  it('is there again for whoever watches the same keepsake', () => {
    const kept = holding(100);
    for (const name of ['grass', 'boards', 'ice']) kept.set(name, name);
    expect(['grass', 'boards', 'ice'].map((name) => kept.get(name))).toEqual([
      'grass',
      'boards',
      'ice',
    ]);
  });

  it('never takes up more than its room, however many things are tried on', () => {
    const kept = holding(50);
    const names = Array.from({ length: 200 }, (_, i) => `favorite ${i}`);
    for (const name of names) kept.set(name, 'x'.repeat(10));
    const left = names.filter((name) => kept.get(name) !== undefined);
    expect(left).toEqual(names.slice(-5));
  });

  it('lets go first of what nobody asked for the longest', () => {
    const kept = holding(30);
    for (const name of ['first', 'second', 'third']) kept.set(name, 'x'.repeat(10));
    kept.get('first');
    kept.set('fourth', 'x'.repeat(10));
    expect(kept.get('first')).toBeDefined();
    expect(kept.get('second')).toBeUndefined();
  });

  it('keeps the newest even if it alone is larger than the room, and counts one painted anew only once', () => {
    const kept = holding(30);
    kept.set('small', 'x');
    kept.set('huge', 'x'.repeat(99));
    expect(kept.get('huge')).toBeDefined();
    expect(kept.get('small')).toBeUndefined();
    for (let i = 0; i < 9; i++) kept.set('again', 'x'.repeat(10));
    kept.set('beside it', 'x'.repeat(10));
    expect(kept.get('again')).toBeDefined();
  });
});
