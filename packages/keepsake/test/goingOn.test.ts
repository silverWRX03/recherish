import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  develop,
  EACH,
  extent,
  foil,
  foilInBits,
  foilPicture,
  GoingOn,
  type Lay,
  type Painted,
  Room,
  rampOf,
  roundEnd,
  type Stretch,
  Way,
} from '../src/show/foil.ts';
import { Ahead, Moments } from '../src/show/made/ahead.ts';
import { brushedOf, brushing } from '../src/show/made/brushed.ts';
import type { Stroke } from '../src/show/made/coats.ts';
import { layingDown } from '../src/show/made/laid.ts';
import { between, fallsOf, weave } from '../src/show/made/pixels.ts';
import { type Roll, rolling, rollOf } from '../src/show/made/roll.ts';

const GIRTH = 40;
const Q = 0.7;
const TIGHT = 52;
const TURN = Math.PI * TIGHT;

/** Straight on, round a bend as tight as the line bends anywhere, and back beside itself. */
const way = (s: number) => {
  if (s < 200) return { x: s, y: 0, dx: 1, dy: 0 };
  if (s > 200 + TURN) return { x: 400 + TURN - s, y: TIGHT * 2, dx: -1, dy: 0 };
  const a = (s - 200) / TIGHT;
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  return { x: 200 + dy * TIGHT, y: TIGHT - dx * TIGHT, dx, dy };
};
/** As it is when its end is at a place: round there, and full from half its width behind it on. */
const upTo = (end: number, from = 0): Stretch => ({
  from,
  to: end,
  at: (s) => ({ ...way(s), r: GIRTH * roundEnd((end - s) / GIRTH) }),
  girth: GIRTH,
  q: Q,
  color: () => [rampOf('#c8202f'), rampOf('#c8202f'), 0],
  seed: 3,
});

const stroke = (color: string, width: number, more: Partial<Stroke> = {}): Stroke => ({
  color,
  width,
  offset: 0,
  start: 0,
  ends: 'cut',
  texture: 'smooth',
  ...more,
});
const striped = [
  stroke('#fbf6ea', GIRTH * 2),
  stroke('#c8352e', 20, { offset: -12, dash: [18, 26] }),
  stroke('#1f4aa8', 9, { offset: 20, dash: [1, 30], ends: 'round' }),
];
/** A ball that is another color at every slope. */
const ball = { side: 64, dots: Uint8ClampedArray.from({ length: 64 * 64 * 4 }, (_, i) => i * 7) };
const run = { from: 0, to: 2000 };
const kinds: [string, Lay][] = [
  ['foil', foil],
  ['clay', rolling([{ ...run, roll: rollOf(striped) as Roll }], 1)],
  ['brass', layingDown(ball, 0.4)],
  [
    'watercolor',
    brushing(
      [{ ...run, line: brushedOf(striped) }],
      1,
      { slow: () => 0.4, dry: () => 0, dipped: () => 0, end: 2000 },
      false,
    ),
  ],
];

const SIDE = 420;
const picture = () =>
  ({ width: SIDE, height: SIDE, data: new Uint8ClampedArray(SIDE * SIDE * 4) }) as ImageData;
const room = (o: Stretch): Painted => ({ ...extent(o), x: -100, y: -100, w: SIDE, h: SIDE });

/** A stretch painted all at once, as a picture. */
function atOnce(o: Stretch, lay: Lay): Uint8ClampedArray {
  const on = room(o);
  const cell = new Float32Array(SIDE * SIDE * EACH);
  const across = lay(o, on, cell);
  const places = new Way(o, on.q);
  for (let at = places.next(); at; at = places.next()) across(at, true);
  const { data } = picture();
  develop(on, cell, data, SIDE, { x0: 0, y0: 0, x1: SIDE, y1: SIDE });
  return data;
}

/** The same as its end goes from one place to the next; what is to be seen at the last one. */
function goingTo(ends: readonly number[], lay: Lay): Uint8ClampedArray {
  const going = new GoingOn();
  const image = picture();
  const shown = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (const end of ends) {
    const o = upTo(end);
    const { part } = going.paint(
      o,
      { key: 'one', done: end - GIRTH - 0.01, reach: () => room(o) },
      lay,
      image,
    );
    // Only this much of it is shown anew, so nothing outside of it may be another.
    for (let y = part.y0; y < part.y1; y++) {
      const [a, b] = [(y * SIDE + part.x0) * 4, (y * SIDE + part.x1) * 4];
      shown.set(image.data.subarray(a, b), a);
    }
  }
  return shown;
}

/** How far two pictures are apart where anything of them is to be seen. */
function apart(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let most = 0;
  for (let n = 0; n < a.length; n += 4) {
    most = Math.max(most, Math.abs((a[n + 3] as number) - (b[n + 3] as number)));
    if (!a[n + 3]) continue;
    for (let c = 0; c < 3; c++)
      most = Math.max(most, Math.abs((a[n + c] as number) - (b[n + c] as number)));
  }
  return most;
}

describe.each(kinds)('the end of a line of %s as it goes on', (_, lay) => {
  const last = 200 + TURN * 0.8;
  const whole = atOnce(upTo(last), lay);

  it('shows the same whichever moment came before', () => {
    expect(whole.some((v) => v > 0)).toBe(true);
    const steps = Array.from({ length: 40 }, (_, i) => 30 + ((last - 30) * i) / 39);
    expect(apart(goingTo(steps, lay), whole), 'picture by picture').toBe(0);
    expect(apart(goingTo([last], lay), whole), 'right there').toBe(0);
    expect(apart(goingTo([60, last], lay), whole), 'from far before').toBe(0);
    expect(apart(goingTo([60, last + 50, last], lay), whole), 'from after it').toBe(0);
    expect(apart(goingTo([last, last, last], lay), whole), 'and again').toBe(0);
  });

  it('leaves no hole in a tight bend', () => {
    // Along its middle, and out to both sides of it as far as it is full.
    for (let s = 20; s < last - GIRTH; s += 3) {
      const p = way(s);
      for (const e of [-0.8, 0, 0.8]) {
        const x = Math.floor((p.x - p.dy * GIRTH * e + 100) * Q);
        const y = Math.floor((p.y + p.dx * GIRTH * e + 100) * Q);
        expect(whole[(y * SIDE + x) * 4 + 3], `${s} along, ${e} across`).toBeGreaterThan(0);
      }
    }
  });
});

describe('a piece of the line', () => {
  /** As much of a canvas as a piece needs: what is put on it can be read again. */
  const sheet = () => {
    const canvas = { width: 0, height: 0, dots: new Uint8ClampedArray(0) };
    const blank = (w: number, h: number) =>
      ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as ImageData;
    const g = {
      createImageData: blank,
      putImageData(from: ImageData, x: number, y: number, dx = 0, dy = 0, w = 1e9, h = 1e9) {
        if (!canvas.dots.length)
          canvas.dots = new Uint8ClampedArray(canvas.width * canvas.height * 4);
        for (let j = dy; j < Math.min(from.height, dy + h, canvas.height - y); j++)
          for (let i = dx; i < Math.min(from.width, dx + w, canvas.width - x); i++) {
            const n = (j * from.width + i) * 4;
            canvas.dots.set(from.data.subarray(n, n + 4), ((y + j) * canvas.width + x + i) * 4);
          }
      },
    };
    return Object.assign(canvas, { getContext: () => g });
  };
  const dotsOf = (e: unknown) => (e as ReturnType<typeof sheet>).dots;
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(kinds)('of %s is the same painted bit by bit and at once', (_, lay) => {
    vi.stubGlobal('document', { createElement: sheet });
    const room = new Room();
    const inBits = (o: Stretch) => {
      const work = foilInBits(o, room, lay);
      let bits = 1;
      let step = work.next();
      for (; !step.done; step = work.next()) bits++;
      return { bits, dots: dotsOf(step.value.canvas) };
    };
    // Another one was painted there before, and nothing of it may be left.
    inBits({ ...upTo(330), seed: 8 });
    const one = upTo(260, 20);
    const { bits, dots } = inBits(one);
    expect(bits).toBeGreaterThan(20);
    expect(dots.some((v) => v > 0)).toBe(true);
    expect(apart(dots, dotsOf(foilPicture(one, lay).canvas))).toBe(0);
  });
});

it('reads a weave row by row as it is between its dots', () => {
  const w = weave('lumps', 7, 2);
  const [x, y] = [(i: number) => i * 0.37 - 60, (i: number) => i * 1.13 + 250];
  const [across, down] = [fallsOf(300, x), fallsOf(40, y)];
  for (let j = 0; j < 40; j += 3)
    for (let i = 0; i < 300; i += 7) {
      const read = between(
        w.v,
        across.dot[i] as number,
        across.share[i] as number,
        down.dot[j] as number,
        down.share[j] as number,
      );
      expect(read).toBe(w.at(x(i), y(j)));
    }
});

describe('what is painted between two pictures of the show', () => {
  let now = 0;
  const clock = () => vi.spyOn(performance, 'now').mockImplementation(() => now);
  /** A picture every 7 ms, with so much of it left over; how long it painted after each. */
  const painted = (spare: number, pictures: number, moments = new Moments()) => {
    const all: number[] = [];
    for (let i = 0; i < pictures; i++) {
      const began = now;
      const until = now + spare;
      moments.use(
        { didTimeout: false, timeRemaining: () => Math.max(0, until - now) },
        { turn: 5, turns: 24 },
        () => {
          now += 0.25;
          return true;
        },
      );
      all.push(now - began);
      now = Math.max(now, began + 7);
    }
    return all;
  };
  const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    now = 0;
  });

  it('holds no picture up where enough time is left over', () => {
    clock();
    // The very first time it may: nothing is there yet.
    expect(Math.max(...painted(4.5, 100).slice(1))).toBeLessThanOrEqual(4.5);
  });

  it('gets on all the same where none is, a little at a time', () => {
    clock();
    const all = painted(0, 200);
    expect(Math.max(...all)).toBeLessThan(5.5);
    // Most pictures still come when they should.
    expect(all.filter((ms) => ms > 0).length).toBeLessThan(all.length * 0.3);
    expect(sum(all) / now).toBeGreaterThan(0.12);
  });

  it('takes only what is missing where a little is', () => {
    clock();
    const all = painted(2.8, 200);
    expect(sum(all) / now).toBeGreaterThan(0.12);
    expect(Math.max(...all.slice(1))).toBeLessThan(5);
  });

  it('never takes time that isn’t there for what is needed much later', () => {
    clock();
    const turns: IdleRequestCallback[] = [];
    vi.stubGlobal('requestIdleCallback', (turn: IdleRequestCallback) => turns.push(turn));
    let steps = 0;
    const ahead = new Ahead();
    ahead.add(
      60,
      (function* () {
        for (;;) {
          now += 1;
          steps++;
          yield;
        }
      })(),
    );
    for (let i = 0; i < 50; i++) {
      turns.shift()?.({ didTimeout: true, timeRemaining: () => 0 });
      now += 30;
    }
    expect(steps).toBe(0);
  });
});
