import { describe, expect, it } from 'vitest';
import { PIECES } from './pieces.ts';
import { chordsIn, keyOf, perform, tuneIn } from './score.ts';

describe('reading what is written', () => {
  it('knows the notes by their names', () => {
    expect([keyOf('c4'), keyOf('a4'), keyOf('bb3'), keyOf('f#5')]).toEqual([60, 69, 58, 78]);
    expect(() => keyOf('h4')).toThrow('isn');
  });

  it('shares a bar among its chords, or as they say', () => {
    expect(chordsIn('F C7', 4).map((c) => [c.at, c.beats, c.bass])).toEqual([
      [0, 2, 5],
      [2, 2, 0],
    ]);
    expect(chordsIn('Bb:2 Bbm6:1', 3).map((c) => [c.at, c.beats])).toEqual([
      [0, 2],
      [2, 1],
    ]);
    expect(chordsIn('C/E', 4)[0]).toMatchObject({ bass: 4, tones: [0, 4, 7] });
  });

  it('counts the beats of a tune, silence included', () => {
    const { notes, beats } = tuneIn('r:.5 a4:1.5 c5+f5:2!');
    expect(beats).toBe(4);
    expect(notes).toEqual([
      { at: 0.5, beats: 1.5, keys: [69], strong: false },
      { at: 2, beats: 2, keys: [72, 77], strong: true },
    ]);
  });
});

describe.each(PIECES.map((p) => [p.title, p] as const))('%s', (_, piece) => {
  const { notes, beats, doors, lastNote } = perform(piece);

  it('is played the same way every time', () => {
    expect(perform(piece)).toEqual({ notes, beats, doors, lastNote });
  });

  it('stays on the piano, and strikes no key while it is still being struck', () => {
    const last = new Map<number, number>();
    for (const { at, long, key, hard } of notes) {
      expect(key).toBeGreaterThanOrEqual(21);
      expect(key).toBeLessThanOrEqual(108);
      expect(hard > 0 && hard < 1 && long > 0 && at >= 0).toBe(true);
      expect(at - (last.get(key) ?? -1)).toBeGreaterThanOrEqual(0.05);
      last.set(key, at);
    }
  });

  it('has its beats and parts in order, and ends with its last note', () => {
    const rising = (list: readonly number[]) =>
      list.every((v, i) => !i || v > (list[i - 1] as number));
    expect(rising(beats) && rising(doors)).toBe(true);
    expect(doors.length).toBeGreaterThanOrEqual(3);
    expect(doors.at(-1)).toBeLessThan(lastNote);
    expect(lastNote).toBe(Math.max(...notes.map((n) => n.at)));
  });

  it('has no two keys side by side struck together', () => {
    for (const [i, a] of notes.entries()) {
      for (const b of notes.slice(i + 1, i + 12)) {
        if (b.at - a.at < 0.04) expect(Math.abs(a.key - b.key)).not.toBe(1);
      }
    }
  });
});
