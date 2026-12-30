/** While a story plays the table is drawn at a few sizes, and only slid and made smaller in between. */
import { describe, expect, it } from 'vitest';
import { steppedDrawing } from '../src/stepped.ts';

/** How far a window of 1920 x 1080 sees: further, the further off, as the lens leans back. */
const reachOf = (zoom: number) => 1101 * (1 + 0.6 / (1 + zoom * 4));

describe('the table in steps', () => {
  it('covers what the window sees, and is never drawn smaller than it is seen', () => {
    for (let i = 0; i < 4000; i++) {
      const zoom = 0.03 * 1.0015 ** i;
      const camera = { x: Math.sin(i / 90) * 9000, y: Math.cos(i / 70) * 5000 };
      const d = steppedDrawing(camera, zoom, reachOf);
      const times = zoom / d.zoom;
      expect(times).toBeLessThanOrEqual(1 + 1e-6);
      expect(times).toBeGreaterThan(0.7);
      const half = (d.side / 2) * times;
      const need = reachOf(zoom);
      expect(half - Math.abs(d.x - camera.x) * zoom).toBeGreaterThanOrEqual(need);
      expect(half - Math.abs(d.y - camera.y) * zoom).toBeGreaterThanOrEqual(need);
    }
  });

  it('is drawn anew a few times in a zoom, not in every picture', () => {
    const drawn = new Set<string>();
    for (let zoom = 0.5; zoom < 2.5; zoom *= 1.004)
      drawn.add(JSON.stringify(steppedDrawing({ x: 300, y: 200 }, zoom, reachOf)));
    expect(drawn.size).toBeLessThanOrEqual(6);
  });

  it('goes by the camera alone', () => {
    const at = () => steppedDrawing({ x: 812.5, y: -77 }, 0.73, reachOf);
    expect(at()).toEqual(at());
  });
});
