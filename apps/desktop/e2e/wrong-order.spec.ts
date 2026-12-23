/** Things done in the wrong order, or half done: nothing is lost by it, and nothing jumps. */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, settle, visiblePoint, whenSaved } from './helpers.ts';

interface Saved {
  nodes: { id: string; kind: string; groupId?: string }[];
}

const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        return JSON.parse(await (await file.getFile()).text()) as Saved;
      }
      throw new Error('no box');
    }),
  );

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function pickUp(page: Page, id: string): Promise<void> {
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(x, y);
  await expect(page.locator('.print-tools')).toBeVisible();
  await settle(page);
}

test('a date written just before leaving the box takes the photo to its place', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const id = (await saved(page)).nodes.find((n) => n.kind === 'photo' && n.groupId === 'g-unsure')
    ?.id as string;
  await pickUp(page, id);
  await button(page, 'Turn over').click();
  await page.locator(`[data-node-id="${id}"] .back-when`).fill('Summer 2015');
  await button(page, 'Boxes').click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect
    .poll(async () => (await saved(page)).nodes.find((n) => n.id === id)?.groupId)
    .toBe('g-age-5-9');
});

test('Esc closes the menu that is open, and leaves the photo in the hand', async ({ page }) => {
  await openStandInBox(page, 40);
  await pickUp(
    page,
    (await page.locator('.print--photo').nth(12).getAttribute('data-node-id')) as string,
  );
  const lamp = page.getByRole('menuitemcheckbox', { name: 'Lamp light' });
  await button(page, 'Settings').press('Enter');
  await page.keyboard.press('Tab');
  await expect(lamp).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(lamp).toBeHidden();
  await expect(button(page, 'Settings')).toBeFocused();
  await page.waitForTimeout(400);
  await expect(page.locator('.print-tools')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.print-tools')).toBeHidden();
});

test('the right button brings up nothing on the table, and helps where they write', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  // Pressed for real it would open a menu that no test can close.
  const nothing = (selector: string) =>
    page.evaluate((selector) => {
      const press = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      return !document.querySelector(selector)?.dispatchEvent(press);
    }, selector);
  for (const place of ['.print--photo', '.table', '.box-name', '.pills']) {
    expect(await nothing(place), place).toBe(true);
  }
  await page.locator('.box-name').click();
  expect(await nothing('#lid-who')).toBe(false);
});

test('a photo that was only turned over is nothing to undo', async ({ page }) => {
  await openStandInBox(page, 40);
  const photos = page.locator('.print--photo:not(:has(.back-note))');
  const [left, looked] = await photos.evaluateAll((all) =>
    [3, 9].map((n) => all[n]?.getAttribute('data-node-id') as string),
  );
  const pile = async () => (await saved(page)).nodes.find((n) => n.id === left)?.groupId;
  const was = await pile();
  await pickUp(page, left as string);
  await button(page, 'Leave out').click();
  await expect.poll(pile).not.toBe(was);
  await settle(page);
  await pickUp(page, looked as string);
  await page.keyboard.press('Escape');
  await expect(page.locator('.print-tools')).toBeHidden();
  await button(page, 'Undo').click();
  await expect.poll(pile).toBe(was);
});
