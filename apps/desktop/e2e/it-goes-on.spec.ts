/**
 * Something in the drawing of a story breaks. What broke once emptied the whole window, in front of everybody: now they
 * are back at their table, nothing is lost, and it can be tried again.
 */
import { expect, type Page, test } from '@playwright/test';
import { ON_PURPOSE, openStandInBox } from './helpers.ts';

/** From now on, or no longer, nothing can be drawn in the page: anywhere, or only while a story is shown. */
const breaks = (page: Page, where: 'nowhere' | 'in the story' | 'everywhere') =>
  page.evaluate(
    ([now, words]) => {
      const w = window as unknown as { __draws?: typeof document.createElementNS };
      w.__draws ??= document.createElementNS.bind(document);
      const draws = w.__draws as (space: string, name: string) => Element;
      document.createElementNS = ((space: string, name: string) => {
        if (now === 'everywhere' || (now === 'in the story' && document.querySelector('.watch')))
          throw new Error(words);
        return draws(space, name);
      }) as typeof document.createElementNS;
    },
    [where, ON_PURPOSE] as const,
  );

test('a story that breaks gives the table back, and can be tried again', async ({ page }) => {
  await openStandInBox(page, 12, { loves: 'guitar' });
  const prints = await page.locator('.print').count();
  await breaks(page, 'in the story');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.gentle')).toBeVisible();
  await breaks(page, 'nowhere');
  await expect(page.locator('.watch')).toHaveCount(0);
  await expect(page.locator('.print')).toHaveCount(prints);

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  await expect
    .poll(async () => Number(await page.locator('.watch').getAttribute('data-t')))
    .toBeGreaterThan(0.3);
});

test('where even the table breaks, the window is not left empty', async ({ page }) => {
  await openStandInBox(page, 12, { loves: 'guitar' });
  await breaks(page, 'everywhere');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button').click();
  // It begins anew, and the box stands on the shelf with all its photos.
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText('12 photos')).toBeVisible();
});
