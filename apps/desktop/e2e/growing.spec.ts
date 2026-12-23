/**
 * Growing up in seconds (docs/phases/phase-3.md, 3e): one photo for each birthday, each landing on the one
 * before, and at the end the first and the last side by side. What is on top is what can be seen.
 */

import { expect, type Page, test } from '@playwright/test';
import { frameState, openStandInBox, pixelDiff, seek, settle } from './helpers.ts';

/** When it happens, as the look on screen plays it. */
async function watchThem(page: Page, look: string) {
  if (look !== 'Celebration') {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: look }).click();
  }
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const growing = await page.evaluate(() => window.__recherishWatch?.growing ?? null);
  if (!growing) throw new Error('nobody grows up in this box');
  expect(growing.prints.length).toBeGreaterThanOrEqual(5);
  return growing;
}

/** The print that is seen at a point of the picture, given in parts of its width and height. */
function seenAt(page: Page, x: number, y: number): Promise<string | null> {
  return page.evaluate(
    ([x, y]) => {
      const all = document.elementsFromPoint(x * innerWidth, y * innerHeight);
      const print = all.map((e) => e.closest<HTMLElement>('.watch .print')).find(Boolean);
      return print?.dataset.nodeId ?? null;
    },
    [x, y] as const,
  );
}

/** Where a print is on screen, as far as it can be seen. */
async function placeOf(page: Page, nodeId: string) {
  const box = await page.locator(`.watch .print[data-node-id="${nodeId}"]`).boundingBox();
  if (!box) throw new Error(`${nodeId} is nowhere`);
  return box;
}

for (const look of ['Celebration', 'Family Table', 'Remembrance']) {
  test(`each birthday lands on the one before, then the first and the last lie side by side: ${look}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openStandInBox(page, 160);
    const growing = await watchThem(page, look);
    // Nothing in Watch takes the mouse, so nothing would be found under a point.
    await page.addStyleTag({ content: '.watch .print * { pointer-events: auto !important }' });

    // Before the camera sets off towards them, none of them lies about somewhere in the picture.
    const theirs = growing.prints.map((p) => `.watch .print[data-node-id="${p.nodeId}"]`).join();
    for (const t of [1, growing.from / 2, growing.from - 0.05]) {
      await seek(page, t);
      for (const print of await page.locator(theirs).all()) {
        const seen = await print.evaluate((e) => {
          let shown = 1;
          for (let up: Element | null = e; up; up = up.parentElement) {
            shown *= Number(getComputedStyle(up).opacity);
          }
          return shown;
        });
        expect(seen, `at ${t.toFixed(2)} s`).toBe(0);
      }
    }

    for (const { nodeId, landed } of growing.prints) {
      await seek(page, landed + 0.1);
      expect(await seenAt(page, 0.5, 0.45), `at ${landed.toFixed(2)} s`).toBe(nodeId);
    }

    await seek(page, growing.end - 0.6);
    await settle(page);
    const [first, last] = [growing.prints[0], growing.prints.at(-1)];
    const then = await placeOf(page, first?.nodeId as string);
    const now = await placeOf(page, last?.nodeId as string);
    expect(then.x + then.width).toBeLessThan(now.x);
    const screen = page.viewportSize() as { width: number; height: number };
    for (const p of [then, now]) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.y).toBeGreaterThan(0);
      expect(p.x + p.width).toBeLessThan(screen.width);
      expect(p.y + p.height).toBeLessThan(screen.height);
    }
  });
}

test('a moment on the way down looks the same, however they got there', async ({ page }) => {
  test.setTimeout(240_000);
  await openStandInBox(page, 160);
  const growing = await watchThem(page, 'Celebration');
  const third = growing.prints[2]?.landed as number;
  for (const t of [third - 0.2, growing.parts + 0.5]) {
    await seek(page, t);
    await settle(page);
    const state = await frameState(page);
    const shot = await page.screenshot();
    await page.waitForTimeout(300);
    const diff = await pixelDiff(page, shot, await page.screenshot());
    // Tilted, on its way down, the browser rounds a few shades one step up or down each time it draws.
    expect(diff.apart, `pixels changed while held at t=${t.toFixed(2)} s`).toBe(0);
    await seek(page, 5);
    await settle(page);
    await seek(page, t);
    await settle(page);
    expect(await frameState(page), `state at t=${t.toFixed(2)} s`).toEqual(state);
  }
});
