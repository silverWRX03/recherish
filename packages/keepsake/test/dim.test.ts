import { describe, expect, it } from 'vitest';
import { type Card, laidAs, type Piece, seenRound, WHOLE } from '../src/show/dim.ts';

const SOFT = 5;
const WINDOW = { x: 960, y: 540 };
const HALF = WINDOW.x * 2.4;
const MIDDLE = { x: 3000, y: 1200 };

/** A window that looks straight down on the ground, turned as the camera is, and a card near its middle. */
function look(card: Partial<Card>, zoom = 2, turn = 0) {
  const camera = { ...MIDDLE, zoom, rotationDeg: turn };
  const r = (turn * Math.PI) / 180;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const [x, y] = [((i as number) * WINDOW.x) / zoom, ((j as number) * WINDOW.y) / zoom];
    return {
      x: MIDDLE.x + Math.cos(r) * x - Math.sin(r) * y,
      y: MIDDLE.y + Math.sin(r) * x + Math.cos(r) * y,
    };
  });
  const all = {
    ...MIDDLE,
    rotationDeg: turn,
    width: 400,
    height: 300,
    foot: 0,
    scale: 1,
    lift: 1,
    rough: false,
    ...card,
  };
  return { pieces: seenRound(all, camera, zoom, MIDDLE, corners, HALF, SOFT), card: all, zoom };
}

/** Whether a dot of the window lies well within the card: there nobody sees what is behind it. */
function covered({ card, zoom }: ReturnType<typeof look>, x: number, y: number, by: number) {
  const r = (-card.rotationDeg * Math.PI) / 180;
  const [dx, dy] = [x - (card.x - MIDDLE.x) * zoom, y - (card.y - MIDDLE.y) * zoom];
  const px = Math.cos(r) * dx - Math.sin(r) * dy;
  const py = Math.sin(r) * dx + Math.cos(r) * dy;
  const large = card.scale * zoom;
  return (
    Math.abs(px) < (card.width / 2) * large - by &&
    py > (-card.height / 2) * large - 6 * large + by &&
    py < (card.height / 2 + card.foot) * large - by
  );
}

const on = (pieces: readonly Piece[], x: number, y: number, by = 0) => {
  const [i, j] = [x, y].map((v) => (v + HALF) / (2 * HALF)) as [number, number];
  const k = by / (2 * HALF);
  return pieces.some((p) => i >= p.x0 + k && i <= p.x1 - k && j >= p.y0 + k && j <= p.y1 - k);
};

/** Every dot of the window that isn't under the card has the shade on it, and none has it twice. */
function check(it: ReturnType<typeof look>) {
  for (let x = -WINDOW.x; x <= WINDOW.x; x += 20)
    for (let y = -WINDOW.y; y <= WINDOW.y; y += 20) {
      if (!covered(it, x, y, 2)) expect(on(it.pieces, x, y), `${x}, ${y}`).toBe(true);
      const over = it.pieces.filter((p) => on([p], x, y, 0.01));
      expect(over.length).toBeLessThan(2);
    }
}

describe('the shade behind a held photo', () => {
  it('is all there round a photo that is seen whole', () => {
    const seen = look({ width: 500, height: 400 });
    expect(seen.pieces).toBe(WHOLE);
    check(seen);
  });

  it('is two strips beside a movie higher than the window, and nothing of it is missing', () => {
    for (const turn of [0, 2, -3]) {
      const seen = look({ width: 700, height: 640, foot: 60 }, 2, turn);
      expect(seen.pieces).toHaveLength(2);
      check(seen);
    }
  });

  it('goes on under the movie, so that it is as soft along its edge as anywhere', () => {
    const { pieces } = look({ width: 700, height: 640 });
    const edge = 700 * (1 + 0.02);
    for (const side of [-1, 1]) expect(on(pieces, side * (edge - 3 * SOFT), 0)).toBe(true);
  });

  it('is above and below a movie wider than the window', () => {
    const seen = look({ width: 1100, height: 400 });
    expect(seen.pieces).toHaveLength(2);
    check(seen);
  });

  it('is on one side only where the movie covers the other', () => {
    const seen = look({ x: MIDDLE.x + 300, width: 1000, height: 700 });
    expect(seen.pieces).toHaveLength(1);
    check(seen);
  });

  it('is not painted at all behind a movie that covers the window', () => {
    expect(look({ width: 1200, height: 800 }).pieces).toHaveLength(0);
  });

  it('is never open at a corner of a movie that lies askew', () => {
    for (const askew of [1, 3, 6, 12, 30])
      for (const height of [560, 600, 700]) check(look({ width: 800, height, rotationDeg: askew }));
  });

  it('keeps its place and its picture when only a strip of it is there', () => {
    const [whole] = WHOLE as readonly [Piece];
    expect(laidAs(whole, 200)).toMatchObject({ left: '-100px', width: '200px' });
    const strip = laidAs({ at: 'after', x0: 0.75, x1: 1, y0: 0, y1: 1 }, 200);
    // It begins three quarters of the way along, and so does what is painted on it and what it turns round.
    expect(strip).toMatchObject({
      left: '50px',
      width: '50px',
      backgroundPosition: '-150px 0px',
      transformOrigin: '-50px 100px',
    });
  });
});
