/**
 * The UI audit gate (AGENTS.md), automated: at most five controls on the top bar, no jargon on any
 * default screen, and at least 85% of the window left open for the table.
 */
import { expect, test } from '@playwright/test';
import {
  BANNED,
  boxName,
  gear,
  openLid,
  openStandInBox,
  surfaceText,
  visiblePoint,
} from './helpers.ts';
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
  await expect(boxName(page)).toHaveText('For Sam and Alex');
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
  await gear(page).click();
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

/** Just before and after each width where something moves, and the usual screens. */
const WIDTHS = [
  640, 700, 820, 821, 900, 901, 920, 921, 1093, 1180, 1280, 1366, 1420, 1421, 1440, 1460, 1461,
  1536, 1600, 1700, 1920, 2560,
];
for (const [whose, box] of Object.entries({
  'a short name': { name: 'Emma' },
  'a long name and much they love': {
    name: 'Maximiliana and Christopher',
    activities: ['mens-gymnastics', 'running', 'gymnastics'],
  },
}))
  test(`the bar, the box’s line and the gear never touch, however small the window is: ${whose}`, async ({
    page,
  }) => {
    // As on the PC, where there is a fifth control to find room for.
    await onMadeUpPC(page, { photos: 24, ...box });
    await page.goto('/');
    await page.getByRole('button', { name: new RegExp(box.name) }).click();
    await expect(page.locator('.topbar-bar > *')).toHaveCount(5);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 600 });
      const { parts, name, change } = await page.evaluate(() => {
        const of = (s: string) => {
          const { left, right, top, bottom } = (
            document.querySelector(s) as Element
          ).getBoundingClientRect();
          return { s, left, right, top, bottom };
        };
        const title = document.querySelector('.box-name-title') as Element;
        const words = document.createRange();
        words.selectNodeContents(title);
        return {
          parts: ['.topbar-bar', '.box-name', '.gear-button', '.pills', '.zoom'].map(of),
          // To a fraction of a pixel: that much too little, and it ends in dots.
          name: {
            has: title.getBoundingClientRect().width,
            needs: words.getBoundingClientRect().width,
          },
          change: of('.box-name-change'),
        };
      });
      for (const [i, a] of parts.entries()) {
        expect.soft(a.left, `${a.s} at ${width}`).toBeGreaterThanOrEqual(8);
        expect.soft(a.right, `${a.s} at ${width}`).toBeLessThanOrEqual(width - 8);
        for (const b of parts.slice(i + 1)) {
          const apart =
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
          expect.soft(apart, `${a.s} and ${b.s} at ${width}`).toBe(true);
        }
      }
      // The levels give way before the name does, and the word that says it can be changed is always there, whole.
      const levels = page.locator('.box-name-levels');
      await expect(levels).toBeVisible({ visible: width > 900 });
      if (width > 900 || box.name === 'Emma')
        expect.soft(name.has, `the name at ${width}`).toBeGreaterThanOrEqual(name.needs - 0.01);
      expect(name.has).toBeGreaterThan(90);
      expect(change.right).toBeLessThan((parts[1]?.right ?? 0) + 0.5);
      await expect(page.locator('.gear-word')).toBeVisible({ visible: width > 920 });
    }
    // The line says what it is about, and the way to the name leads on from there.
    await expect(page.locator('.box-name')).toContainText(`For ${box.name}`);
    await openLid(page);
    await expect(page.getByLabel('Who is it for?')).toHaveValue(box.name);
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
