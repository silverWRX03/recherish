import { describe, expect, it } from 'vitest';
import { coats, hexOf, rgbOf } from '../src/show/made/coats.ts';
import {
  blank,
  type Canvas,
  pressClay,
  type Rgb,
  type Shape,
  washOver,
} from '../src/show/made/paint.ts';
import { field, soften } from '../src/show/made/pixels.ts';
import { inSteps } from '../src/show/runners.ts';

const SIDE = 160;
const PAINT = { clay: pressClay, watercolor: washOver } as const;
const MADE = ['clay', 'watercolor'] as const;

/** A round spot in the middle of the picture. */
function spot(color: string, r: number): Shape {
  const covers = field(SIDE, SIDE);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const d = r - Math.hypot(x - SIDE / 2, y - SIDE / 2);
      covers.v[y * SIDE + x] = Math.min(1, Math.max(0, d + 0.5));
    }
  }
  return { x: 0, y: 0, covers, every: 1, color: rgbOf(color), solid: 1 };
}

/** Its color on the whole, as an eye a few steps away sees it: every dot within `r` of the middle. */
function onTheWhole(on: Canvas, r: number): Rgb {
  const sum = [0, 0, 0, 0];
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      if (Math.hypot(x - SIDE / 2, y - SIDE / 2) > r) continue;
      const i = y * SIDE + x;
      for (let n = 0; n < 3; n++) sum[n] = (sum[n] as number) + (on.rgb[i * 3 + n] as number);
      sum[3] = (sum[3] as number) + (on.a[i] as number);
    }
  }
  return [0, 1, 2].map((n) => (sum[n] as number) / (sum[3] as number)) as unknown as Rgb;
}

const apart = (a: Rgb, b: Rgb) => Math.max(...a.map((v, n) => Math.abs(v - (b[n] as number))));

describe('a drawing in clay or watercolor', () => {
  // From the lightest skin that can be chosen to the darkest, and two teams' colors.
  it.each(['#f6d5bd', '#e2ad86', '#c78a5e', '#a9693f', '#7a5038', '#4a2e20', '#c8202f', '#14284a'])(
    'keeps the color that was chosen: %s',
    (color) => {
      for (const made of MADE) {
        const on = blank(SIDE, SIDE);
        PAINT[made](on, spot(color, 62), 1.2);
        const off = apart(onTheWhole(on, 58), rgbOf(color));
        expect(off, `${made}: ${hexOf(onTheWhole(on, 58))}`).toBeLessThan(16);
      }
    },
  );

  it('is the same picture every time', () => {
    for (const made of MADE) {
      const [a, b] = [blank(SIDE, SIDE), blank(SIDE, SIDE)];
      PAINT[made](a, spot('#c8202f', 50), 1);
      PAINT[made](b, spot('#c8202f', 50), 1);
      expect(Buffer.from(a.rgb.buffer).equals(Buffer.from(b.rgb.buffer))).toBe(true);
    }
  });

  it('is modelled: clay has a light and a dark side, a wash is darker at its rim', () => {
    const clay = blank(SIDE, SIDE);
    pressClay(clay, spot('#a9693f', 60), 1.2);
    const bright = (on: Canvas, x: number, y: number) => {
      let all = 0;
      for (let j = -3; j <= 3; j++)
        for (let i = -3; i <= 3; i++)
          all += on.rgb[((SIDE / 2 + y + j) * SIDE + SIDE / 2 + x + i) * 3] as number;
      return all / 49;
    };
    expect(bright(clay, -36, -42)).toBeGreaterThan(bright(clay, 36, 42) + 20);
    const wash = blank(SIDE, SIDE);
    washOver(wash, spot('#a9693f', 60), 1.2);
    const rim = [0, 1, 2, 3].map((n) => {
      const a = (n * Math.PI) / 2;
      return bright(wash, Math.round(Math.cos(a) * 53), Math.round(Math.sin(a) * 53));
    });
    expect(rim.reduce((a, b) => a + b) / 4).toBeLessThan(bright(wash, 0, 0));
  });

  it('never runs out of its shape', () => {
    for (const made of MADE) {
      const on = blank(SIDE, SIDE);
      PAINT[made](on, spot('#14284a', 40), 1);
      let beyond = 0;
      for (let y = 0; y < SIDE; y++)
        for (let x = 0; x < SIDE; x++)
          if (Math.hypot(x - SIDE / 2, y - SIDE / 2) > 48)
            beyond = Math.max(beyond, on.a[y * SIDE + x] as number);
      expect(beyond, made).toBe(0);
    }
  });
});

describe("a line's coats", () => {
  const stroke = { color: '#d8638f', width: 100, offset: 0, texture: 'smooth' } as Parameters<
    typeof coats
  >[0][number];

  it('leaves a line of paper as it is', () => {
    const look = [stroke];
    expect(coats(look, undefined)).toBe(look);
  });

  it('rolls it in clay, each coat narrower and nearer to the light, and washes it in watercolor', () => {
    const clay = coats([stroke], 'clay').filter((c) => c.color.length === 7);
    for (const [i, c] of clay.slice(1, -1).entries()) {
      expect(c.width).toBeLessThan((clay[i] as typeof c).width);
      expect(c.lean).toBeGreaterThan((clay[i] as typeof c).lean as number);
    }
    expect(clay.at(-1)?.texture).toBe('prints');
    expect(coats([stroke], 'watercolor').at(-1)).toMatchObject({
      texture: 'wash',
      color: '#d8638f',
    });
    for (const made of MADE)
      for (const c of coats([stroke], made)) expect(c.width).toBeLessThan(120);
  });

  it('leaves what can be seen through, and what is broken up, alone', () => {
    const [glow, dots] = [
      { ...stroke, color: '#d8638f55' },
      { ...stroke, dash: [10, 10] },
    ];
    for (const made of MADE) expect(coats([glow, dots], made)).toEqual([glow, dots]);
  });
});

describe('clay moves', () => {
  it('twelve pictures a second, whatever is asked first', () => {
    const seen = new Set<number>();
    for (let f = 0; f < 60; f++) seen.add(inSteps(3 + f / 60));
    expect(seen.size).toBe(12);
    expect(inSteps(3.04)).toBe(3);
    // On the very moment of a picture it is that picture, not the one before.
    for (let n = 0; n < 200; n++) expect(inSteps(n / 12)).toBeCloseTo(n / 12, 9);
  });
});

describe('softening', () => {
  it('keeps as much as there was', () => {
    const f = field(64, 64);
    f.v[32 * 64 + 32] = 100;
    const all = soften(f, 5).v.reduce((a, b) => a + b, 0);
    expect(all).toBeCloseTo(100, 1);
  });
});
