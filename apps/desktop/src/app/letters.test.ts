import { afterEach, expect, test, vi } from 'vitest';
import { loadLetters } from './letters.ts';

afterEach(() => vi.unstubAllGlobals());

test('the show starts, even when the letters of the names cannot be fetched', async () => {
  const load = vi.fn(() => Promise.reject(new Error('A network error occurred.')));
  vi.stubGlobal('document', { fonts: { load } });
  await expect(loadLetters()).resolves.toBeUndefined();
  expect(load).toHaveBeenCalledOnce();
});
