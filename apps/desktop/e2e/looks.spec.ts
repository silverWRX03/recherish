/**
 * The new choices of the three looks, in made-up looks that stand in for Celebration: each loads, plays
 * from its first moment to its last, and shows the same moment the same way.
 */
import { expect, type Page, test } from '@playwright/test';
import { MADE_UP } from '../../../packages/themes/test/madeUpLooks.ts';
import { frameState, openStandInBox, pixelDiff, seek, settle, watchDuration } from './helpers.ts';

// Without the graphics card, which may round a dot differently each time it draws (same-moment.spec.ts).
test.use({ launchOptions: { args: ['--use-angle=d3d11-warp'] } });

type Which = keyof typeof MADE_UP;

/** The app with one of them in Celebration's place. */
async function dressed(page: Page, which: Which, photos = 24): Promise<string[]> {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(String(e)));
  for (const file of ['theme', 'line'] as const) {
    await page.route(`**/themes/celebration/${file}.json*`, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `export default ${JSON.stringify(MADE_UP[which][file])}`,
      }),
    );
  }
  await openStandInBox(page, photos);
  return wrong;
}

async function watch(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  return watchDuration(page);
}

/** Megapixels of everything the browser holds as layers. */
async function layers(page: Page, look: () => Promise<void>): Promise<number> {
  const client = await page.context().newCDPSession(page);
  let all: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) all = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  await look();
  await expect.poll(() => all.length).toBeGreaterThan(20);
  return all.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6;
}

for (const which of Object.keys(MADE_UP) as Which[]) {
  test(`every new choice plays, and a moment always looks the same: ${which}`, async ({ page }) => {
    const wrong = await dressed(page, which);
    const duration = await watch(page);
    for (const t of [1.5, duration * 0.31, duration * 0.72, duration - 6.5, duration - 0.5]) {
      await seek(page, t);
      await settle(page);
      const state = await frameState(page);
      const shot = await page.screenshot();
      await page.waitForTimeout(200);
      expect((await pixelDiff(page, shot, await page.screenshot())).changed).toBe(0);
      await seek(page, (t + duration / 2) % duration);
      await settle(page);
      await seek(page, t);
      await settle(page);
      expect(await frameState(page), `at ${t.toFixed(2)} s`).toEqual(state);
    }
    expect(wrong).toEqual([]);
  });

  test(`a big box stays within what the browser can hold: ${which}`, async ({ page }) => {
    await dressed(page, which, 200);
    const duration = await watch(page);
    await seek(page, duration - 1);
    expect(await layers(page, () => seek(page, duration - 0.6))).toBeLessThan(80);
  });
}

test('each part has its own ground, and all of it turns to evening at the end', async ({
  page,
}) => {
  await dressed(page, 'loud');
  const duration = await watch(page);
  const behind = () =>
    page.locator('.watch .show').evaluate((e) => getComputedStyle(e).backgroundColor);
  const seen = new Set<string>();
  for (let t = 1; t < duration - 14; t += 4) {
    await seek(page, t);
    seen.add(await behind());
  }
  expect(seen).toEqual(new Set(['rgb(240, 78, 58)', 'rgb(36, 62, 190)', 'rgb(255, 184, 32)']));
  const evening = page.locator('.watch .show-dusk-ground').first();
  await expect(evening).toBeHidden();
  await seek(page, duration - 0.5);
  await expect(evening).toHaveCSS('opacity', '1');
});
