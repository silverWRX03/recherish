/**
 * Zooming without a wheel: the two buttons, the keys, two fingers on a touch screen and on a touchpad. And going up
 * close to a home movie in Watch: what lies on the table is only moved and enlarged on the way, not drawn anew in
 * every picture. It was, thousands of pieces a second, and beside a playing movie the picture stuttered.
 */
import { expect, type Page } from '@playwright/test';
import { openStandInBox, test } from './helpers.ts';

const zoomOf = (page: Page) =>
  page.locator('.table').evaluate((el) => Number((el as HTMLElement).dataset.zoom));

/** The zoom once the table lies still. */
async function rests(page: Page): Promise<number> {
  let was = Number.NaN;
  await expect
    .poll(
      async () => {
        const now = await zoomOf(page);
        const still = now === was;
        was = now;
        return still;
      },
      { intervals: [250] },
    )
    .toBe(true);
  return was;
}

test('nearer and further off with buttons and keys', async ({ page }) => {
  await openStandInBox(page, 20);
  const whole = await rests(page);
  const nearer = page.getByRole('button', { name: 'Zoom in' });
  const further = page.getByRole('button', { name: 'Zoom out' });

  await nearer.click();
  expect((await rests(page)) / whole).toBeCloseTo(1.6, 1);
  // Pressed twice quickly it goes twice as far.
  await nearer.dblclick();
  expect((await rests(page)) / whole).toBeCloseTo(1.6 ** 3, 0);
  await page.keyboard.press('-');
  await page.keyboard.press('Control+-');
  expect((await rests(page)) / whole).toBeCloseTo(1.6, 1);

  // Held down, it goes on.
  await nearer.hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  expect((await rests(page)) / whole).toBeGreaterThan(2);

  // And never so far that the photos are lost.
  for (let i = 0; i < 14; i++) await further.click();
  expect((await rests(page)) / whole).toBeCloseTo(0.6, 1);

  // With a photo in the hand it steps back, as the names along the bottom do.
  await page.keyboard.press('Home');
  await rests(page);
  await page.locator('.print--photo').last().click();
  await expect(page.locator('.zoom')).toBeHidden();
});

test.describe('two fingers', () => {
  test.use({ hasTouch: true });
  test('zoom the table, not the page', async ({ page }) => {
    await openStandInBox(page, 20);
    const cdp = await page.context().newCDPSession(page);
    for (const how of ['touch', 'mouse'] as const) {
      for (const by of [2, 0.5]) {
        const was = await rests(page);
        await cdp.send('Input.synthesizePinchGesture', {
          x: 640,
          y: 400,
          scaleFactor: by,
          relativeSpeed: 800,
          gestureSourceType: how,
        });
        const times = (await rests(page)) / was;
        if (by > 1) expect(times, how).toBeGreaterThan(1.5);
        else expect(times, how).toBeLessThan(0.7);
      }
    }
    expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
    await expect(page.locator('.print--turned')).toHaveCount(0);
  });
});

for (const [look, loves] of [
  ['Family Table', undefined],
  ['Remembrance', undefined],
  ['Celebration', 'soccer'],
] as const) {
  test(`nothing is drawn anew on the way up to a home movie: ${look}`, async ({
    page,
    browser,
  }) => {
    await openStandInBox(page, 30, { movies: 1, ...(loves ? { loves } : {}) });
    await page.getByRole('button', { name: 'Look & songs, settings' }).click();
    await page.getByRole('menuitemradio', { name: look, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await page.waitForFunction(() => (window.__recherishWatch?.movies.length ?? 0) > 0);
    const from = await page.evaluate(() => window.__recherishWatch?.movies[0]?.start as number);
    const go = (steps: number, t0: number, by: number) =>
      page.evaluate(
        async ([n, a, d]) => {
          for (let i = 0; i < (n as number); i++) {
            window.__recherishWatch?.seek((a as number) + i * (d as number));
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          }
        },
        [steps, t0, by],
      );
    await go(1, from + 0.2, 0);
    await page.waitForTimeout(1500);

    const cdp = await browser.newBrowserCDPSession();
    let pieces = 0;
    cdp.on('Tracing.dataCollected', ({ value }) => {
      pieces += value.filter((e) => (e as { name?: string }).name === 'RasterTask').length;
    });
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.start', {
      transferMode: 'ReportEvents',
      traceConfig: { includedCategories: ['cc', 'devtools.timeline'] },
    });
    const PICTURES = 40;
    await go(PICTURES, from + 0.2, 0.05);
    await cdp.send('Tracing.end');
    await done;
    console.log(`${look}: ${pieces} pieces in ${PICTURES} pictures`);
    // It was 21 to 36 for every picture, and is 0 to 5. Without a graphics card, as on GitHub, the pieces are smaller,
    // and it is 10.
    expect(pieces / PICTURES).toBeLessThan(14);
  });
}
