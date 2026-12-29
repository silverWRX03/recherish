/**
 * What the story takes from a real folder (Decided #54): one photo of a burst, the sharpest, however different the
 * photos of it look, and no blurry one while there are clear ones. From files with a camera's record to the box.
 */
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { draw, type Step } from '../src/dev/madeUp.ts';
import { added, emptyBox, prints, read, test } from './app.ts';
import { grayPhoto, type MadeUpFile, takenAt } from './photos.ts';

interface Told {
  assets: { id: string; originalName?: string }[];
  nodes: { id: string; assetId?: string; under?: string | null }[];
  camera: { stops: { target: { kind: string; nodeId?: string } }[] };
}

const WEEK = 7 * 86_400_000;

function photo(name: string, at: number, seed: number, soft: number): MadeUpFile {
  const steps: Step[] = [{ boxes: 60, seed, from: 20, to: 240 }];
  if (soft) steps.push({ soften: [soft, soft] });
  const when = new Date(at).toISOString().slice(0, 19).replace('T', ' ').replaceAll('-', ':');
  return takenAt(when, grayPhoto(name, draw({ width: 640, height: 480, steps })));
}

test('a burst has one photo in the story, the sharpest, and blurry ones wait', async ({ pc }) => {
  const start = Date.UTC(2014, 1, 3, 10, 20, 30);
  // Every five weeks one; three in a row of every twelve are blurry.
  const single = Array.from({ length: 48 }, (_, i) => {
    const blurry = i % 12 >= 5 && i % 12 < 8;
    return photo(
      `${blurry ? 'blurry' : 'clear'} ${i}.png`,
      start + i * 5 * WEEK,
      100 + i,
      blurry ? 7 : 0,
    );
  });
  // Three a second. The eighth of each is sharp, and the others a little soft.
  const burst = (name: string, week: number, seed: number) =>
    Array.from({ length: 12 }, (_, i) =>
      photo(
        `${name} ${i}.png`,
        start + week * WEEK + Math.floor(i / 3) * 1000,
        seed + i,
        i === 7 ? 0 : 1,
      ),
    );
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  await pc.drops(
    page,
    pc.puts('Meets', [...single, ...burst('vault', 62, 300), ...burst('floor', 141, 400)]),
  );
  await expect(prints(page)).toHaveCount(72, { timeout: 60_000 });
  await added(page);

  /** The names of the photos the camera stops at, once the box on the PC says so. */
  const folder = join(pc.home, 'Recherish', 'Emma');
  const told = () => {
    const box = read(folder) as unknown as Told;
    return box.camera.stops.flatMap(({ target }) => {
      const node = box.nodes.find((n) => target.kind === 'node' && n.id === target.nodeId);
      return box.assets.find((a) => a.id === node?.assetId)?.originalName ?? [];
    });
  };
  const of = (what: string) => told().filter((name) => name.startsWith(what));
  await expect.poll(() => told().length).toBeGreaterThan(8);
  expect(of('blurry')).toEqual([]);
  expect(of('vault').length).toBeLessThanOrEqual(1);
  expect(of('floor').length).toBeLessThanOrEqual(1);

  // With time for everything, each moment is told, and a burst is still one.
  await page.getByRole('button', { name: 'Look & songs' }).click();
  await page.getByRole('menuitemradio', { name: 'About 5 minutes' }).click();
  await expect.poll(() => told().length, { timeout: 30_000 }).toBe(50);
  expect(of('vault')).toEqual(['vault 7.png']);
  expect(of('floor')).toEqual(['floor 7.png']);
  // On the table each lies by itself: they look different.
  const lying = (read(folder) as unknown as Told).nodes.filter((n) => typeof n.under === 'string');
  expect(lying).toEqual([]);
});
