import { describe, expect, it } from 'vitest';
import { type Board, floorOf, type Laying } from '../src/show/floors.ts';

const ALL: Laying[] = ['strips', 'herringbone', 'parquet', 'decks'];

/** How far inside a board a place is; less than nothing outside it. */
function inside(b: Board, x: number, y: number): number {
  const a = (b.deg * Math.PI) / 180;
  const [dx, dy] = [x - b.x, y - b.y];
  const u = dx * Math.cos(a) + dy * Math.sin(a);
  const v = dy * Math.cos(a) - dx * Math.sin(a);
  return Math.min(u, b.long - u, v, b.wide - v);
}

describe('a floor of boards', () => {
  it.each(ALL)('%s: every place lies on one board, and both ways to ask say the same', (name) => {
    const { side, boards, at } = floorOf(name);
    const out = new Float64Array(4);
    for (let i = 0; i < 400; i++) {
      const [x, y] = [((i * 0.61803) % 1) * side, ((i * 0.75488) % 1) * side];
      const on = boards.flatMap((b) =>
        [-1, 0, 1].flatMap((dx) =>
          [-1, 0, 1].flatMap((dy) => {
            const deep = inside(b, x + dx * side, y + dy * side);
            return deep > 1e-6 ? [{ b, deep }] : [];
          }),
        ),
      );
      at(x, y, out);
      if ((out[0] as number) < 1e-6) continue;
      expect(on).toHaveLength(1);
      expect(on[0]?.b.tone).toBe(out[1]);
      expect(on[0]?.deep).toBeCloseTo(out[0] as number, 6);
    }
  });

  it.each(ALL)('%s repeats without a seam', (name) => {
    const { side, at } = floorOf(name);
    const [here, there] = [new Float64Array(4), new Float64Array(4)];
    for (let i = 0; i < 200; i++) {
      const [x, y] = [((i * 0.61803) % 1) * side, ((i * 0.75488) % 1) * side];
      at(x, y, here);
      // Right on an edge either board will do.
      if ((here[0] as number) < 1e-6) continue;
      at(x + side, y - side, there);
      for (let n = 0; n < 4; n++) expect(there[n]).toBeCloseTo(here[n] as number, 6);
    }
  });

  it.each(ALL)('%s: its boards cover the square once', (name) => {
    const { side, boards } = floorOf(name);
    const all = boards.reduce((sum, b) => sum + b.long * b.wide, 0);
    expect(all).toBeCloseTo(side * side, 3);
  });
});
