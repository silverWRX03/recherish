import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { draw, type Recipe } from '../dev/madeUp.ts';
import { grayOf, markOf, sharpness } from './seeing.ts';

/** The same pictures the Rust side is tested with (`crates/indexer/src/seeing.rs`). */
const shared: {
  pictures: (Recipe & { name: string; sharp: number; mark: string | null })[];
  sharper: [string, string][];
  same: [string, string][];
  other: [string, string][];
} = JSON.parse(
  readFileSync(new URL('../../../../fixtures/shared/seeing.json', import.meta.url), 'utf8'),
);
const of = (name: string) => {
  const picture = shared.pictures.find((p) => p.name === name);
  if (!picture) throw new Error(`no picture called ${name}`);
  return picture;
};

/** How many of the 64 answers differ. */
function apart(a: string, b: string): number {
  const differ = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  return [...differ.toString(2)].filter((bit) => bit === '1').length;
}

describe('looking at a picture', () => {
  it.each(shared.pictures)('sees in "$name" what the app sees', (picture) => {
    const gray = draw(picture);
    expect(sharpness(gray)).toBe(picture.sharp);
    expect(markOf(gray)).toBe(picture.mark ?? undefined);
  });

  it.each(shared.sharper)('"%s" is sharper than "%s"', (a, b) => {
    expect(of(a).sharp).toBeGreaterThan(of(b).sharp * 1.2);
  });

  it.each(shared.same)('"%s" and "%s" are the same to look at', (a, b) => {
    expect(apart(of(a).mark ?? '', of(b).mark ?? '')).toBeLessThanOrEqual(3);
  });

  it.each(shared.other)('"%s" and "%s" are not', (a, b) => {
    expect(apart(of(a).mark ?? '', of(b).mark ?? '')).toBeGreaterThan(10);
  });

  it('says nothing about one with hardly any pixels', () => {
    for (const [width, height] of [
      [1, 1],
      [1, 900],
      [900, 1],
      [2, 2],
      [3, 5],
      [8, 9],
      [9, 7],
    ] as const) {
      const light = Uint8Array.from({ length: width * height }, (_, i) => (i * 90) % 256);
      expect(markOf({ width, height, light })).toBeUndefined();
      expect(sharpness({ width, height, light })).toBeLessThan(100);
    }
  });

  it('takes a gray picture as it is', () => {
    const data = Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255, 77, 77, 77, 255]);
    expect([...grayOf({ width: 3, height: 1, data }).light]).toEqual([0, 255, 77]);
  });
});
