/** The lid of a new box, in any window and however a date is written. */
import { expect, type Page, test } from '@playwright/test';
import { openLid } from './helpers.ts';

async function lid(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New box' }).click();
  await expect(page.getByLabel('Who is it for?')).toBeFocused();
}

// The smallest window Recherish has, and all there is on a laptop of 1366x768 with everything at 150 %.
for (const [width, height] of [
  [640, 480],
  [910, 432],
] as const) {
  test(`all of it is in a window of ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await lid(page);
    await page.keyboard.type('Emma');
    for (const occasion of ['Graduation', 'Memorial', 'Family trip']) {
      await page.getByRole('button', { name: occasion }).click();
      for (const name of ['Not now', 'Open box']) {
        await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
      }
      await expect(page.getByText('Who is it for?')).toBeInViewport({ ratio: 1 });
    }
  });
}

test('a year written in two figures is the one they mean', async ({ page }) => {
  await lid(page);
  await page.keyboard.type('Emma');
  const birthday = page.getByLabel('Their birthday');
  const write = async () => {
    await birthday.click({ position: { x: 14, y: 18 } });
    await page.keyboard.type('051208');
  };
  await write();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(birthday).toHaveValue('2008-05-12');
  await birthday.fill('');
  // Straight on, with the cursor still in it.
  await write();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
  await openLid(page);
  await expect(birthday).toHaveValue('2008-05-12');
});

test('the Tab key stays on the open lid, and then goes back to where it was', async ({ page }) => {
  await page.goto('/');
  const open = page.getByRole('button', { name: 'New box' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Who is it for?')).toBeFocused();
  const onTheLid = () =>
    page.evaluate(() => {
      const at = document.activeElement;
      // Past the last button the browser itself may have it, but never something under the lid.
      return at === document.body || Boolean(at?.closest('.lid'));
    });
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    expect(await onTheLid(), `after ${i + 1} presses`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Who is it for?')).toBeHidden();
  await expect(open).toBeFocused();
});
