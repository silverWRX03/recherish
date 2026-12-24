import { expect, it, vi } from 'vitest';
import { ALIKE, sideBySide } from './alike.ts';

const LOOKS = [0, 5, 10];
/** Eight patches of one color. */
const picture = (light: number) => new Float32Array(Array(8).fill([100, light, 100]).flat());
const right = LOOKS.map(() => picture(80));

it('takes each moment once when both ways give the same', async () => {
  const faster = vi.fn(async () => picture(86));
  const slower = vi.fn(async () => picture(80));
  expect(await sideBySide(LOOKS, right, { faster, slower })).toEqual({ most: 6, again: [] });
  expect(faster.mock.calls).toEqual(LOOKS.map((at) => [at, 0]));
  expect(slower).not.toHaveBeenCalled();
});

it('gives a page that is late more time, whichever way it was late in', async () => {
  // A photo is there only after a third of a second in one, and only after a second in the other.
  for (const [there, slow] of [
    [300, 0],
    [0, 1000],
    [300, 1000],
  ] as const) {
    const faster = vi.fn(async (at: number, longer: number) =>
      picture(at === 5 && longer < there ? 180 : 80),
    );
    const slower = async (_: number, longer: number) => picture(longer < slow ? 240 : 80);
    const first = [picture(80), slow ? picture(240) : picture(80), picture(80)];
    const { most, again } = await sideBySide(LOOKS, first, { faster, slower });
    expect(most).toBe(0);
    expect(again.length).toBeGreaterThan(0);
    expect(faster.mock.lastCall?.[0]).toBe(10);
  }
});

it('believes a real difference in the end, and looks no further', async () => {
  const faster = vi.fn(async (at: number) => picture(at === 5 ? 80 + ALIKE + 1 : 80));
  const { most, again } = await sideBySide(LOOKS, right, {
    faster,
    slower: async () => picture(80),
  });
  expect(most).toBe(ALIKE + 1);
  expect(again).toEqual(
    Array(3).fill('26.0 at 5.00 s, 0 across, 0 down: 100 106 100 for 100 80 100'),
  );
  expect(faster.mock.lastCall?.[0]).toBe(5);
  expect(faster).toHaveBeenCalledTimes(5);
});

it('goes by a single patch, as half a letter can be missing in no more than that', async () => {
  const one = picture(80);
  one[3 * 5 + 1] = 115;
  const page = { faster: async () => one, slower: async () => picture(80) };
  const { most, again } = await sideBySide([5], [picture(80)], page);
  expect(most).toBe(35);
  expect(again[0]).toBe('35.0 at 5.00 s, 120 across, 0 down: 100 115 100 for 100 80 100');
});
