/** Things done in the wrong order, or half done: nothing is lost by it, and nothing jumps. */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, settle, visiblePoint, whenSaved } from './helpers.ts';

interface Saved {
  nodes: { id: string; kind: string; groupId?: string; back?: { note?: string } }[];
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

/** Four more photos, of a year of their own. */
const addFour = (page: Page) =>
  page.evaluate(async () => {
    const more = new DataTransfer();
    for (let i = 0; i < 4; i++) {
      const canvas = new OffscreenCanvas(400, 300);
      const pen = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      pen.fillStyle = `hsl(${i * 80} 60% 50%)`;
      pen.fillRect(0, 0, 400, 300);
      pen.clearRect(40 + i * 70, 60, 60, 60);
      const photo = await canvas.convertToBlob({ type: 'image/jpeg' });
      more.items.add(new File([photo], `IMG_2025060${i + 1}_1${i}0000.jpg`, { type: photo.type }));
    }
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    input.files = more.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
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

test('undoing "Add photos" with one of them in the hand shows the table again', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  const prints = page.locator('.print--photo');
  const before = await prints.count();
  await addFour(page);
  await expect(prints).toHaveCount(before + 4);
  await settle(page);
  const added = (await saved(page)).nodes.filter((n) => n.kind === 'photo').at(-1)?.id as string;
  await pickUp(page, added);
  await button(page, 'Undo').click();
  await expect(prints).toHaveCount(before);
  await settle(page);
  await expect(prints.first()).toBeInViewport();
  await expect(button(page, 'Whole table')).toBeVisible();
  await button(page, 'Redo').click();
  await expect(prints).toHaveCount(before + 4);
});

test('what is said after adding waits until they have watched', async ({ page }) => {
  await openStandInBox(page, 12);
  const line = page.locator('.gentle');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'First steps.avi',
      mimeType: 'video/x-msvideo',
      buffer: Buffer.from('not a movie anyone can open'),
    });
  await expect(line).toContainText('“First steps” couldn’t be opened.');
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  await expect(line).toBeHidden();
  // Longer than it is ever there.
  await page.waitForTimeout(7000);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();
  await expect(line).toBeVisible();
  await expect(line).toHaveCount(0, { timeout: 24_000 });
});

test('what is said after adding stays until somebody is there to read it', async ({ page }) => {
  await openStandInBox(page, 12);
  const line = page.locator('.gentle');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'First steps.avi',
      mimeType: 'video/x-msvideo',
      buffer: Buffer.from('not a movie anyone can open'),
    });
  await expect(line).toContainText('“First steps” couldn’t be opened.');
  // They are in the kitchen.
  await page.waitForTimeout(9000);
  await expect(line).toHaveCSS('opacity', '1');
  // Back again: time enough to read it, and then it goes.
  await page.mouse.move(400, 300);
  await page.mouse.move(420, 310);
  await page.waitForTimeout(12_000);
  await expect(line).toHaveCSS('opacity', '1');
  await expect(line).toHaveCount(0, { timeout: 12_000 });
});

test('photos that come in while a note is being written leave the writer in peace', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  const [note, tools] = [page.locator('.back-input'), page.locator('.print-tools')];
  const id = (await saved(page)).nodes.find((n) => n.kind === 'photo')?.id as string;
  await pickUp(page, id);
  await note.pressSequentially('We drove all ');
  await settle(page);
  const [was, had] = [await tools.boundingBox(), (await saved(page)).nodes.length];
  await addFour(page);
  await expect.poll(async () => (await saved(page)).nodes.length).toBeGreaterThan(had);
  await page.keyboard.type('night to get there.');
  // Longer than the table takes to fly anywhere.
  await page.waitForTimeout(2500);
  await expect(note).toHaveValue('We drove all night to get there.');
  const is = await tools.boundingBox();
  expect(is?.x).toBeCloseTo(was?.x as number, 0);
  expect(is?.y).toBeCloseTo(was?.y as number, 0);

  // Put down, it lies on the whole table with the new ones.
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(button(page, 'Whole table')).toHaveAttribute('aria-current', /./);
  await expect(page.locator('.print--photo')).toHaveCount(16);
  const kept = (await saved(page)).nodes.find((n) => n.id === id);
  expect(kept?.back?.note).toBe('We drove all night to get there.');
});

test('what is said never lies over the buttons of the photo in the hand', async ({ page }) => {
  await openStandInBox(page, 12);
  const id = (await saved(page)).nodes.find((n) => n.kind === 'photo')?.id as string;
  await pickUp(page, id);
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'First steps.avi',
      mimeType: 'video/x-msvideo',
      buffer: Buffer.from('not a movie anyone can open'),
    });
  await expect(page.locator('.gentle')).toContainText('“First steps” couldn’t be opened.');
  const [line, tools] = [page.locator('.gentle'), page.locator('.print-tools')];
  const [a, b] = [await line.boundingBox(), await tools.boundingBox()];
  if (!a || !b) throw new Error('One of them is not there.');
  expect(a.y + a.height < b.y || a.y > b.y + b.height).toBe(true);
});
