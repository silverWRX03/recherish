/**
 * Photos that are nearly the same lie as one stack: picked up, moved and watched as one photo. "Others" fans
 * them out, to put another on top or to take one out for good.
 */
import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { grayPhoto } from '../e2e-app/photos.ts';
import { draw, type Recipe } from '../src/dev/madeUp.ts';
import { openStandInBox, settle, visiblePoint } from './helpers.ts';

const project = (page: Page): Promise<Project> =>
  page.evaluate(async () => {
    const script = performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name))
      .find((u) => u.pathname === '/src/app/store.ts');
    const { useApp } = await import(/* @vite-ignore */ `${script?.pathname}${script?.search}`);
    return useApp.getState().project as Project;
  });

const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const print = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`);

/** Pictures that are known, by name: all of one street, some of them blurred. */
const street = (name: string) => {
  const file = new URL('../../../fixtures/shared/seeing.json', import.meta.url);
  const { pictures } = JSON.parse(readFileSync(file, 'utf8'));
  return draw(pictures.find((p: { name: string }) => p.name === name) as Recipe);
};

/** Four photos of one moment, taken within a few seconds, and the third of them is the sharp one. */
async function burst(page: Page) {
  const shots = ['street, blurred', 'street, a little soft', 'street', 'street, very blurred'];
  await openStandInBox(page, 40);
  // Among photos that only show the same scene there is no stack.
  expect((await project(page)).nodes.filter((n) => n.kind !== 'note' && n.under)).toEqual([]);
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles(shots.map((name, i) => grayPhoto(`IMG_20150704_14250${i}.png`, street(name))));
  await expect.poll(async () => (await project(page)).assets.length).toBe(44);
  await settle(page);
  const box = await project(page);
  return shots.map((_, i) => {
    const asset = box.assets.find((a) => a.originalName === `IMG_20150704_14250${i}.png`);
    return `n-${asset?.id}`;
  }) as [string, string, string, string];
}

/** For each print, the one it lies under. */
async function lying(page: Page, ids: readonly string[]) {
  const { nodes } = await project(page);
  return ids.map((id) => {
    const n = nodes.find((q) => q.id === id);
    return n?.kind === 'photo' ? n.under : undefined;
  });
}

const middle = async (page: Page, id: string) => {
  const b = await print(page, id).boundingBox();
  if (!b) throw new Error(`${id} is nowhere to be seen`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

async function carry(page: Page, id: string, dx: number, dy: number) {
  const from = await middle(page, id);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
}

test('a burst lies as one print, the sharp one on top, and another can be put there', async ({
  page,
}, info) => {
  const ids = await burst(page);
  const [first, second, sharp, last] = ids;
  expect(await lying(page, ids)).toEqual([sharp, sharp, undefined, sharp]);
  // Two corners show under it. The fourth photo is there, but would not be seen.
  const seen = async () => {
    let n = 0;
    for (const id of ids) n += await print(page, id).count();
    return n;
  };
  expect(await seen()).toBe(3);
  await page.screenshot({ path: info.outputPath('table.png') });

  // Only the one on top has a moment in the story.
  const stops = async () =>
    (await project(page)).camera.stops.flatMap((s) =>
      s.target.kind === 'node' && ids.includes(s.target.nodeId) ? [s.target.nodeId] : [],
    );
  for (const id of await stops()) expect(id).toBe(sharp);

  const at = await visiblePoint(page, print(page, sharp));
  await page.mouse.click(at.x, at.y);
  await expect(tool(page, 'Others')).toBeVisible();
  await settle(page);
  await page.screenshot({ path: info.outputPath('in-hand.png') });
  await tool(page, 'Others').click();
  await expect(page.getByText('Press the one you like best.')).toBeVisible();
  await settle(page);
  expect(await seen()).toBe(4);
  await page.screenshot({ path: info.outputPath('fanned.png') });
  // Beside each other, none on another.
  const boxes = await Promise.all(ids.map((id) => print(page, id).boundingBox()));
  const across = boxes.map((b) => b?.x ?? 0).sort((a, b) => a - b);
  for (let i = 1; i < across.length; i++)
    expect((across[i] as number) - (across[i - 1] as number)).toBeGreaterThan(150);

  // Esc: as it was.
  await page.keyboard.press('Escape');
  await expect(page.locator('.which-one')).toHaveCount(0);
  await settle(page);
  expect(await seen()).toBe(3);
  await page.mouse.click(at.x, at.y);
  await settle(page);
  await tool(page, 'Others').click();
  await settle(page);

  const liked = await middle(page, second);
  await page.mouse.click(liked.x, liked.y);
  await expect.poll(() => lying(page, ids)).toEqual([second, undefined, second, second]);
  await expect(page.locator('.which-one')).toHaveCount(0);
  await settle(page);
  for (const id of await stops()) expect(id).toBe(second);

  // One step back, and the sharp one is on top again.
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toHaveAttribute('title', 'Put on top');
  await undo.click();
  await expect.poll(() => lying(page, ids)).toEqual([sharp, sharp, undefined, sharp]);
  expect([first, last].every(Boolean)).toBe(true);
});

test('a stack is dragged as one, and a photo dragged out of it is its own for good', async ({
  page,
}) => {
  const ids = await burst(page);
  const [first, , sharp] = ids;
  const placeOf = async (id: string) =>
    (await project(page)).nodes.find((n) => n.id === id)?.transform as { x: number; y: number };

  // Taken hold of by whatever sticks out or by the top, they all come along.
  const [topWas, underWas] = [await placeOf(sharp), await placeOf(first)];
  await carry(page, sharp, 24, 18);
  await expect.poll(async () => (await placeOf(sharp)).x).not.toBe(topWas.x);
  const [topIs, underIs] = [await placeOf(sharp), await placeOf(first)];
  expect(underIs.x - underWas.x).toBeCloseTo(topIs.x - topWas.x, 0);
  expect(underIs.y - underWas.y).toBeCloseTo(topIs.y - topWas.y, 0);
  expect(await lying(page, ids)).toEqual([sharp, sharp, undefined, sharp]);
  await settle(page);

  const at = await visiblePoint(page, print(page, sharp));
  await page.mouse.click(at.x, at.y);
  await settle(page);
  await tool(page, 'Others').click();
  await settle(page);
  // Let go of among the others, it goes back to its place.
  await carry(page, first, 20, 15);
  await settle(page);
  expect(await lying(page, ids)).toEqual([sharp, sharp, undefined, sharp]);
  // Away from them, it is a print of its own; the others are still fanned out.
  await carry(page, first, 0, 330);
  await expect.poll(() => lying(page, ids)).toEqual([null, sharp, undefined, sharp]);
  await expect(page.locator('.which-one')).toBeVisible();

  // A press beside them: nothing more is changed, and they lie on each other again.
  await page.mouse.click(720, 780);
  await expect(page.locator('.which-one')).toHaveCount(0);
  await settle(page);
  expect(await lying(page, ids)).toEqual([null, sharp, undefined, sharp]);

  // More photos of that moment come: the one taken out stays out.
  const again = street('street, saved again a little lighter');
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles([grayPhoto('IMG_20150704_142508.png', again)]);
  await expect.poll(async () => (await project(page)).assets.length).toBe(45);
  const came = (await project(page)).assets.find((a) => a.originalName?.includes('142508'));
  expect(await lying(page, [...ids, `n-${came?.id}`])).toEqual([
    null,
    sharp,
    undefined,
    sharp,
    sharp,
  ]);
});

test('halfway through sorting, another one is put on top and the sorting goes on', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  // The same picture saved twice, with no date on either.
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles([
      grayPhoto('large.png', street('street, twice as large')),
      grayPhoto('small.png', street('street')),
    ]);
  await expect.poll(async () => (await project(page)).assets.length).toBe(42);
  await settle(page);
  const { assets, chapters } = await project(page);
  const [large, small] = ['large.png', 'small.png'].map(
    (name) => `n-${assets.find((a) => a.originalName === name)?.id}`,
  ) as [string, string];
  expect(await lying(page, [large, small])).toEqual([undefined, large]);

  const name = (n: string) => page.locator('.pills').getByRole('button', { name: n, exact: true });
  await name('Not sure when').click();
  await settle(page);
  const at = await visiblePoint(page, print(page, large));
  await page.mouse.click(at.x, at.y);
  await expect(tool(page, 'Later')).toBeVisible();
  await settle(page);
  await tool(page, 'Others').click();
  await expect(tool(page, 'Later')).toHaveCount(0);
  await settle(page);
  const liked = await middle(page, small);
  await page.mouse.click(liked.x, liked.y);
  await expect.poll(() => lying(page, [large, small])).toEqual([small, undefined]);

  // It is in the hand again, and goes where it is told with the other under it.
  await expect(tool(page, 'Later')).toBeVisible();
  await settle(page);
  const part = chapters.find((c) => c.title === 'School days');
  await name('School days').click();
  const homes = async () =>
    (await project(page)).nodes.filter((n) => [large, small].includes(n.id)).map((n) => n.groupId);
  await expect.poll(homes).toEqual([part?.groupId, part?.groupId]);
  expect(await lying(page, [large, small])).toEqual([small, undefined]);
  // And the next one comes.
  await expect(tool(page, 'Later')).toBeVisible();
});
