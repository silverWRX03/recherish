/**
 * Watch, from the first picture to the last. That the same moment always looks the same, to the pixel, is
 * tested in same-moment.spec.ts: a graphics card may round a few dots differently each time it draws.
 */

import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek, settle, watchDuration } from './helpers.ts';

test('Watch plays to the open horizon, then offers to watch again', async ({ page }) => {
  await openStandInBox(page, 40);
  // On the Family Table a graduation drifts on into the light. (Celebration's own line ends on the
  // finished name instead: loves.spec.ts.)
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Family Table' }).click();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const duration = await watchDuration(page);

  // A photo with a note turns over during its hold.
  const flips = await page.evaluate(async (d) => {
    const seen: number[] = [];
    for (let t = 0; t < d; t += 0.5) {
      window.__recherishWatch?.seek(t);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const turned = [...document.querySelectorAll<HTMLElement>('.watch .print-card')].some((c) => {
        const m = /rotateY\(([\d.]+)deg\)/.exec(c.style.transform);
        return m && Number(m[1]) > 150;
      });
      if (turned) seen.push(t);
    }
    return seen;
  }, duration);
  expect(flips.length).toBeGreaterThan(0);

  await seek(page, duration);
  const light = await page
    .locator('.table-horizon')
    .evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(light).toBeGreaterThan(0.9);
  await expect(page.getByRole('button', { name: 'Watch again' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
});

test('Remembrance ends quietly, the light going down', async ({ page }) => {
  await openStandInBox(page, 40);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Remembrance' }).click();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .table--light-soft')).toHaveCount(1);
  // No confetti thrown at a chapter turn.
  const chapters = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
  expect(chapters.length).toBeGreaterThan(1);
  await seek(page, (chapters[1] as number) - 0.3);
  await expect(page.locator('.burst')).toHaveCount(0);

  // The same last view, with the light as it is and as if it hadn't gone down.
  await seek(page, await watchDuration(page));
  await settle(page);
  const evening = await brightness(page, await page.screenshot());
  await page.addStyleTag({
    content: '.table-horizon, .table-candle--evening { visibility: hidden !important; }',
  });
  await settle(page);
  const day = await brightness(page, await page.screenshot());
  expect(evening).toBeLessThan(day * 0.85);
});

/** How bright a screenshot is on average, 0..255. */
function brightness(page: Page, shot: Buffer) {
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += ((data[i] as number) + (data[i + 1] as number) + (data[i + 2] as number)) / 3;
    }
    return sum / (data.length / 4);
  }, shot.toString('base64'));
}

test('the buttons never cover the words under a photo', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openStandInBox(page, 40);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await watchDuration(page);
  const holds = await page.evaluate(() =>
    (window.__recherishWatch?.holds ?? []).filter((h) => h.nodeId),
  );
  let captions = 0;
  for (const hold of holds) {
    await seek(page, hold.t);
    const covered = await page.evaluate((id) => {
      const words = document.querySelector(`.watch [data-node-id="${id}"] .print-when`);
      const w = words?.getBoundingClientRect();
      if (!w?.width) return null;
      return [...document.querySelectorAll('.watch .player-button')].some((b) => {
        const r = b.getBoundingClientRect();
        return r.left < w.right && r.right > w.left && r.top < w.bottom && r.bottom > w.top;
      });
    }, hold.nodeId as string);
    if (covered === null) continue;
    captions++;
    expect(covered, `words covered at t=${hold.t.toFixed(2)} s`).toBe(false);
  }
  expect(captions).toBeGreaterThan(3);
});

test('the photos with no date wait outside the story', async ({ page }) => {
  await openStandInBox(page, 40);
  await expect(page.locator('.print--note').getByText('Not sure when')).toBeVisible();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await seek(page, 0);
  await expect(page.locator('.watch').getByText('Not sure when')).toHaveCount(0);
});
