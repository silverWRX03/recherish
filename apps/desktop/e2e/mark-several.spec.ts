/**
 * Leaving out many at once: "Mark several" on the photo in the hand, a press on each of the others, and all of them go
 * to "Left out" in one move. One Undo brings them all back.
 */
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { BANNED, openStandInBox, settle, surfaceText, visiblePoint, whenSaved } from './helpers.ts';

const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        return JSON.parse(await (await file.getFile()).text()) as Project;
      }
      throw new Error('no box');
    }),
  );
const leftOut = async (page: Page) =>
  (await saved(page)).nodes
    .filter((n) => n.kind !== 'note' && n.groupId === 'g-out')
    .map((n) => n.id)
    .sort();
const tool = (page: Page, name: string | RegExp) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const marked = (page: Page) => page.locator('.print--marked');

/** Photos that lie on top, with nothing written on them, from all over the table. */
async function onTop(page: Page, count: number) {
  const plain = page.locator('.print--photo:not(:has(.back-note)):not(.print--marked)');
  const found: { id: string; x: number; y: number }[] = [];
  const all = await plain.count();
  for (let k = 3; k < all && found.length < count; k += 4) {
    const at = await visiblePoint(page, plain.nth(k)).catch(() => null);
    if (at) found.push(at);
  }
  expect(found).toHaveLength(count);
  return found;
}

test('several are marked and left out in one move, and one Undo brings them back', async ({
  page,
}, info) => {
  await openStandInBox(page, 60);
  const before = await saved(page);
  const [first, ...others] = await onTop(page, 5);
  if (!first) throw new Error('no photo');
  await page.mouse.click(first.x, first.y);
  await expect(tool(page, 'Mark several')).toBeVisible();
  await settle(page);
  await page.screenshot({ path: info.outputPath('1-in-the-hand.png') });
  await tool(page, 'Mark several').click();

  // It is put down, marked, and the table is as it was: the names below are places to go to.
  await expect(marked(page)).toHaveCount(1);
  await expect(tool(page, 'Leave out 1')).toBeVisible();
  await expect(page.locator('.pills')).not.toHaveClass(/pills--away|pills--sorting/);
  await settle(page);
  for (const { id } of others) {
    const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
    await page.mouse.click(x, y);
  }
  await expect(tool(page, 'Leave out 5')).toBeVisible();
  await expect(marked(page)).toHaveCount(5);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.screenshot({ path: info.outputPath('2-five-marked.png') });

  // Pressed again, one is no longer marked. Twice in a moment is a double-click, and that is one press.
  await page.waitForTimeout(600);
  const last = others.pop() as (typeof others)[number];
  const again = await visiblePoint(page, page.locator(`[data-node-id="${last.id}"]`));
  await page.mouse.click(again.x, again.y);
  await expect(tool(page, 'Leave out 4')).toBeVisible();
  // A part's card is no photo.
  const card = await visiblePoint(page, page.locator('.print--chapter_card').first());
  await page.mouse.click(card.x, card.y);
  await expect(marked(page)).toHaveCount(4);
  await expect(page.locator('.print--turned')).toHaveCount(0);

  await tool(page, 'Leave out 4').click();
  await expect(marked(page)).toHaveCount(0);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  const gone = [first.id, ...others.map((o) => o.id)].sort();
  await expect.poll(() => leftOut(page)).toEqual(gone);
  await settle(page);
  await page.screenshot({ path: info.outputPath('3-left-out.png') });
  const after = await saved(page);
  expect(after.assets).toEqual(before.assets);
  for (const s of after.camera.stops) {
    if (s.target.kind === 'node') expect(gone).not.toContain(s.target.nodeId);
  }

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => leftOut(page)).toEqual([]);
  expect((await saved(page)).nodes).toEqual(before.nodes);
});

test('nothing is left out when they think better of it', async ({ page }) => {
  await openStandInBox(page, 40);
  const [one, two] = await onTop(page, 2);
  if (!one || !two) throw new Error('no photo');
  for (const how of ['Not now', 'Escape'] as const) {
    await page.mouse.click(one.x, one.y);
    await tool(page, 'Mark several').click();
    await settle(page);
    const at = await visiblePoint(page, page.locator(`[data-node-id="${two.id}"]`));
    await page.mouse.click(at.x, at.y);
    await expect(tool(page, 'Leave out 2')).toBeVisible();
    if (how === 'Escape') await page.keyboard.press('Escape');
    else await tool(page, 'Not now').click();
    await expect(marked(page)).toHaveCount(0);
    await expect(page.locator('.print-tools')).toHaveCount(0);
    expect(await leftOut(page)).toEqual([]);
  }
});
