/** The disk doesn't always take a change at once. What the family wrote is saved all the same. */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, settle, visiblePoint } from './helpers.ts';

/** The next so many times a box is written, it can't be. */
const heldFor = (page: Page, times: number) =>
  page.evaluate((times) => {
    const { prototype } = FileSystemFileHandle;
    const { createWritable } = prototype;
    let left = times;
    prototype.createWritable = function (this: FileSystemFileHandle, ...how) {
      if (this.name.startsWith('project.json') && left-- > 0) {
        return Promise.reject(new DOMException('held', 'NoModificationAllowedError'));
      }
      return createWritable.apply(this, how);
    };
  }, times);

test('a note that couldn’t be saved is saved a moment later, by itself', async ({ page }) => {
  await openStandInBox(page, 12);
  const line = page.getByRole('status').filter({ hasText: 'Your last change could not be saved.' });
  const photo = page.locator('.print--photo').first();
  const { x, y } = await visiblePoint(page, photo);
  await page.mouse.click(x, y);
  await settle(page);
  await page.waitForTimeout(800);
  await heldFor(page, 1);
  await page.keyboard.type('Her first goal');
  await expect(line).toBeVisible();
  await expect(line).toBeHidden({ timeout: 4000 });
  await page.reload();
  await page.getByRole('button', { name: /For Emma/ }).click();
  await expect(page.locator('.print--photo', { hasText: 'Her first goal' })).toHaveCount(1);
});

test('back at the boxes and in again, it is as they left it', async ({ page }) => {
  await openStandInBox(page, 12);
  const { x, y } = await visiblePoint(page, page.locator('.print--photo').first());
  await page.mouse.click(x, y);
  await settle(page);
  await page.waitForTimeout(800);
  await heldFor(page, 2);
  await page.keyboard.type('Her first goal');
  await page.getByRole('button', { name: 'Boxes', exact: true }).click();
  await page.getByRole('button', { name: /For Emma/ }).click();
  await expect(page.locator('.print--photo', { hasText: 'Her first goal' })).toHaveCount(1);
});
