import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { rng } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { fingerprint, Sha256 } from './sha256.ts';

function bytes(length: number, seed: number): Uint8Array<ArrayBuffer> {
  const r = rng(seed, 'sha bytes');
  return Uint8Array.from({ length }, () => Math.floor(r.next() * 256));
}

const node = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

describe('the fingerprint of a file', () => {
  it('is SHA-256, however the file arrives in pieces', () => {
    for (const length of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 100_003]) {
      const data = bytes(length, length);
      const want = node(data);
      for (const piece of [1, 7, 64, 1000, Math.max(length, 1)]) {
        const sha = new Sha256();
        for (let at = 0; at < length; at += piece) sha.update(data.subarray(at, at + piece));
        expect(sha.hex(), `${length} bytes in pieces of ${piece}`).toBe(want);
      }
    }
  });

  it('is the same read whole or a piece at a time', async () => {
    const data = bytes(300_000, 9);
    const blob = new Blob([data]);
    expect(await fingerprint(blob)).toBe(node(data));
    expect(await fingerprint(blob, 0)).toBe(node(data));
  });

  it('is what the Rust side gives too', async () => {
    const shared: { files: { length: number; seed: number; hash: string; id: string }[] } =
      JSON.parse(
        readFileSync(
          new URL('../../../../fixtures/shared/fingerprints.json', import.meta.url),
          'utf8',
        ),
      );
    // The last is long enough to be read a piece at a time.
    for (const { length, seed, hash, id } of shared.files) {
      const data = new Uint8Array(length);
      for (let i = 0; i < length; i++) data[i] = i * 31 + (i >> 8) * 17 + seed;
      expect(await fingerprint(new Blob([data])), `${length} bytes`).toBe(hash);
      expect(id).toBe(`a${hash.slice(0, 20)}`);
    }
  });
});
