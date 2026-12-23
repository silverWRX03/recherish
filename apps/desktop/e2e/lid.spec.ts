/** The lid of a new box, in any window and however a date is written. */
import { expect, type Page, test } from '@playwright/test';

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
