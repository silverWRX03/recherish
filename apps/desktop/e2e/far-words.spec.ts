/**
 * Words are whole from far away too. On leaning ground the browser holds whatever is drawn at its full size at
 * least, and shrinks that without evening it out: held eight times too large, the thin strokes of a part's name
 * came and went in the last view. So in every look they are built at about the size they are seen.
 */
import { expect, test } from '@playwright/test';
import { openStandInBox, seek, watchDuration } from './helpers.ts';

const LOOKS = [
  'Family Table',
  'Celebration',
  'Party',
  'Golden Hour',
  'Postcards',
  'Remembrance',
] as const;

for (const name of LOOKS) {
  test(`words are built as they are seen in the last view: ${name}`, async ({ page }) => {
    await openStandInBox(page, 24);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    await seek(page, (await watchDuration(page)) - 1);
    const words = await page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '.watch .show-title, .watch .lettering, .watch .table-far-words .print',
        ),
      ].map((e) => {
        const seen = e.getBoundingClientRect();
        return { words: e.textContent, times: (e.offsetWidth * e.currentCSSZoom) / seen.width };
      }),
    );
    expect(words.length).toBeGreaterThan(1);
    for (const w of words) expect(w.times, `${w.words}: held so many times larger`).toBeLessThan(2);
  });
}
