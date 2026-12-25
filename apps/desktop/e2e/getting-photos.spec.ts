/** "Getting your photos": four pages on one sheet, to be read with nothing but this PC. */
import { expect, type Page, test } from '@playwright/test';
import { PAGES } from '../src/ui/gettingPhotos.ts';
import { BANNED, surfaceText } from './helpers.ts';

async function openHelp(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill('Emma');
  await page.getByRole('button', { name: 'Open box' }).click();
  await page.getByRole('button', { name: 'Getting your photos' }).click();
  const sheet = page.getByRole('dialog', { name: 'Getting your photos' });
  await expect(sheet).toBeVisible();
  return sheet;
}

const [first, second] = PAGES as unknown as [(typeof PAGES)[0], (typeof PAGES)[0]];
const last = PAGES[PAGES.length - 1] as (typeof PAGES)[0];

test('every page is one press away, and says its steps', async ({ page }) => {
  const sheet = await openHelp(page);
  // The first one lies open at once.
  await expect(sheet.getByRole('tab', { name: first.name })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const high = (await sheet.boundingBox())?.height;
  for (const { name, lead, steps, asides, checked } of PAGES) {
    await sheet.getByRole('tab', { name }).click();
    const shown = sheet.getByRole('tabpanel');
    // Only this one, for the eye and for a screen reader.
    await expect(shown).toHaveCount(1);
    await expect(shown).toHaveAccessibleName(name);
    await expect(shown.getByText(lead)).toBeVisible();
    const said = shown.getByRole('listitem');
    await expect(said).toHaveCount(steps.length);
    for (const [i, step] of steps.entries())
      await expect(said.nth(i)).toHaveText(step.words + (step.more ?? ''));
    for (const words of [...(asides ?? []), ...(checked ? [checked] : [])])
      await expect(shown.getByText(words)).toBeVisible();
    expect(await surfaceText(page), name).not.toMatch(BANNED);
    // The sheet lies still while its pages change.
    expect((await sheet.boundingBox())?.height, name).toBe(high);
  }
  // There is nothing to press but the pills and the button: no links, no "Next".
  await expect(sheet.getByRole('link')).toHaveCount(0);
  await expect(sheet.getByRole('button')).toHaveCount(1);
});

test('the keyboard goes from page to page', async ({ page }) => {
  const sheet = await openHelp(page);
  const pill = (p: { name: string }) => sheet.getByRole('tab', { name: p.name });
  const isOpen = async (p: { name: string }) => {
    await expect(pill(p)).toBeFocused();
    await expect(pill(p)).toHaveAttribute('aria-selected', 'true');
    await expect(sheet.getByRole('tabpanel')).toHaveAccessibleName(p.name);
  };
  // From "Done" back over the page to the pills.
  await expect(sheet.getByRole('button', { name: 'Done' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(sheet.getByRole('tabpanel')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await isOpen(first);
  await page.keyboard.press('ArrowRight');
  await isOpen(second);
  await page.keyboard.press('End');
  await isOpen(last);
  await page.keyboard.press('ArrowRight');
  await isOpen(first);
  await page.keyboard.press('ArrowLeft');
  await isOpen(last);
  await page.keyboard.press('Home');
  await isOpen(first);
  // One Tab for all the pills, and the next is the page.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await expect(sheet.getByRole('tabpanel')).toBeFocused();
  await expect(sheet.getByRole('tabpanel')).toHaveAccessibleName(second.name);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Getting your photos' })).toBeFocused();
});

test('it asks nothing of the internet', async ({ page, baseURL }) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    const { origin, protocol } = new URL(r.url());
    if (/^(https?|wss?):$/.test(protocol) && origin !== new URL(baseURL ?? '').origin)
      asked.push(r.url());
  });
  const sheet = await openHelp(page);
  for (const { name } of PAGES) await sheet.getByRole('tab', { name }).click();
  // And with none there at all, every page is still to be read.
  await page.context().setOffline(true);
  for (const { name, lead } of PAGES) {
    await sheet.getByRole('tab', { name }).click();
    await expect(sheet.getByText(lead)).toBeVisible();
  }
  await page.context().setOffline(false);
  expect(asked).toEqual([]);
});

test('in the smallest window the steps scroll, and the rest stays in sight', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 480 });
  const sheet = await openHelp(page);
  const body = page.locator('.sheet-body');
  const inSight = async () => {
    await expect(sheet).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByRole('heading')).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
    for (const { name } of PAGES)
      await expect(sheet.getByRole('tab', { name })).toBeInViewport({ ratio: 1 });
  };
  for (const { name } of PAGES) {
    await sheet.getByRole('tab', { name }).click();
    // Each begins at its beginning, however far down the one before was read.
    expect(await body.evaluate((el) => el.scrollTop), name).toBe(0);
    await inSight();
    // Nothing sticks out at the side.
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBe(0);
    await sheet.getByRole('tabpanel').focus();
    await page.keyboard.press('End');
    await expect
      .poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
      .toBeLessThan(2);
    expect(await body.evaluate((el) => el.scrollTop), name).toBeGreaterThan(50);
    await inSight();
  }
});
