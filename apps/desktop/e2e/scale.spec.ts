/**
 * Exit criterion 4: 500 prints pan and zoom smoothly. Headless browsers draw without the graphics
 * card, so the limits here are loose; the numbers are printed for a person to compare over time.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox } from './helpers.ts';

test.describe.configure({ timeout: 420_000 });

/** Frame-to-frame times while `drive` runs. */
async function frameTimes(page: Page, drive: () => Promise<void>): Promise<number[]> {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    let last = performance.now();
    const tick = (now: number) => {
      w.__frames.push(now - last);
      last = now;
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await drive();
  return page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__stop = true;
    return w.__frames.slice(2);
  });
}

function summary(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
  return { frames: times.length, median: at(0.5), p95: at(0.95) };
}

test('500 prints pan and zoom smoothly', async ({ page }) => {
  await openStandInBox(page, 500);
  const table = page.locator('.table');
  const box = await table.boundingBox();
  if (!box) throw new Error('no table');
  // Every print is drawn, together: each by itself, the browser runs out of room and leaves some out.
  const cdp = await page.context().newCDPSession(page);
  let drawings = 0;
  cdp.on('LayerTree.layerTreeDidChange', (e) => {
    drawings = e.layers?.length ?? drawings;
  });
  await cdp.send('LayerTree.enable');
  // It tells when something changes: a button under the pointer will do.
  await page.getByRole('button', { name: 'Whole table' }).hover();
  // While a print fades in it is drawn by itself. On a slow PC some still do now, so it has until they are all there.
  await expect.poll(() => drawings || Infinity, { timeout: 30_000 }).toBeLessThan(60);
  await cdp.send('LayerTree.disable');

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  const zooming = await frameTimes(page, async () => {
    await page.mouse.move(cx, cy);
    for (let i = 0; i < 24; i++) await page.mouse.wheel(0, -120);
    for (let i = 0; i < 24; i++) await page.mouse.wheel(0, 120);
  });
  const panning = await frameTimes(page, async () => {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 400, cy - 150, { steps: 40 });
    await page.mouse.move(cx + 300, cy + 100, { steps: 40 });
    await page.mouse.up();
  });
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const watching = await frameTimes(page, () => page.waitForTimeout(6000));

  const report = {
    zooming: summary(zooming),
    panning: summary(panning),
    watching: summary(watching),
  };
  console.log('frame times (ms) with 500 prints:', JSON.stringify(report));
  // Only prints near the view are drawn.
  const drawn = await page.locator('.watch .print').count();
  expect(drawn).toBeLessThan(200);
  // At most three turns of a 60 Hz screen. That is 50 ms, which the clock gives as 49.9 or as 50.0; a
  // fourth would make it 67. GitHub's PCs have no graphics card and need a fourth now and then.
  for (const r of Object.values(report)) {
    expect(r.median).toBeLessThan(process.env.CI ? 68 : 51);
  }
});
