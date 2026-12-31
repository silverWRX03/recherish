/** Who wrote a note: asked once, quietly, and from then on their handwriting tells it. */
import { expect, type Page, test } from '@playwright/test';
import { gear, openStandInBox, seek, settle, visiblePoint, whenSaved } from './helpers.ts';

/** What the saved box holds on the back of a print. */
const savedBack = (page: Page, id: string) =>
  whenSaved(page, () =>
    page.evaluate(async (id) => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        const { nodes } = JSON.parse(await (await file.getFile()).text()) as {
          nodes: { id: string; back?: { note?: string; author?: string } }[];
        };
        return nodes.find((n) => n.id === id)?.back ?? null;
      }
      return null;
    }, id),
  );

/** Picks up a photo nobody has written on yet, and gives its id. */
async function take(page: Page, nth: number): Promise<string> {
  const plain = page.locator('.print--photo:not(:has(.back-note))').nth(nth);
  const id = (await plain.getAttribute('data-node-id')) as string;
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(x, y);
  await expect(page.locator('.back-input')).toBeVisible();
  return page
    .locator('.back-input')
    .evaluate((e) => e.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId ?? '');
}

async function putDown(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('.back-input')).toHaveCount(0);
  await settle(page);
}

const letters = (page: Page, id: string) =>
  page
    .locator(`[data-node-id="${id}"] .back-note`)
    .last()
    .evaluate((e) => getComputedStyle(e).fontFamily.split(',')[0]);

test('each person who writes has a hand of their own, here and while watching', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const signer = page.getByLabel('Who wrote this?');

  // Nobody is asked anything until there are words.
  const first = await take(page, 3);
  await expect(signer).toHaveCount(0);
  await page.locator('.back-input').fill('You held the towel like a cape.');
  await signer.fill('Grandma');
  await putDown(page);

  // The next one is already signed by whoever wrote last, and can be somebody else's.
  const second = await take(page, 5);
  await page.locator('.back-input').fill('And you never took it off.');
  await expect(signer).toHaveValue('Grandma');
  await signer.fill('Dad');
  await putDown(page);

  // Or nobody's.
  const third = await take(page, 7);
  await page.locator('.back-input').fill('The first day of summer.');
  await expect(signer).toHaveValue('Dad');
  await signer.fill('');
  await putDown(page);

  const back = (id: string) => savedBack(page, id);
  await expect.poll(async () => (await back(first))?.author).toBe('Grandma');
  await expect.poll(async () => (await back(second))?.author).toBe('Dad');
  await expect.poll(async () => (await back(third))?.note).toBe('The first day of summer.');
  expect((await back(third))?.author).toBeUndefined();

  const here = [
    await letters(page, first),
    await letters(page, second),
    await letters(page, third),
  ];
  expect(new Set(here).size).toBe(3);

  // The letters are really there, and not another one's in their place.
  for (const family of here)
    expect(
      await page.evaluate((f) => document.fonts.check(`20px ${f}`, 'You held'), family as string),
    ).toBe(true);

  await gear(page).click();
  await page.getByRole('menuitemradio', { name: 'Remembrance' }).click();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const holds = await page.evaluate(() => window.__recherishWatch?.holds ?? []);
  for (const [i, id] of [first, second, third].entries()) {
    await seek(page, holds.find((h) => h.nodeId === id)?.t ?? 0);
    const note = page.locator(`.watch [data-node-id="${id}"] .back-note`);
    await expect(note).toBeVisible();
    expect(await note.evaluate((e) => getComputedStyle(e).fontFamily.split(',')[0])).toBe(here[i]);
  }
});

test('a back that is wiped clean is nobody’s any more', async ({ page }) => {
  await openStandInBox(page, 24);
  const id = await take(page, 3);
  await page.locator('.back-input').fill('Wrong photo.');
  await page.getByLabel('Who wrote this?').fill('Mom');
  await page.locator('.back-input').fill('');
  await putDown(page);
  await expect.poll(async () => (await savedBack(page, id))?.author).toBeUndefined();
});
