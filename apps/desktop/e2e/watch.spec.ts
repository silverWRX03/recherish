/**
 * Watch is a pure function of time: the same moment always looks the same, to the pixel, however
 * you got there. That is what lets the TV video (Phase 4) match what the family saw on screen.
 */

import { expect, type Page, test } from '@playwright/test';
import { rng } from '@recherish/engine';
import { openStandInBox, seek, settle, watchDuration } from './helpers.ts';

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

/** Everything seekTo decides, as drawn: the camera and each print's place, lift and turn. */
function frameState(page: Page) {
  return page.evaluate(() => ({
    camera: document.querySelector<HTMLElement>('.watch .table-world, .watch .show-world')?.style
      .transform,
    horizon: document.querySelector<HTMLElement>('.watch .table-horizon, .watch .show-horizon')
      ?.style.opacity,
    prints: [...document.querySelectorAll<HTMLElement>('.watch .print')].map((el) => [
      el.dataset.nodeId,
      el.style.transform,
      el.closest<HTMLElement>('.show-print')?.style.transform,
      el.style.getPropertyValue('--lift'),
      el.querySelector<HTMLElement>('.print-card')?.style.transform,
      el.querySelector('img')?.getAttribute('src'),
    ]),
  }));
}

/** Compares two screenshots inside the page: how many pixels changed, and by how much at most. */
function pixelDiff(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
    async ([one, two]) => {
      const read = async (b64: string) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, bmp.width, bmp.height).data;
      };
      const [x, y] = await Promise.all([read(one as string), read(two as string)]);
      let changed = 0;
      let largest = 0;
      for (let i = 0; i < x.length; i += 4) {
        const d = Math.max(
          Math.abs((x[i] as number) - (y[i] as number)),
          Math.abs((x[i + 1] as number) - (y[i + 1] as number)),
          Math.abs((x[i + 2] as number) - (y[i + 2] as number)),
        );
        if (d > 0) changed++;
        if (d > largest) largest = d;
      }
      return { changed, largest, total: x.length / 4 };
    },
    [a.toString('base64'), b.toString('base64')],
  );
}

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

  const duration = await watchDuration(page);
  const lastHold = await page.evaluate(() => window.__recherishWatch?.holds.at(-1)?.t ?? 0);
  await seek(page, lastHold);
  await settle(page);
  const before = await brightness(page, await page.screenshot());
  await seek(page, duration);
  await settle(page);
  const after = await brightness(page, await page.screenshot());
  expect(after).toBeLessThan(before * 0.8);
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
