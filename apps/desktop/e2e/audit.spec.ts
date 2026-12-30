/**
 * The UI audit gate (AGENTS.md), automated: at most five controls on the top bar, no jargon on any
 * default screen, and at least 85% of the window left open for the table.
 */
import { expect, test } from '@playwright/test';
import { BANNED, openStandInBox, surfaceText, visiblePoint } from './helpers.ts';
import { onMadeUpPC } from './pc.ts';

test('a new box: one question, then an open table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);

  await page.getByRole('button', { name: 'New box' }).click();
  await expect(page.getByText('Who is it for?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open box' })).toBeDisabled();
  expect(await surfaceText(page)).not.toMatch(BANNED);

  await page.getByLabel('Who is it for?').fill('Sam and Alex');
  await page.getByRole('button', { name: 'Anniversary' }).click();
  await page.getByRole('button', { name: 'Open box' }).click();

  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
  await expect(page.locator('.box-name-title')).toHaveText('For Sam and Alex');
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeDisabled();
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // Back to the boxes: the new box is there, with its lid.
  await page.getByRole('button', { name: 'Boxes' }).click();
  await expect(page.getByRole('button', { name: /For Sam and Alex/ })).toBeVisible();
});

test('the table stays open: few controls, no jargon, no panels', async ({ page }) => {
  await openStandInBox(page, 60, { movies: 1 });

  // At most five controls on the bar (Undo and Redo are one pair), plus the one quiet gear.
  const bar = page.locator('.topbar-bar');
  const controls = await bar.evaluate((el) => el.children.length);
  expect(controls).toBeLessThanOrEqual(5);
  await expect(page.locator('.topbar > *')).toHaveCount(2);

  // Every visible control says what it does, in one or two words.
  const labels = await page
    .locator('.topbar button:visible')
    .evaluateAll((els) =>
      els.map((b) => (b.textContent?.trim() || b.getAttribute('aria-label')) ?? ''),
    );
  for (const label of labels) {
    expect(label.length).toBeGreaterThan(0);
    expect(label.split(/\s+/).filter((w) => w !== '&').length).toBeLessThanOrEqual(2);
  }

  // At least 85% of the window is table.
  const chrome = await page.evaluate(() => {
    const parts = ['.topbar-bar', '.gear-button', '.pills', '.box-name', '.zoom'];
    let area = 0;
    for (const sel of parts) {
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        area += r.width * r.height;
      }
    }
    return area / (innerWidth * innerHeight);
  });
  expect(chrome).toBeLessThan(0.15);

  expect(await surfaceText(page)).not.toMatch(BANNED);

  // The settings menu says it plainly too.
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('menuitemcheckbox', { name: 'Lamp light' })).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.keyboard.press('Escape');

  // A home movie is a print that says "Movie", and plays with no controls of its own.
  await expect(page.locator('.print--video .print-label')).toHaveText('Movie');
  const { x, y } = await visiblePoint(page, page.locator('.print--video'));
  await page.mouse.click(x, y);
  await expect(page.locator('video')).toHaveCount(1);
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.controls)).toBe(false);
  await expect(page.locator('.topbar > *')).toHaveCount(2);
  expect(await surfaceText(page)).not.toMatch(BANNED);
});

test('the bar, the box’s name and the gear never touch, however small the window is', async ({
  page,
}) => {
  // As on the PC, where there is a fifth control to find room for.
  await onMadeUpPC(page, { photos: 24 });
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).click();
  await expect(page.locator('.topbar-bar > *')).toHaveCount(5);
  const words = page.locator('.gear-word');
  for (const width of [640, 700, 820, 821, 920, 921, 1093, 1180, 1181, 1280, 1920]) {
    await page.setViewportSize({ width, height: 600 });
    const parts = await page.evaluate(() =>
      ['.topbar-bar', '.box-name', '.gear-button', '.pills', '.zoom'].map((s) => {
        const part = document.querySelector(s) as Element;
        const { left, right, top, bottom } = part.getBoundingClientRect();
        return { s, left, right, top, bottom };
      }),
    );
    for (const [i, a] of parts.entries()) {
      expect(a.left, `${a.s} at ${width}`).toBeGreaterThanOrEqual(8);
      expect(a.right, `${a.s} at ${width}`).toBeLessThanOrEqual(width - 8);
      for (const b of parts.slice(i + 1)) {
        const apart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${a.s} and ${b.s} at ${width}`).toBe(true);
      }
    }
    await expect(words).toBeVisible({ visible: width > 920 });
  }
  // The words on the name's own button say that it can be changed.
  await expect(page.locator('.box-name')).toHaveText('For Emma Change');
  await page.getByRole('button', { name: 'For Emma Change' }).click();
  await expect(page.getByLabel('Who is it for?')).toHaveValue('Emma');
});

test('movies that can’t be opened are turned away gently, in plain words', async ({ page }) => {
  await openStandInBox(page, 12);
  const before = await page.locator('.print').count();
  await page.locator('input[type="file"]:not([webkitdirectory])').setInputFiles([
    { name: 'Christmas 1998.avi', mimeType: 'video/x-msvideo', buffer: Buffer.alloc(4096, 7) },
    { name: 'Lake day.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(4096, 9) },
  ]);
  await expect(page.getByText('“Lake day” and 1 more couldn’t be opened.')).toBeVisible();
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page.locator('.gentle')).toContainText('Christmas 1998');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await expect(page.locator('.print')).toHaveCount(before);
});
