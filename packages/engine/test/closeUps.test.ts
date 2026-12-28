import { describe, expect, it } from 'vitest';
import { closeUp, moviePose, printPose, STAGE, upClose } from '../src/index.ts';

const lies = (width: number, height: number, rotationDeg = 0) => ({
  id: 'v',
  x: 500,
  y: -200,
  scale: 0.8,
  rotationDeg,
  base: { width, height },
});
/** How much of the picture the movie itself takes up, across and down. */
const fills = (p: ReturnType<typeof lies>, zoom: number) => [
  ((p.base.width - 22) * 1.035 * p.scale * zoom) / STAGE.width,
  ((p.base.height - 22) * 1.035 * p.scale * zoom) / STAGE.height,
];

describe('up close to a home movie', () => {
  it.each([
    ['wide', 360, 203],
    ['of an old tape', 360, 270],
    ['held upright', 203, 360],
  ])('a movie %s nearly fills the picture and none of it is cut off', (_, w, h) => {
    const p = lies(w, h, 6);
    const [across, down] = fills(p, moviePose(p, STAGE, printPose(p, STAGE)).zoom);
    expect(Math.max(across as number, down as number)).toBeCloseTo(0.94, 6);
    expect(Math.min(across as number, down as number)).toBeLessThan(0.94 + 1e-9);
  });

  it('a tiny old movie is not blown up, and never seen smaller than before', () => {
    const p = lies(360, 270);
    const plain = printPose(p, STAGE);
    expect(moviePose(p, STAGE, plain, { width: 176, height: 132 })).toEqual(plain);
    const { zoom } = moviePose(p, STAGE, plain, { width: 380, height: 285 });
    expect(zoom).toBeGreaterThan(plain.zoom);
    expect(zoom).toBeLessThan(moviePose(p, STAGE, plain).zoom);
  });

  const plain = { x: 0, y: 0, zoom: 2, rotationDeg: 0 };
  const near = { x: 10, y: -4, zoom: 3, rotationDeg: 3 };
  const lasting = (sec: number, close = near) =>
    closeUp('v', plain, close, { start: 10, end: 10 + sec });

  it('goes in once, stands still while it plays, and comes out once', () => {
    const c = lasting(10);
    if (!c) throw new Error('it never goes');
    const zoom = (t: number) => upClose(plain, [c], t).zoom;
    expect(zoom(10)).toBe(2);
    for (let t = 10; t < 13.3; t += 0.02)
      expect(zoom(t + 0.02)).toBeGreaterThanOrEqual(zoom(t) - 1e-9);
    for (let t = 13.3; t < 18.4; t += 0.1) expect(upClose(plain, [c], t)).toEqual(near);
    for (let t = 18.4; t < 21; t += 0.02)
      expect(zoom(t + 0.02)).toBeLessThanOrEqual(zoom(t) + 1e-9);
    // Out again as the movie ends, before the camera sets off for the next photo.
    expect(zoom(20)).toBe(2);
    // Slowly: never faster than a quarter closer in a second.
    for (let t = 10; t < 13.3; t += 0.1) expect(zoom(t + 0.1) / zoom(t)).toBeLessThan(1.03);
  });

  it('takes a short movie quicker, and still stands still for a while', () => {
    const c = lasting(5);
    expect((c?.leaves ?? 0) - (c?.there ?? 0)).toBeGreaterThan(1.4);
  });

  it('leaves a very short movie as it is, and one that is as near already', () => {
    expect(lasting(3)).toBeUndefined();
    expect(lasting(10, { ...plain, zoom: 2.05 })).toBeUndefined();
  });
});
