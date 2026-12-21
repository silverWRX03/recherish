/**
 * Watch is a pure function of time: the same moment always looks the same, to the pixel, however
 * you got there. That is what lets the TV video (Phase 4) match what the family saw on screen.
 */

import { expect, test } from '@playwright/test';
import { rng } from '@recherish/engine';
import { openStandInBox, seek, settle, watchDuration } from './helpers.ts';

test('the same moment looks the same, to the pixel', async ({ page }) => {
  await openStandInBox(page, 80);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const duration = await watchDuration(page);
  expect(duration).toBeGreaterThan(60);

  const r = rng(20261220, 'pixel-test');
  const moments = Array.from({ length: 4 }, () => r.range(0, duration));
  for (const t of moments) {
    await seek(page, t);
    await settle(page);
    const first = await page.screenshot();
    // Go somewhere else entirely, then come back.
    await seek(page, (t + duration / 2) % duration);
    await settle(page);
    await seek(page, t);
    await settle(page);
    const again = await page.screenshot();
    expect(again.equals(first), `frame at t=${t.toFixed(2)} s differs`).toBe(true);
  }
});

test('Watch plays to the open horizon, then offers to watch again', async ({ page }) => {
  await openStandInBox(page, 40);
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

test('the photos with no date wait outside the story', async ({ page }) => {
  await openStandInBox(page, 40);
  await expect(page.getByText('Not sure when')).toBeVisible();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await seek(page, 0);
  await expect(page.locator('.watch').getByText('Not sure when')).toHaveCount(0);
});
