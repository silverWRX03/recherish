import { bodyOf, UPRIGHT } from '@recherish/engine';
import { dressed, FAVORITES, type Favorite, looseOn, type Worn } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { Loose, type Posed } from '../src/show/loose.ts';

const sheet = (id: string) => FAVORITES.find((f) => f.id === id) as Favorite;
const hangsOn = (id: string, worn: Worn) => {
  const { pictures } = dressed(sheet(id), { hair: { worn }, figure: 'female' });
  return looseOn(pictures, 'body', worn);
};
/** Somebody who stays where they are, upright but for how far they lean and which way they look. */
const still = (lean: number, spin: number): Posed => ({
  body: bodyOf(UPRIGHT),
  spin,
  lean,
  at: { x: 0, y: 0 },
  turned: 0,
});
/** Which way a piece hangs, as the picture shows it: 0 is straight down. */
const seen = (deg: number, { lean, spin }: Posed) => {
  const side = Math.cos(spin * Math.PI * 2) < 0 ? -1 : 1;
  const off = side * (deg - 180) + lean;
  return off - 360 * Math.round(off / 360);
};

describe('hair and cloth on somebody', () => {
  it('is there as they wear it: two pieces of long hair, one to the chin, none when it is up', () => {
    const many = (worn: Worn) =>
      hangsOn('running', worn).flatMap((h) => h.pieces.filter((p) => p.startsWith('hair'))).length;
    expect([many('long'), many('medium'), many('up'), many('short')]).toEqual([2, 1, 0, 0]);
  });

  it('hangs down on the picture, whichever way they look and however they are turned', () => {
    for (const lean of [0, 90, 180])
      for (const spin of [0, 0.5]) {
        const pose = still(lean, spin);
        const all = new Loose(hangsOn('running', 'long'), () => pose).at(4, pose);
        for (const piece of ['hair1', 'hair2'])
          expect(Math.abs(seen(all[piece]?.deg ?? 90, pose)), `${lean} ${spin}`).toBeLessThan(9);
      }
  });

  it('is the same at a moment, whatever was asked for before', () => {
    const was = (t: number): Posed => ({ ...still(t * 80, 0), at: { x: t * 700, y: 0 } });
    const hangs = hangsOn('cheer', 'long');
    const [one, other] = [new Loose(hangs, was), new Loose(hangs, was)];
    for (const t of [1, 2.5, 7]) other.at(t, was(t));
    expect(other.at(3.3, was(3.3))).toEqual(one.at(3.3, was(3.3)));
  });

  it('keeps a skirt within what cloth does, and on whoever wears one only', () => {
    const fast = (t: number): Posed => ({
      ...still(0, 0),
      at: { x: Math.sin(t * 6) * 900, y: 0 },
    });
    const skirt = new Loose(
      hangsOn('cheer', 'up').filter((h) => h.cloth),
      fast,
    );
    for (let t = 1; t < 4; t += 0.13)
      expect(Math.abs(skirt.at(t, fast(t)).skirt?.aside?.deg ?? 90)).toBeLessThan(60);
    const his = dressed(sheet('cheer'), { figure: 'male' });
    expect(his.pictures['body-skirt']).toBeUndefined();
  });
});
