/**
 * The same moment is the same page, however one got there: played up to it, jumped to it, or come back from
 * later. Pixels can't say that alone, as the browser may keep a photo as sharp as it was a moment ago.
 */
import { expect, test } from '@playwright/test';
import { type Piece, pageNow, pagesApart, seek, watchDuration } from './helpers.ts';

// A graphics card paints a canvas a hair differently each time.
test.use({ launchOptions: { args: ['--use-angle=d3d11-warp'] } });

const LOOKS = [
  { look: 'celebration', name: 'Celebration', box: '' },
  { look: 'party', name: 'Party', box: '' },
  { look: 'golden-hour', name: 'Golden Hour', box: '&life=couple' },
  { look: 'postcards', name: 'Postcards', box: '&life=trip' },
];

for (const { look, name, box } of LOOKS) {
  test(`the same moment is the same page, from wherever one comes: ${name}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(`/?standins=24${box}`);
    await expect
      .poll(() => page.locator('.print--photo').count(), { timeout: 90_000 })
      .toBeGreaterThanOrEqual(24);
    await expect(page.getByText('Adding photos…')).toBeHidden();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch .show')).toHaveAttribute('data-look', look);

    const end = await watchDuration(page);
    // The opening, the first photos, the turn to another part, the pull-back, and the ending.
    const moments = [2.5, end * 0.16, end * 0.33, end * 0.48, end * 0.7, end - 9, end - 1];
    // First each is jumped to, and nothing later has been shown yet.
    const jumped: Piece[][] = [];
    for (const t of moments) {
      await seek(page, t);
      jumped.push(await pageNow(page));
      expect(jumped.at(-1)?.length).toBeGreaterThan(40);
    }
    const same = async (i: number, how: string) => {
      const t = moments[i] as number;
      const now = await pageNow(page);
      expect(pagesApart(now, jumped[i] as Piece[]), `${how}, at ${t.toFixed(2)} s`).toEqual([]);
    };
    // One picture later (60 a second) is another page already: a moment that is off by one would be told apart. Not
    // at every one of them, as now and then nothing moves.
    let another = 0;
    for (const [i, t] of moments.entries()) {
      await seek(page, t + 1 / 60);
      if (pagesApart(await pageNow(page), jumped[i] as Piece[]).length > 0) another++;
    }
    expect(another, 'moments that are told apart').toBeGreaterThan(moments.length / 2);
    // Then from the end, backwards.
    await seek(page, end);
    for (let i = moments.length - 1; i >= 0; i--) {
      await seek(page, moments[i] as number);
      await same(i, 'come back to');
    }
    // And in steps, as when it is played or filmed.
    for (const [i, t] of moments.entries()) {
      for (let k = 12; k >= 0; k--) await seek(page, t - k * 0.2);
      await same(i, 'played up to');
    }
  });
}
