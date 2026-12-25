/** The sheets there are to read: how to get the photos here, and who made this. */
import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { BANNED, surfaceText } from './helpers.ts';

/** A box nobody has put anything in yet. */
async function emptyBox(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill('Emma');
  await page.getByRole('button', { name: 'Open box' }).click();
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
}

for (const [name, title] of [
  ['Getting your photos', 'Getting your photos'],
  ['About', 'About Recherish'],
] as const) {
  test(`“${name}” is a sheet that is easily put down`, async ({ page }) => {
    await emptyBox(page);
    const sheet = page.getByRole('dialog', { name: title });
    const open = async () => {
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.locator('.popover-panel').getByRole('button', { name }).click();
      await expect(sheet).toBeVisible();
      await expect(page.locator('.popover-panel')).toHaveCount(0);
    };

    await open();
    expect(await surfaceText(page)).not.toMatch(BANNED);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    await open();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toHaveCount(0);

    await open();
    await page.mouse.click(12, 300);
    await expect(sheet).toHaveCount(0);

    // In the smallest window its button is still in sight, whatever it says.
    await page.setViewportSize({ width: 640, height: 480 });
    await open();
    await expect(sheet.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByRole('heading', { name: title })).toBeInViewport({ ratio: 1 });
  });
}

test('the empty table says where to get the photos', async ({ page }) => {
  await emptyBox(page);
  const help = page.getByRole('button', { name: 'Getting your photos' });
  await help.click();
  await expect(page.getByRole('dialog', { name: 'Getting your photos' })).toBeVisible();
  await page.keyboard.press('Escape');
  // The keyboard is back where it was.
  await expect(help).toBeFocused();
});

test('“About” says which version it is, and whose free code is inside', async ({ page }) => {
  await emptyBox(page);
  const gear = page.getByRole('button', { name: 'Settings' });
  await gear.click();
  await page.getByRole('button', { name: 'About' }).click();
  const version = /^version = "(.+)"$/m.exec(readFileSync('Cargo.toml', 'utf8'))?.[1];
  expect(version).toBeTruthy();
  await expect(page.getByText(`Version ${version}`)).toBeVisible();

  await page.getByRole('button', { name: 'Licenses' }).click();
  const licenses = page.getByRole('dialog', { name: 'Licenses' });
  await expect(licenses).toContainText('GNU GENERAL PUBLIC LICENSE');
  for (const part of ['react 19', 'tauri 2', 'zod 4', '@fontsource-variable/caveat 5'])
    await expect(licenses).toContainText(part);
  // However long it is, it is the text that scrolls: the sheet and its button stay in the window.
  const back = licenses.getByRole('button', { name: 'Back' });
  await expect(back).toBeFocused();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 640, height: 480 },
  ]) {
    await page.setViewportSize(size);
    await expect(licenses).toBeInViewport({ ratio: 1 });
    await expect(back).toBeInViewport({ ratio: 1 });
  }
  await licenses.getByText('react 19').first().hover();
  await page.mouse.wheel(0, 4000);
  await expect
    .poll(() => page.locator('.sheet-body').evaluate((el) => el.scrollTop))
    .toBeGreaterThan(1000);

  // Back to where it was asked for, and then to the table.
  await page.keyboard.press('Escape');
  const about = page.getByRole('dialog', { name: 'About Recherish' });
  await expect(about.getByRole('button', { name: 'Done' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
