/**
 * The corner of the Boxes screen: "Bring box" for whoever has never dropped a folder anywhere, and the gear, for
 * somebody whose box won't open. With a PC that is only made up; the real chooser is tried in e2e-app.
 */
import { expect, type Page, test } from '@playwright/test';
import { BANNED, surfaceText } from './helpers.ts';
import { askedFor, onMadeUpPC } from './pc.ts';

const JONAS = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a42';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const since = async (page: Page, first: string) => {
  const asked = await askedFor(page);
  return asked.slice(asked.indexOf(first)).filter((what) => what !== 'list_boxes');
};

test('“Bring box” opens the chooser, and the box that is chosen', async ({ page }) => {
  await onMadeUpPC(page, { other: { choose: 7, bring_in: [JONAS] } });
  await page.goto('/');
  await button(page, 'Bring box').click();
  await expect(page.locator('.box-name-title')).toHaveText('For Jonas');
  expect((await since(page, 'choose')).slice(0, 3)).toEqual(['choose', 'bring_in', 'open_box']);
});

test('nothing chosen is nothing done, and a folder that is no box is said to be none', async ({
  page,
}) => {
  await onMadeUpPC(page, { other: { choose: null } });
  await page.goto('/');
  await button(page, 'Bring box').click();
  await expect(button(page, 'Bring box')).toBeEnabled();
  expect(await since(page, 'choose')).toEqual(['choose']);
  await expect(page.getByRole('status')).toHaveCount(0);

  await onMadeUpPC(page, { other: { choose: 7, bring_in: [] } });
  await page.goto('/');
  await button(page, 'Bring box').click();
  await expect(page.getByText('That’s no box. Choose the box’s own folder.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect(button(page, 'Bring box')).toBeEnabled();
});

test('the gear is here too, with what is about no box in particular', async ({ page }) => {
  const other = { where_kept: 'D:\\Pictures\\Recherish', show_kept: null };
  await onMadeUpPC(page, { other });
  await page.goto('/');
  const gear = button(page, 'Settings');
  const panel = page.locator('.popover-panel');
  await gear.click();
  await expect(panel.locator('.menu-item')).toHaveText([
    'Getting your photos',
    'About',
    'Advanced',
  ]);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await button(page, 'About').click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'About Recherish' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // "Open folder", beside where the boxes are kept.
  await gear.click();
  await button(page, 'Advanced').click();
  await expect(panel.locator('.menu-path')).toHaveText('D:\\Pictures\\Recherish');
  await button(page, 'Open folder').dblclick();
  await expect.poll(() => since(page, 'show_kept')).toEqual(['show_kept']);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('the corner stays clear of the heading, and gives way to the lid', async ({ page }) => {
  await onMadeUpPC(page);
  await page.goto('/');
  const heading = page.locator('.boxes-heading');
  const corner = page.locator('.boxes-corner');
  for (const [width, height] of [
    [640, 480],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    const [a, b] = [await heading.boundingBox(), await corner.boundingBox()];
    expect((a?.x ?? 0) + (a?.width ?? 0)).toBeLessThan((b?.x ?? 0) - 12);
    expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual(width - 8);
    await expect(page.locator('.gear-word')).toBeVisible();
    // Nothing runs out of the gear's button, nor into the one beside it.
    const [bring, gear, word] = await Promise.all(
      ['.boxes-bring', '.gear-button', '.gear-word'].map((one) => page.locator(one).boundingBox()),
    );
    expect((bring?.x ?? 0) + (bring?.width ?? 0)).toBeLessThan(gear?.x ?? 0);
    expect((word?.x ?? 0) + (word?.width ?? 0)).toBeLessThan((gear?.x ?? 0) + (gear?.width ?? 0));
  }
  await button(page, 'New box').click();
  await expect(page.getByLabel('Who is it for?')).toBeVisible();
  expect(await corner.evaluate((e) => e.closest('[inert]') !== null)).toBe(true);
});

test('in a browser there is only the gear', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, 'Settings')).toBeVisible();
  await expect(button(page, 'Bring box')).toHaveCount(0);
  await button(page, 'Settings').click();
  await expect(page.locator('.popover-panel .menu-item')).toHaveText([
    'Getting your photos',
    'About',
  ]);
});
