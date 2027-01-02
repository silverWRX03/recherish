/** The boxes on the table: opening them, and throwing one away. */
import { setTimeout as wait } from 'node:timers/promises';
import { expect, type Page, test } from '@playwright/test';
import { openLid } from './helpers.ts';
import { onMadeUpPC } from './pc.ts';

const EMMA = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a41';

test('a box that can’t be opened keeps nobody from the others', async ({ page }) => {
  await onMadeUpPC(page, { open_box: { [EMMA]: 'gone' } });
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).click();
  await expect(page.getByRole('status')).toContainText('This box could not be opened.');
  await page.getByRole('button', { name: /Jonas/ }).click();
  await expect(page.locator('.table')).toBeVisible();
});

/** Asks to throw Emma's box away, and presses the answer twice, as some people press everything. */
async function throwAwayTwice(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).click();
  await expect(page.locator('.table')).toBeVisible();
  await openLid(page);
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByText('It goes to the Recycle Bin.')).toBeVisible();
  await wait(700);
  const b = await page.getByRole('button', { name: 'Throw away' }).boundingBox();
  if (!b) throw new Error('not on screen');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (const clickCount of [1, 2]) {
    await page.mouse.down({ clickCount });
    await wait(50);
    await page.mouse.up({ clickCount });
    await wait(130);
  }
  await wait(900);
  const asked = await page.evaluate(() => (window as unknown as { __asked: string[] }).__asked);
  return asked.filter((what) => what.startsWith('throw_away'));
}

test('a double-click doesn’t throw a box away for good when the Recycle Bin can’t take it', async ({
  page,
}) => {
  await onMadeUpPC(page, { throw_away: 'no bin' });
  expect(await throwAwayTwice(page)).toEqual(['throw_away']);
  await expect(page.getByText('The Recycle Bin can’t take it.')).toBeVisible();
  // Asked, and answered: now it goes.
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByRole('button', { name: /Jonas/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Emma/ })).toBeHidden();
});

test('a double-click throws a box away once, and nothing is said to have gone wrong', async ({
  page,
}) => {
  await onMadeUpPC(page, { throw_away: 'slowly' });
  expect(await throwAwayTwice(page)).toEqual(['throw_away']);
  await expect(page.getByRole('button', { name: /Emma/ })).toBeHidden();
  await expect(page.getByText('This box could not be thrown away.')).toBeHidden();
});

test('under the mouse the lid comes all the way off, and stays on where nobody can look', async ({
  page,
}) => {
  await onMadeUpPC(page, { away: { [EMMA]: { drive: 'E' } } });
  // The box never finishes opening, so there is time to look.
  await page.addInitScript(() => {
    type Asking = {
      __TAURI_INTERNALS__: { invoke(what: string, args?: object): Promise<unknown> };
    };
    const inside = (window as unknown as Asking).__TAURI_INTERNALS__;
    const { invoke } = inside;
    inside.invoke = (what, args) =>
      what === 'open_box' ? new Promise(() => undefined) : invoke(what, args);
  });
  await page.goto('/');
  /** How far a box's lid is above it. */
  const lifted = (name: RegExp) =>
    page
      .getByRole('button', { name })
      .locator('.sb-lid')
      .evaluate((lid) => new DOMMatrix(getComputedStyle(lid).transform).m43);
  await page.getByRole('button', { name: /Emma/ }).hover();
  await page.waitForTimeout(500);
  expect(await lifted(/Emma/)).toBe(0);
  await page.getByRole('button', { name: /Jonas/ }).click();
  await expect.poll(() => lifted(/Jonas/)).toBeGreaterThan(150);
});
