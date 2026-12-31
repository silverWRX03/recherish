import { describe, expect, it } from 'vitest';
import { coats, hexOf, rgbOf } from '../src/show/made/coats.ts';
import { stringsFromAfar } from '../src/show/made/laid.ts';
import {
  blank,
  type Canvas,
  pressClay,
  type Rgb,
  type Shape,
  washOver,
} from '../src/show/made/paint.ts';
import { type Field, field, soften } from '../src/show/made/pixels.ts';
import { inSteps } from '../src/show/runners.ts';

const SIDE = 160;
/** All of a wash at once. */
const washes = (...of: Parameters<typeof washOver>): void => {
  for (const _ of washOver(...of));
};
const PAINT = { clay: pressClay, watercolor: washes } as const;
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

  it('is the same picture where the empty places are passed over', () => {
    // Told that there is something everywhere, nothing is passed over.
    const everywhere = (s: Shape): Shape => {
      s.covers.area = Array.from({ length: Math.ceil(SIDE / 16) }, () => [0, SIDE]);
      return s;
    };
    for (const made of MADE)
      for (const r of [3, 30, 78]) {
        const [a, b] = [blank(SIDE, SIDE), blank(SIDE, SIDE)];
        PAINT[made](a, spot('#c8202f', r), 1);
        PAINT[made](b, everywhere(spot('#c8202f', r)), 1);
        const off = a.rgb.reduce((far, v, i) => Math.max(far, Math.abs(v - (b.rgb[i] ?? 0))), 0);
        expect(off, `${made}, ${r} dots`).toBeLessThan(0.01);
      }
  });

  it('lets a glow fade away, with no rim and nothing pressed into it', () => {
    const fades = (x: number, y: number) =>
      Math.max(0, 1 - Math.hypot(x - SIDE / 2, y - SIDE / 2) / 60);
    for (const made of MADE) {
      const on = blank(SIDE, SIDE);
      PAINT[made](on, { ...spot('#ffe9a8', 60), fades }, 1);
      const row = Array.from({ length: 60 }, (_, d) => on.a[(SIDE / 2) * SIDE + SIDE / 2 + d] ?? 0);
      expect(row[0], made).toBeGreaterThan(0.9);
      for (const [d, a] of row.entries()) if (d) expect(a).toBeLessThanOrEqual(row[d - 1] ?? 0);
      expect(row[58], made).toBeLessThan(0.05);
      expect(apart(onTheWhole(on, 30), rgbOf('#ffe9a8')), made).toBeLessThan(1);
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
    washes(wash, spot('#a9693f', 60), 1.2);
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
    expect(clay.at(-1)?.texture).toBe('lumps');
    expect(coats([stroke], 'watercolor').at(-1)).toMatchObject({
      texture: 'wash',
      color: '#d8638f',
    });
    // All but its shadow, which can be seen through and reaches further.
    for (const made of MADE)
      for (const c of coats([stroke], made).filter((c) => c.color.length === 7))
        expect(c.width).toBeLessThan(120);
  });

  it('leaves what can be seen through, and what is broken up, alone', () => {
    const [glow, dots] = [
      { ...stroke, color: '#d8638f55' },
      { ...stroke, dash: [10, 10] },
    ];
    for (const made of MADE) expect(coats([glow, dots], made)).toEqual([glow, dots]);
  });

  it('bends a small drawing out of wire, or lays it in satin cord, which has no glint', () => {
    const glint = (of?: 'cord') =>
      coats([stroke], 'real', true, of).filter((c) => c.color.startsWith('#ffffff'));
    expect(glint()).toHaveLength(1);
    expect(glint('cord')).toHaveLength(0);
  });

  it('writes in chalk where the thing itself is a board or a sheet of paper', () => {
    expect(coats([stroke], 'real', false, 'chalk')).toEqual([{ ...stroke, texture: 'chalk' }]);
  });
});

describe('strings seen from across the room', () => {
  const string = (offset: number, width: number, color = '#ecd09a') =>
    ({ color, width, offset, start: 0, ends: 'cut', texture: 'smooth' }) as Parameters<
      typeof coats
    >[0][number];

  it('are as many as there are, each nearly touching the next, however each was drawn', () => {
    const drawn = [-39, -13, 13, 39].flatMap((at) => [
      string(at, 27, '#33190cff'),
      string(at, 20),
      string(at - 4, 7, '#fffaf0'),
    ]);
    const far = stringsFromAfar([string(11, 116, '#1c060f44'), ...drawn], '#f0cf93');
    const top = far.slice(-4);
    expect(top.map((c) => c.offset)).toEqual([-39, -13, 13, 39]);
    const wide = Math.max(...far.filter((c) => c.offset === 39).map((c) => c.width));
    expect(wide).toBeGreaterThan(26 * 0.8);
    expect(wide).toBeLessThan(26);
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
  /** The plain way: the middle of all those around each dot, along the rows and then down. */
  const plainly = (f: Field, radii: number[]): Float32Array => {
    let v = f.v;
    for (const r of radii)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const from = v;
        v = from.map((_, i) => {
          let sum = 0;
          for (let k = -r; k <= r; k++) {
            const x = Math.min(f.w - 1, Math.max(0, (i % f.w) + k * dx));
            const y = Math.min(f.h - 1, Math.max(0, Math.floor(i / f.w) + k * dy));
            sum += from[y * f.w + x] as number;
          }
          return sum / (r * 2 + 1);
        });
      }
    return v;
  };

  it('is the same with the empty places passed over, up to the very edges', () => {
    const f = field(150, 90);
    // In a corner, along an edge, and alone in the middle.
    for (let y = 0; y < 9; y++) for (let x = 0; x < 20; x++) f.v[y * 150 + x] = 1;
    for (let y = 50; y < 90; y++) f.v[y * 150 + 149] = 0.5;
    f.v[45 * 150 + 70] = 3;
    const soft = soften({ ...f, v: f.v.slice() }, 3).v;
    // Three boxes as wide as a lens of 3 dots: 5, 5 and 7 across.
    const plain = plainly(f, [2, 2, 3]);
    const off = soft.reduce((far, v, i) => Math.max(far, Math.abs(v - (plain[i] as number))), 0);
    expect(off).toBeLessThan(1e-4);
  });

  it('keeps as much as there was', () => {
    const f = field(64, 64);
    f.v[32 * 64 + 32] = 100;
    const all = soften(f, 5).v.reduce((a, b) => a + b, 0);
    expect(all).toBeCloseTo(100, 1);
  });
});
