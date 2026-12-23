/**
 * Watch is a pure function of time: the same moment always looks the same, to the pixel, however
 * you got there. That is what lets the TV video (Phase 4) match what the family saw on screen.
 *
 * Drawn without the graphics card. The page is the same each time, but a card may round a few dots one step
 * (of 255) up or down each time it lays tilted, half-clear layers over each other, as in the pile of
 * birthdays: docs/measurements/same-moment.md. Windows' own drawing doesn't, so here not one dot may differ.
 */

import { expect, test } from '@playwright/test';
import { rng } from '@recherish/engine';
import { frameState, openStandInBox, pixelDiff, seek, settle, watchDuration } from './helpers.ts';

test.use({ launchOptions: { args: ['--use-angle=d3d11-warp'] } });

for (const look of ['Celebration', 'Family Table', 'Remembrance']) {
  test(`the same moment looks the same, to the pixel: ${look}`, async ({ page }) => {
    // Home movies in the box too: the photos around them still hold to the pixel.
    await openStandInBox(page, 80, { movies: 2 });
    if (look !== 'Celebration') {
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('menuitemradio', { name: look }).click();
    }
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    const duration = await watchDuration(page);
    expect(duration).toBeGreaterThan(60);

    // Photo moments: no movie on screen, as a playing movie has no single picture to hold to.
    const movies = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
    expect(movies).toHaveLength(2);
    const r = rng(20261220, 'pixel-test');
    const moments: number[] = [];
    while (moments.length < 4) {
      const t = r.range(0, duration);
      if (movies.every((w) => t < w.shownFrom || t > w.shownTo)) moments.push(t);
    }
    for (const t of moments) {
      await seek(page, t);
      await settle(page);
      const state = await frameState(page);
      expect(state.camera).toBeTruthy();
      const shot = await page.screenshot();
      await page.waitForTimeout(300);
      await settle(page);
      // Held at one moment, the picture does not change by a single pixel.
      const still = await page.screenshot();
      const diff = await pixelDiff(page, shot, still);
      expect(diff.changed, `pixels changed while held at t=${t.toFixed(2)} s`).toBe(0);

      // Go somewhere else entirely, then come back: exactly the same camera, and every print in
      // exactly the same place, lift and turn. (Pixels can differ a little here, in how sharply the
      // browser has redrawn a photo it showed smaller a moment ago; the TV video in Phase 4 waits for
      // full sharpness before it takes each frame.)
      await seek(page, (t + duration / 2) % duration);
      await settle(page);
      await seek(page, t);
      await settle(page);
      expect(await frameState(page), `state at t=${t.toFixed(2)} s`).toEqual(state);
    }
  });
}
