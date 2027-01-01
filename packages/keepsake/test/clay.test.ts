import type { Favorite } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { EACH, extent, type Painted, type Stretch, Way } from '../src/show/foil.ts';
import { blownUp, thicker } from '../src/show/made/clay.ts';
import { hexOf, rgbOf } from '../src/show/made/coats.ts';
import type { Rgb } from '../src/show/made/paint.ts';
import { type Outline, piecesOf } from '../src/show/made/pieces.ts';
import { type Field, field } from '../src/show/made/pixels.ts';
import { halfAt, lanesAt, type Roll, rolling, rollOf } from '../src/show/made/roll.ts';

const ACROSS = 60;
/** A box on a small picture, as one shape of a drawing. */
const block = (
  color: string,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  more: Partial<Outline> = {},
): Outline => {
  const dots: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) dots.push(y * ACROSS + x);
  return {
    dots: Uint32Array.from(dots),
    color: () => rgbOf(color),
    solid: 1,
    blurred: false,
    ...more,
  };
};
const colors = (all: readonly Outline[]) =>
  piecesOf(all, ACROSS).map((p) => p.color && hexOf(p.color));

describe('which shapes are a piece of clay', () => {
  it('finds one piece of brass in the stripes of its shine', () => {
    const tube = [
      block('#8f5a14', [2, 10, 58, 34]),
      block('#cf9029', [2, 13, 58, 30]),
      block('#f3c659', [2, 14, 58, 19]),
    ];
    const pieces = piecesOf(tube, ACROSS);
    expect(pieces.map((p) => p.of)).toEqual([[0, 1, 2]]);
    // In the color there is most of, and it shines.
    expect(hexOf(pieces[0]?.color as Rgb)).toBe('#cf9029');
    expect(pieces[0]?.shines).toBeGreaterThan(0.3);
  });

  it('keeps what has a color of its own: a string on wood', () => {
    const wood = block('#a4561f', [2, 5, 58, 45]);
    expect(colors([wood, block('#f6efe2', [2, 20, 58, 23])])).toEqual(['#a4561f', '#f6efe2']);
  });

  it('leaves out a shade and a glint, which clay has of itself', () => {
    const shirt = block('#1f4aa8', [5, 5, 50, 45]);
    const shade = block('#000000', [30, 5, 50, 45], { solid: 0.3 });
    expect(colors([shirt, shade])).toEqual(['#1f4aa8']);
    // On the empty ground it is a glow, and stays as it was drawn.
    expect(colors([block('#ffd471', [5, 5, 50, 45], { blurred: true })])).toEqual([undefined]);
  });

  it('leaves out the dark line round something', () => {
    const rim = block('#1a0e08', [4, 4, 46, 46]);
    expect(colors([rim, block('#d4202c', [6, 6, 44, 44])])).toEqual(['#d4202c']);
  });

  it('joins a forearm to the arm it goes on from, and not a sleeve', () => {
    const arm = block('#7a5038', [2, 20, 30, 30]);
    const on = (color: string) => piecesOf([arm, block(color, [24, 20, 56, 30])], ACROSS)[1]?.joins;
    expect(on('#7a5038')).toBe(true);
    expect(on('#c8202f')).toBe(false);
  });
});

describe('a shape blown up', () => {
  const shaped = (inside: (x: number, y: number) => boolean): Field => {
    const f = field(200, 200);
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 200; x++) f.v[y * 200 + x] = inside(x, y) ? 1 : 0;
    return f;
  };
  const at = (f: Field, x: number, y: number) => f.v[y * f.w + x] as number;

  it('is half a roll over a stripe, about as high as half its width', () => {
    const up = blownUp(shaped((x, y) => Math.abs(y - 100) <= 20 && x > 3 && x < 197));
    expect(at(up, 100, 100)).toBeGreaterThan(20 * 0.93);
    expect(at(up, 100, 100)).toBeLessThan(21 * 1.35);
    // Half way to its edge it is as high as a circle is there.
    expect(at(up, 100, 110) / at(up, 100, 100)).toBeCloseTo(Math.sqrt(0.75), 1);
  });

  it('is a dome over a disc, and nothing outside of it', () => {
    const up = blownUp(shaped((x, y) => Math.hypot(x - 100, y - 100) <= 60));
    expect(at(up, 100, 100) / 60).toBeGreaterThan(0.66);
    expect(at(up, 100, 100) / 60).toBeLessThan(0.85);
    expect(at(up, 100, 165)).toBe(0);
  });
});

type Strokes = Favorite['line']['strokes'];
const stroke = (
  color: string,
  width: number,
  more: Partial<Strokes[number]> = {},
): Strokes[number] => ({
  color,
  width,
  offset: 0,
  start: 0,
  ends: 'cut',
  texture: 'smooth',
  ...more,
});
const made = (...strokes: Strokes[number][]) => rollOf(strokes) as Roll;

describe('a line as a roll of clay', () => {
  it('is one roll, without its shadow, its shine and the dark line round it', () => {
    const { strips, half, gaps } = made(
      stroke('#0000004d', 126, { offset: 10 }),
      stroke('#5a3409', 106),
      stroke('#8f5a14', 92),
      stroke('#cf9029', 75, { offset: -4.6 }),
      stroke('#f3c659', 40, { offset: -14.7 }),
      stroke('#fff4cb', 11, { offset: -20 }),
    );
    expect(strips.map((s) => [hexOf(s.color), s.roll])).toEqual([['#cf9029', true]]);
    expect(gaps).toBe(false);
    expect(half).toBeGreaterThan(44);
  });

  it('keeps the stripes and the stitches a ball or a ribbon has', () => {
    const { strips } = made(
      stroke('#fbf6ea', 112),
      stroke('#c8352e', 5, { offset: -34 }),
      stroke('#c8352e', 5, { offset: 34 }),
      stroke('#c8352e', 32, { offset: -34, dash: [8, 24] }),
    );
    expect(strips.map((s) => s.roll)).toEqual([true, false, false, false]);
    expect(strips.filter((s) => s.dash)).toHaveLength(1);
  });

  it('is none where there are only fine strings', () => {
    expect(rollOf([stroke('#f6efe2', 20, { offset: -10 }), stroke('#f6efe2', 20)])).toBeNull();
  });

  it('is round at the end of a round dash and cut at the end of a straight one', () => {
    const strip = (round: boolean) => ({
      color: [0, 0, 0] as Rgb,
      half: 10,
      offset: 0,
      roll: false,
      dash: { pattern: [20, 40], start: 0, period: 60, round },
    });
    expect([5, 19, 30, 65].map((d) => halfAt(strip(false), d))).toEqual([10, 10, 0, 10]);
    expect(halfAt(strip(true), 26)).toBeCloseTo(8);
    expect(halfAt(strip(true), 31)).toBe(0);
    // Before the next one begins it is already there.
    expect(halfAt(strip(true), 54)).toBeCloseTo(8);
  });

  it('knows where there is ground between two bars', () => {
    const bars = made(
      stroke('#dcb27a', 40, { offset: -45 }),
      stroke('#dcb27a', 40, { offset: 45 }),
    );
    expect(bars.gaps).toBe(true);
    const lanes = lanesAt(bars, 0);
    expect(lanes).toHaveLength(2);
    expect(lanes.map((l) => l.off + 0).reduce((a, b) => a + b, 0)).toBeCloseTo(0);
  });
});

describe('the roll laid down', () => {
  const Q = 0.6;
  const GIRTH = 56;
  const straight = (from: number, to: number): Stretch => ({
    from,
    to,
    at: (s) => ({ x: s, y: 0, dx: 1, dy: 0, r: GIRTH }),
    girth: GIRTH,
    q: Q,
    color: () => {
      throw new Error('clay has its own');
    },
  });
  const paint = (roll: Roll, o: Stretch, on: Painted = extent(o)) => {
    const cell = new Float32Array(on.w * on.h * EACH);
    const across = rolling([{ from: 0, to: 1000, roll }], 1)(o, on, cell);
    const way = new Way(o, on.q);
    for (let at = way.next(); at; at = way.next()) across(at, true);
    return { cell, on };
  };
  const one = (color: string) => made(stroke(color, GIRTH * 2));

  it.each(['#cf9029', '#d4202c', '#1f4aa8', '#fbf6ea', '#e88ba8'])(
    'keeps the color that was chosen: %s',
    (color) => {
      // On top, where it looks at who is watching; its sides are in more light and in less.
      const { cell, on: at } = paint(one(color), straight(0, 400));
      const sum = [0, 0, 0, 0];
      for (let y = 0; y < at.h; y++)
        for (let x = 0; x < at.w && Math.abs(y / Q + at.y) < GIRTH * 0.45; x++)
          for (let c = 0; c < 4; c++)
            sum[c] = (sum[c] as number) + (cell[(y * at.w + x) * EACH + c] as number);
      const on = sum.slice(0, 3).map((v) => v / (sum[3] as number)) as unknown as Rgb;
      const off = Math.max(...on.map((v, c) => Math.abs(v - (rgbOf(color)[c] as number))));
      expect(off, hexOf(on)).toBeLessThan(16);
    },
  );

  it('is lighter on the side of the lamp', () => {
    const { cell, on } = paint(one('#1f4aa8'), straight(0, 400));
    const bright = (y: number) => {
      const n = (Math.round((y * GIRTH - on.y) * Q) * on.w + Math.round(200 * Q)) * EACH;
      return (cell[n + 2] as number) / (cell[n + 3] as number);
    };
    expect(bright(-0.6)).toBeGreaterThan(bright(0.6) * 1.3);
  });

  it('is the same picture every time, and shows no seam where two pieces meet', () => {
    const roll = made(
      stroke('#d4202c', GIRTH * 2),
      stroke('#fff1c8', 50, { dash: [1, 80], start: 40, ends: 'round' }),
    );
    const all = extent(straight(0, 600));
    const whole = paint(roll, straight(0, 600), all).cell;
    expect(paint(roll, straight(0, 600), all).cell).toEqual(whole);
    const right = paint(roll, straight(290, 600), all).cell;
    // A few dots in from where it begins, as a piece is painted a little longer than it is seen.
    for (let y = 0; y < all.h; y++) {
      const n = (y * all.w + Math.round((322 - all.x) * Q)) * EACH;
      for (let c = 0; c < 3; c++) {
        const [a, b] = [whole, right].map(
          (v) => (v[n + c] as number) / Math.max(1, v[n + 3] as number),
        ) as [number, number];
        expect(Math.abs(a - b)).toBeLessThan(6);
      }
    }
  });

  it('leaves the ground bare between two bars', () => {
    const bars = made(
      stroke('#dcb27a', 40, { offset: -36 }),
      stroke('#dcb27a', 40, { offset: 36 }),
    );
    const { cell, on } = paint(bars, straight(0, 300));
    const n = (Math.round((0 - on.y) * Q) * on.w + Math.round(150 * Q)) * EACH;
    expect(cell[n + 3]).toBe(0);
  });
});

describe('a thin piece of clay', () => {
  const blends = {
    breath: { kind: 'down' as const, stops: [[0, '#3b1426'] as const, [1, '#3b142666'] as const] },
    brass: { kind: 'down' as const, stops: [[0, '#8a5a12'] as const, [1, '#f4d27aff'] as const] },
  } as unknown as Parameters<typeof thicker>[0];

  it('is rolled thicker where it would break', () => {
    expect(thicker(blends, '#3b1426', 9, 1500)).toBeGreaterThan(5);
    expect(thicker(blends, 'brass', 9, 1500)).toBeGreaterThan(5);
    expect(thicker(blends, '#3b1426', 40, 1500)).toBe(0);
  });

  it('keeps its width where it fades away: lines on a ribbon stay apart', () => {
    expect(thicker(blends, 'breath', 9, 1500)).toBe(0);
  });
});
