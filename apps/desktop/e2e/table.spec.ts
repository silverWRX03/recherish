/**
 * The table itself: photos tipped out into chapter piles, turned over, written on, and kept.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox } from './helpers.ts';

/** The saved box, read straight from the browser's private storage. */
async function savedBox(page: Page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const boxes = await root.getDirectoryHandle('boxes');
    for await (const [, handle] of boxes.entries()) {
      if (handle.kind !== 'directory') continue;
      const file = await (
        await (handle as FileSystemDirectoryHandle).getFileHandle('project.json')
      ).getFile();
      return JSON.parse(await file.text()) as {
        chapters: { title: string }[];
        camera: { stops: { target: { kind: string; nodeId?: string } }[] };
        reveal?: { kind: string };
        nodes: {
          id: string;
          back?: { note?: string };
          pinned?: boolean;
          transform: { x: number };
        }[];
        assets: unknown[];
      };
    }
    return null;
  });
}

test('photos tip out into chapters, in order of age', async ({ page }) => {
  await openStandInBox(page, 120);
  const pills = page.locator('.pills button');
  await expect(pills.first()).toHaveText('Whole table');
  await expect(pills.nth(1)).toHaveText('Before Emma');
  await expect(pills.nth(2)).toHaveText('The early years');

  const box = await savedBox(page);
  expect(box?.assets).toHaveLength(120);
  expect(box?.chapters.map((c) => c.title)).toEqual([
    'Before Emma',
    'The early years',
    'School days',
    'Growing up',
    'These last years',
  ]);
});

test('turning a photo over, writing on its back, and finding it there again', async ({ page }) => {
  await openStandInBox(page, 40);
  const note = 'The day the kite finally flew.';

  // Pick up a photo near the middle of the table (prints overlap, so see which one came up).
  await page.locator('.print--photo:not(:has(.back-note))').nth(12).click();
  const writing = page.locator('.print textarea');
  await expect(writing).toBeFocused();
  await expect(writing).toHaveAttribute('placeholder', 'What do you remember?');
  const id = await writing.evaluate(
    (el) => el.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId ?? '',
  );
  await writing.fill('');
  await writing.pressSequentially(note, { delay: 15 });

  // Saved while typing, without putting it down.
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === id)?.back?.note)
    .toBe(note);
  // And Watch now stops at this photo to turn it over.
  const stops = (await savedBox(page))?.camera.stops ?? [];
  expect(stops.some((s) => s.target.kind === 'node' && s.target.nodeId === id)).toBe(true);

  // Put it down, come back later: the note is still on the back.
  await page.keyboard.press('Escape');
  await expect(writing).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: /For Emma/ }).click();
  await expect(page.locator(`[data-node-id="${id}"] .back-note`)).toHaveText(note);

  // Undo is a single step for the whole note.
  await page.locator(`[data-node-id="${id}"]`).click();
  await page.locator(`[data-node-id="${id}"] textarea`).press('End');
  await page.locator(`[data-node-id="${id}"] textarea`).pressSequentially(' Twice.', { delay: 15 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator(`[data-node-id="${id}"] .back-note`)).toHaveText(note);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('moving a photo by hand keeps it where it was put', async ({ page }) => {
  await openStandInBox(page, 40);
  const at = await page.locator('.print--photo').nth(5).boundingBox();
  if (!at) throw new Error('print not on screen');
  const x = at.x + at.width / 2;
  const y = at.y + at.height / 2;
  // Prints overlap: take whichever one is on top at that spot.
  const id = await page.evaluate(
    ([px, py]) =>
      document.elementFromPoint(px as number, py as number)?.closest<HTMLElement>('[data-node-id]')
        ?.dataset.nodeId ?? '',
    [x, y],
  );
  expect(id).toMatch(/^n-/);
  const before = (await savedBox(page))?.nodes.find((n) => n.id === id)?.transform.x ?? 0;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 10, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === id)?.pinned)
    .toBe(true);
  const after = (await savedBox(page))?.nodes.find((n) => n.id === id)?.transform.x ?? 0;
  expect(after).toBeGreaterThan(before);
  // A drag is not a click: the photo stays face up.
  await expect(page.locator(`[data-node-id="${id}"] textarea`)).toHaveCount(0);
});

test('the photos can spell the name, and Watch opens on it', async ({ page }) => {
  await openStandInBox(page, 120);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Spell Emma' }).click();
  await expect.poll(async () => (await savedBox(page))?.reveal?.kind).toBe('name');

  // Every photo is still there, and the word is much wider than it is tall.
  const box = await savedBox(page);
  expect(box?.assets).toHaveLength(120);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.evaluate(() => window.__recherishWatch?.seek(1));
  const shape = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.watch .print')].map((el) =>
      el.getBoundingClientRect(),
    );
    const w = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left));
    const h = Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top));
    return { count: rects.length, aspect: w / h };
  });
  // 114 dated photos and 5 chapter cards; the 6 undated photos wait outside the story.
  expect(shape.count).toBe(119);
  expect(shape.aspect).toBeGreaterThan(2.2);

  // Undo puts the piles back.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await savedBox(page))?.reveal?.kind).toBe('none');
});
