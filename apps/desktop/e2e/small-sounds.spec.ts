/** The small sounds under the music: on time in Watch, silent when the story stands still, and one row to be without. */
import { expect, type Page, test } from '@playwright/test';
import { gear, openStandInBox, settle, watchDuration } from './helpers.ts';

/** Writes down each small sound as it is handed to the PC, and where the story was then. */
async function overhear(page: Page) {
  await page.addInitScript(() => {
    const all: { source: AudioBufferSourceNode; t: number; ahead: number; stopped?: number }[] = [];
    Object.assign(window, { __handed: all });
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...more) {
      const t = Number(document.querySelector<HTMLElement>('.player')?.dataset.t);
      all.push({ source: this, t, ahead: when - this.context.currentTime });
      return start.call(this, when, ...more);
    };
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      const one = all.find((a) => a.source === this);
      if (one) one.stopped = when - this.context.currentTime;
      return stop.call(this, when);
    };
  });
  return () =>
    page.evaluate(() =>
      (
        window as never as { __handed: { t: number; ahead: number; stopped?: number }[] }
      ).__handed.map(({ t, ahead, stopped }) => ({ t, ahead, stopped })),
    );
}
const row = (page: Page) => page.getByRole('menuitemcheckbox', { name: 'Small sounds' });
const at = (page: Page) =>
  page.locator('.player').evaluate((e) => Number((e as HTMLElement).dataset.t));
const small = (page: Page) =>
  page.evaluate(() => (window.__recherishWatch?.small ?? []).map((s) => s.start));

test('a ball is heard as it comes down, and no more once somebody would rather be without', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const handed = await overhear(page);
  await openStandInBox(page, 24, { loves: 'tennis' });
  await gear(page).click();
  await expect(row(page)).toBeChecked();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await watchDuration(page);
  const [first = 0, second = 0] = await small(page);
  await expect.poll(() => at(page), { timeout: 60_000 }).toBeGreaterThan(second + 0.1);
  const heard = await handed();
  expect(heard.length).toBeGreaterThanOrEqual(2);
  // Told so far ahead, each is meant for the moment the ball touches the ground: 0.2 is a slow PC's worst picture.
  for (const [i, start] of [first, second].entries()) {
    const { t, ahead } = heard[i] as (typeof heard)[number];
    expect(Math.abs(t + ahead - start)).toBeLessThan(0.2);
  }
  // The story stands still, and nothing that was meant for later is heard.
  await page.keyboard.press(' ');
  await page.waitForTimeout(300);
  const still = (await handed()).length;
  await page.waitForTimeout(800);
  expect(await handed()).toHaveLength(still);
  await page.keyboard.press('Escape');
  await settle(page);

  await gear(page).click();
  await row(page).click();
  await expect(row(page)).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await watchDuration(page);
  expect(await small(page)).toEqual([]);
  await expect.poll(() => at(page), { timeout: 60_000 }).toBeGreaterThan(second + 0.1);
  expect(await handed()).toHaveLength(still);
  await page.keyboard.press('Escape');
  await settle(page);
  // Undo brings them back, as it does everything.
  await page.getByRole('button', { name: 'Undo' }).click();
  await gear(page).click();
  await expect(row(page)).toBeChecked();
});

test('Remembrance is quiet, and says nothing of small sounds', async ({ page }) => {
  await openStandInBox(page, 12, { loves: 'tennis' });
  await gear(page).click();
  await page.getByRole('menuitemradio', { name: 'Remembrance' }).click();
  await gear(page).click();
  await expect(page.getByRole('menuitemradio', { name: 'Remembrance' })).toBeChecked();
  await expect(row(page)).toHaveCount(0);
});
