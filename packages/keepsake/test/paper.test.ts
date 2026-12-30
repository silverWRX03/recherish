import { FAVORITES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { type Drawn, lay, pieceOf } from '../src/show/confetti.ts';
import { rgbOf } from '../src/show/made/coats.ts';
import { cutColors } from '../src/show/made/cutOut.ts';
import { goalNet, Net, straight, swing } from '../src/show/net.ts';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('a net that gives', () => {
  it('hangs still until the ball is there, and a little out once it lies in it', () => {
    expect(swing(-1)).toBe(0);
    expect(swing(0)).toBe(0);
    const most = Math.max(...Array.from({ length: 100 }, (_, i) => swing(i / 100)));
    expect(most).toBeGreaterThan(0.6);
    expect(most).toBeLessThanOrEqual(1);
    expect(swing(4)).toBeGreaterThan(0.2);
    expect(Math.abs(swing(4) - swing(4.5))).toBeLessThan(0.001);
  });

  /** Where its cords are at that moment. */
  const drawn = (since: number, first = 0) => {
    let d = '';
    const e = { setAttribute: (_: string, v: string) => (d = v) } as unknown as SVGElement;
    const cords = [{ at: straight([0, -200], [0, 200], 40), tied: [true, true] as const }];
    const hit = { at: [0, 0], by: [100, 0], far: 150 } as const;
    const net = new Net([{ e, shade: false }], { cords, hit }, 6);
    if (first) net.draw(first);
    net.draw(since);
    return numbers(d);
  };

  it('is the same at the same moment, whatever was seen before', () => {
    expect(drawn(0.3, 2)).toEqual(drawn(0.3));
    expect(drawn(3.5, 0.1)).toEqual(drawn(60));
  });

  it('stays where it is tied, and gives where it is struck', () => {
    const [still, struck] = [drawn(0), drawn(0.12)];
    expect(struck.slice(0, 2)).toEqual([0, -200]);
    expect(struck.slice(-2)).toEqual([0, 200]);
    const middle = still.length / 2 - 1;
    expect((struck[middle] as number) - (still[middle] as number)).toBeGreaterThan(40);
  });

  it('has a goal of its own, tied to its bar', () => {
    const { cords } = goalNet();
    expect(cords.filter((c) => c.tied[0]).length).toBeGreaterThan(10);
  });

  it('is one of the lines of a picture in every sheet that names it', () => {
    const with_ = FAVORITES.filter((f) => f.finish.net);
    expect(with_.length).toBeGreaterThan(2);
    for (const f of with_) {
      const picture = f.pictures[f.finish.net?.picture ?? ''];
      expect(
        picture?.shapes.some((p) => p.stroke),
        f.id,
      ).toBe(true);
    }
  });
});

describe('confetti', () => {
  const shaped = (i: number, turn = 0.4) => {
    const out: Drawn = { front: '', back: '', shine: '' };
    lay(out, pieceOf(i * 0.377), 0, 0, 100, 0, turn);
    return out;
  };

  it('hardly has two pieces alike, but for the ones out of a punch', () => {
    const all = Array.from({ length: 300 }, (_, i) => JSON.stringify(shaped(i)));
    expect(new Set(all).size).toBeGreaterThan(270);
  });

  it('is the same piece every time, and has a few streamers in it', () => {
    expect(shaped(7)).toEqual(shaped(7));
    const long = Array.from({ length: 400 }, (_, i) => pieceOf(i * 0.377)).filter(
      (p) => p.streamer,
    );
    expect(long.length).toBeGreaterThan(5);
    expect(long.length).toBeLessThan(40);
  });

  it('shows its other side as it turns over, and never quite vanishes', () => {
    for (let i = 0; i < 60; i++) {
      const [up, over] = [shaped(i, 0), shaped(i, Math.PI)];
      expect(up.front.length).toBeGreaterThan(0);
      expect(over.back.length).toBeGreaterThan(0);
      const on = shaped(i, Math.PI / 2);
      expect((on.front + on.back).length).toBeGreaterThan(0);
      expect(on.front + on.back).not.toContain('NaN');
    }
  });
});

describe('small drawings cut out of paper', () => {
  const apart = (a: string, b: string) => {
    const [p, q] = [rgbOf(a), rgbOf(b)];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };

  it('can be told from their card on every table', () => {
    for (const f of FAVORITES)
      for (const [name, d] of Object.entries(f.drawings.set)) {
        const { card, strip, pieces } = cutColors(f, d);
        expect(apart(card, strip), `${f.id}: ${name}`).toBeGreaterThan(80);
        expect(pieces.length).toBeGreaterThan(0);
      }
  });

  it('are drawn, and not cut out, where somebody draws', () => {
    const drawn = FAVORITES.filter((f) => !f.drawings.cut).map((f) => f.id);
    expect(drawn.sort()).toEqual(['art', 'debate', 'pencil']);
  });
});
