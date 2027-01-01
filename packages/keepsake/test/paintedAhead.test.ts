/** What a story in clay or watercolor begins with is painted ahead at the table, and is the same as if it weren't. */
import { createHash } from 'node:crypto';
import { FAVORITES, type LinePlan, type MadeOf } from '@recherish/themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fav = (id: string) => FAVORITES.find((f) => f.id === id) as (typeof FAVORITES)[number];
const plan = (id: string, made?: MadeOf) =>
  ({ favorites: [fav(id)], madeOf: made ? { [id]: made } : {} }) as unknown as LinePlan;

/** A sheet to paint on that says what is on it, dot by dot, and counts how many were painted. */
let painted = 0;
function sheet() {
  let dots: Uint8ClampedArray = new Uint8ClampedArray();
  const pen = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (image: { data: Uint8ClampedArray }) => {
      painted++;
      dots = image.data;
    },
  };
  return {
    width: 0,
    height: 0,
    getContext: () => pen,
    toDataURL: () => {
      if (full) throw new Error('no memory left');
      return createHash('sha1').update(dots).digest('hex').padEnd(weighs);
    },
    toBlob(done: (png: string | null) => void) {
      setTimeout(() => done(broken ? null : this.toDataURL()), 2);
    },
  };
}
/** The browser can't write a picture down. */
let broken = false;
let full = false;
/** How long a picture is, written down. */
let weighs = 40;
class Reader {
  result = '';
  onload = () => undefined;
  readAsDataURL(png: string) {
    this.result = png;
    setTimeout(() => this.onload());
  }
}

/** Does all of it, a turn at a time, and says how many there were. Meanwhile the browser writes down what is painted. */
async function inTurns(work: Generator<unknown>): Promise<number> {
  for (let turns = 0; ; turns++) {
    const { done, value } = work.next();
    if (done) return turns;
    if (value === 'long') await new Promise((rested) => setTimeout(rested, 1));
  }
}

/** As in a page that was just opened: nothing is painted yet. */
async function newPage() {
  vi.resetModules();
  const tiles = await import('../src/show/made/tiles.ts');
  const { paintedAhead } = await import('../src/paintedAhead.ts');
  painted = 0;
  return { tiles, paintedAhead };
}
type Tiles = Awaited<ReturnType<typeof newPage>>['tiles'];

/** What the show asks for when it begins. */
const begins = (t: Tiles, id: string, made: MadeOf) => {
  const { surface, colors, bands } = fav(id).ground;
  const { shape } = fav(id).runner;
  return [
    ...(made === 'clay'
      ? [false, true].map((far) => t.clayGround(surface, colors, bands > 0, far))
      : [t.paintedGround(surface, colors, bands > 0)]),
    // Not everything that runs along a line is a ball.
    ...(shape.kind !== 'ball'
      ? []
      : [shape.long > 1 ? t.longBallShade(made, shape.long) : t.ballShade(made)]),
  ];
};

describe('a story in clay or watercolor', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: sheet });
    vi.stubGlobal('FileReader', Reader);
    broken = full = false;
    weighs = 40;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['football', 'clay'],
    ['field-hockey', 'clay'],
    ['soccer', 'watercolor'],
  ] as const)(
    '%s in %s is painted ahead a little at a time, and looks the same',
    async (id, made) => {
      const late = begins((await newPage()).tiles, id, made);

      const whole = await newPage();
      expect(await inTurns(whole.paintedAhead(plan(id, made)))).toBeGreaterThan(150);
      const ready = painted;
      expect(begins(whole.tiles, id, made)).toEqual(late);
      // Nothing is left to be painted when it begins.
      expect(painted).toBe(ready);

      // They press "Watch" while it is still at it.
      const half = await newPage();
      const work = half.paintedAhead(plan(id, made));
      for (let n = 0; n < 100; n++) work.next();
      expect(begins(half.tiles, id, made)).toEqual(late);
      // And what was begun goes on without painting anything twice.
      await inTurns(work);
      expect(painted).toBe(ready);
    },
    60_000,
  );

  it('is there even when the browser cannot write its pictures down bit by bit', async () => {
    const late = begins((await newPage()).tiles, 'soccer', 'watercolor');
    const { tiles, paintedAhead } = await newPage();
    broken = true;
    await inTurns(paintedAhead(plan('soccer', 'watercolor')));
    expect(begins(tiles, 'soccer', 'watercolor')).toEqual(late);
  });

  it('is painted afresh when it failed the first time', async () => {
    const late = begins((await newPage()).tiles, 'soccer', 'watercolor');
    const again = await newPage();
    [broken, full] = [true, true];
    await expect(inTurns(again.paintedAhead(plan('soccer', 'watercolor')))).rejects.toThrow();
    expect(() => begins(again.tiles, 'soccer', 'watercolor')).toThrow();
    full = false;
    expect(begins(again.tiles, 'soccer', 'watercolor')).toEqual(late);
  });

  it('of paper has nothing to be painted ahead', async () => {
    const { paintedAhead } = await newPage();
    expect([...paintedAhead(plan('football'))]).toHaveLength(0);
    expect([...paintedAhead(undefined)]).toHaveLength(0);
    expect(painted).toBe(0);
  });
});

describe('what was painted for a story', () => {
  const colors = (n: number, of = 'aa') => Array.from({ length: n }, (_, i) => `#${of}00${10 + i}`);
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: sheet });
    [broken, full] = [false, false];
    // Large ones: three of them fill what is kept of older stories.
    weighs = 8e6;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is all there when a photo in it is changed, however much they love', async () => {
    const { tiles } = await newPage();
    const asks = () => {
      tiles.forAStory();
      return colors(6).map(tiles.brushful);
    };
    const first = asks();
    expect(painted).toBe(6);
    // Changed twice while watching, and watched again.
    for (let n = 0; n < 3; n++) expect(asks().every((url, i) => url === first[i])).toBe(true);
    expect(painted).toBe(6);
  });

  it('is there for the one they come back to, and let go of when they try on many', async () => {
    const { tiles } = await newPage();
    const watch = (color: string) => {
      tiles.forAStory();
      return tiles.brushful(color);
    };
    const all = colors(9, 'bb');
    const first = watch(all[0] as string);
    watch(all[1] as string);
    expect(watch(all[0] as string) === first).toBe(true);
    expect(painted).toBe(2);
    for (const color of all.slice(2)) watch(color);
    expect(painted).toBe(9);
    // It isn't kept for ever, and comes out the very same.
    expect(watch(all[0] as string) === first).toBe(true);
    expect(painted).toBe(10);
  });
});
