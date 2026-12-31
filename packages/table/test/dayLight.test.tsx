/** Remembrance: the light of a day over the wall, a candle at the end, and pressed flowers. */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CandleLight, candleAt, type Day, flame, WindowLight } from '../src/DayLight.tsx';
import { PRESSED, pressedSvg } from '../src/pressed.ts';

const wall = { minX: 0, minY: 0, maxX: 5200, maxY: 3000 };
const day = (gone: number, lasts = 240): Day => ({ gone, t: gone * lasts, lasts, wall });
/** How bright the window of one color is, 0 where it isn't there. */
const bright = (html: string, color: string) => {
  const img = html.split('<img').find((part) => part.includes(color)) ?? '';
  return Number(/opacity:([\d.e-]+)/.exec(img)?.[1] ?? 0);
};
const drawn = (gone: number, lasts?: number) => {
  const html = renderToStaticMarkup(
    <WindowLight
      day={day(gone, lasts)}
      camera={{ x: 0, y: 0, zoom: 1, rotationDeg: 0 } as never}
      zoom={1}
    />,
  );
  return {
    x: Number(/translate\((-?[\d.]+)px/.exec(html)?.[1]),
    pale: bright(html, 'fffef8'),
    gold: bright(html, 'ffd98f'),
  };
};

describe('the light of a day', () => {
  it('moves so slowly that nobody sees it move', () => {
    for (const lasts of [60, 240, 2700]) {
      const [a, b] = [drawn(0, lasts), drawn(1, lasts)];
      expect(b.x).toBeGreaterThan(a.x);
      expect((b.x - a.x) / lasts).toBeLessThanOrEqual(2.41);
      // Nor does it ever leave the wall.
      expect(b.x).toBeLessThan(wall.maxX);
    }
  });

  it('is pale in the morning, gold in the evening, and nearly gone at the end', () => {
    const [morning, evening, last] = [drawn(0.05), drawn(0.8), drawn(1)];
    expect(morning.pale).toBeGreaterThan(0.5);
    expect(morning.gold).toBe(0);
    expect(evening.gold).toBeGreaterThan(evening.pale);
    expect(last.pale + last.gold).toBeLessThan(0.2);
    // One never takes the other's place at once.
    for (let k = 0; k < 1; k += 0.004) {
      const [a, b] = [drawn(k), drawn(k + 0.004)];
      expect(Math.abs(a.pale - b.pale) + Math.abs(a.gold - b.gold)).toBeLessThan(0.04);
    }
  });

  it('a flame hardly moves, and no jump is in it', () => {
    let before = flame(0);
    for (let t = 0; t < 120; t += 1 / 30) {
      const now = flame(t);
      expect(Math.abs(now - 1)).toBeLessThan(0.11);
      expect(Math.abs(now - before)).toBeLessThan(0.02);
      before = now;
    }
  });

  it('a candle is seen as the light goes, and never by day', () => {
    expect(candleAt(0.3)).toBe(0);
    expect(candleAt(0.7)).toBeGreaterThan(0);
    expect(candleAt(1)).toBe(1);
    const lit = (t: number) =>
      Number(/opacity:([\d.]+)/.exec(renderToStaticMarkup(<CandleLight t={t} lit={1} />))?.[1]);
    for (let t = 0; t < 60; t += 0.7) {
      expect(lit(t)).toBeGreaterThan(0.75);
      expect(lit(t)).toBeLessThanOrEqual(1);
    }
  });
});

describe('pressed flowers', () => {
  it.each(PRESSED)('%s is the same for the same seed, and another for another', (kind) => {
    expect(pressedSvg(kind, 3)).toBe(pressedSvg(kind, 3));
    expect(pressedSvg(kind, 3)).not.toBe(pressedSvg(kind, 4));
    expect(pressedSvg(kind, 3)).not.toMatch(/NaN|undefined/);
  });
});
