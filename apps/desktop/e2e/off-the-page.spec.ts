/**
 * In a long story most of the line lies far outside the picture. The browser goes through all that is on the page
 * for every picture, so whatever is out of sight is put away: but nothing that could be seen.
 */
import { expect, type Page, test } from '@playwright/test';
import { chooseLove, gear, openStandInBox, seek, watchDuration } from './helpers.ts';

/** Of the line's pieces and the drawings beside it: how many are shown, and which of the others are in the picture. */
const pieces = (page: Page) =>
  page.evaluate(() => {
    const all = [
      ...document.querySelectorAll<SVGElement>('.watch .show-piece, .watch .show-drawing'),
    ];
    const hidden = all.filter((e) => getComputedStyle(e).visibility === 'hidden');
    const inPicture = hidden.filter((e) =>
      [...e.querySelectorAll('path')].some((p) => {
        const { left, right, top, bottom } = p.getBoundingClientRect();
        return right > 0 && left < innerWidth && bottom > 0 && top < innerHeight;
      }),
    );
    return { all: all.length, shown: all.length - hidden.length, missing: inPicture.length };
  });

test('of a long line only what is near the picture is on the page, and at the end all of it', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openStandInBox(page, 120);
  await chooseLove(page, 'Guitar');
  await gear(page).click();
  await page.getByRole('menuitemradio', { name: 'About 15 minutes', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const duration = await watchDuration(page);
  const rests = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
  const late = (rests[rests.length - 1] as number) + 20;

  // From one photo to the next: now and then the line goes by, and never much of it.
  let most = 0;
  for (let t = late; t < late + 24; t += 3) {
    await seek(page, t);
    const { all, shown } = await pieces(page);
    expect(all).toBeGreaterThan(40);
    expect(shown, `at ${t.toFixed(0)} s`).toBeLessThan(all / 3);
    most = Math.max(most, shown);
  }
  expect(most).toBeGreaterThan(0);

  await seek(page, duration - 1);
  const last = await pieces(page);
  expect(last.missing, 'in the last view, but not shown').toBe(0);
  expect(last.shown).toBeGreaterThan(most * 2);
});
