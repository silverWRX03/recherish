/** A pencil, a paper clip, a rubber band, the ring of a mug: only to be seen, and never in anybody's way. */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, settle, visiblePoint } from './helpers.ts';

const lying = (page: Page) =>
  page.locator('.table-thing').evaluateAll((all) =>
    all.map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      const { pointerEvents, opacity } = getComputedStyle(e);
      return { kind: e.className, x, y, width, height, pointerEvents, opacity: Number(opacity) };
    }),
  );
/** Which of them a photo or a card covers, or the other way round. */
const touching = (page: Page) =>
  page.evaluate(() => {
    const papers = [...document.querySelectorAll('[data-node-id]')].map((e) =>
      e.getBoundingClientRect(),
    );
    return [...document.querySelectorAll('.table-thing:not(.table-thing--away)')]
      .filter((e) => {
        const a = e.getBoundingClientRect();
        return papers.some(
          (b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y,
        );
      })
      .map((e) => e.className);
  });

test('they lie where the wood is free, and make way for a photo that is carried there', async ({
  page,
}) => {
  await openStandInBox(page, 30);
  const before = await lying(page);
  expect(before.length).toBeGreaterThanOrEqual(2);
  for (const thing of before) expect(thing.pointerEvents).toBe('none');
  expect(await touching(page)).toEqual([]);

  // To the middle of one that is well inside the window.
  const { width = 0, height = 0 } = page.viewportSize() ?? {};
  const to = before
    .map((t) => ({ ...t, x: t.x + t.width / 2, y: t.y + t.height / 2 }))
    .find((t) => t.x > 80 && t.x < width - 80 && t.y > 110 && t.y < height - 110);
  if (!to) throw new Error('none of them is to be seen');
  const photo = page.locator('.print--photo').nth(8);
  const from = await visiblePoint(page, photo);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 8, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  // It is gone before the photo lies on it, and nothing else has moved meanwhile.
  await expect.poll(async () => (await lying(page)).filter((t) => t.opacity < 0.05).length).toBe(1);
  expect(await touching(page)).toEqual([]);
  expect((await lying(page)).map((t) => t.kind.split(' ')[1])).toEqual(
    before.map((t) => t.kind.split(' ')[1]),
  );
  await page.mouse.up();
  await settle(page);
  expect(await touching(page)).toEqual([]);
  const after = await lying(page);
  for (const thing of after) expect(thing.opacity).toBeGreaterThan(0.95);
});

test('there are none in the story', async ({ page }) => {
  await openStandInBox(page, 12);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.player')).toBeVisible();
  await expect(page.locator('.player .table-thing')).toHaveCount(0);
});
