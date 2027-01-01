/**
 * A quick look through the photos with a moment of their own: one after another, large, with "Keep" and "Another". It
 * can be stopped at any time, and goes on with the others the next time.
 */
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { toLookThrough } from '@recherish/themes';
import { BANNED, gear, openStandInBox, SAYS, settle, surfaceText, whenSaved } from './helpers.ts';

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
const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
/** What lies in the middle of the window, large. */
const inHand = (page: Page) =>
  page.evaluate(() => {
    const at = document.elementFromPoint(innerWidth / 2, innerHeight * 0.45);
    const print = at?.closest<HTMLElement>('[data-node-id]');
    const high = print?.getBoundingClientRect().height ?? 0;
    return high > innerHeight * 0.45 ? print?.dataset.nodeId : undefined;
  });
const seen = async (page: Page) =>
  Object.fromEntries(
    (await saved(page)).nodes.flatMap((n) => (n.kind !== 'note' && n.seen ? [[n.id, n.seen]] : [])),
  );
const stops = async (page: Page) =>
  (await saved(page)).camera.stops.flatMap((s) =>
    s.target.kind === 'node' ? [s.target.nodeId] : [],
  );
/** A second press within half a second would be a double-click, and that counts as one. */
const press = async (page: Page, name: string) => {
  await page.waitForTimeout(600);
  await tool(page, name).click();
  await settle(page);
};
const lookThrough = async (page: Page) => {
  await gear(page).click();
  await page.getByRole('button', { name: 'Look through' }).click();
  await settle(page);
};

test('one after another is kept, or gives way to another one of its time', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const picture = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  await openStandInBox(page, 200);
  const row = toLookThrough(await saved(page));
  const before = await stops(page);
  await gear(page).click();
  await page.getByRole('button', { name: 'Look through' }).scrollIntoViewIfNeeded();
  await picture('1-the-way-in');
  await page.keyboard.press('Escape');
  await lookThrough(page);
  await picture('2-the-first');
  expect(await inHand(page)).toBe(row[0]);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  const place = await tool(page, 'Keep').boundingBox();
  await picture('2-the-first');

  // Kept, and the next one is there. The button is where it was.
  await press(page, 'Keep');
  expect(await inHand(page)).toBe(row[1]);
  expect(await tool(page, 'Keep').boundingBox()).toEqual(place);
  expect(await seen(page)).toEqual({ [row[0] as string]: 'kept' });
  await picture('3-the-next');

  // Another one of that time takes its place in the story.
  await press(page, SAYS.another);
  const other = (await inHand(page)) as string;
  expect(before).not.toContain(other);
  expect(await stops(page)).toEqual(before.map((id) => (id === row[1] ? other : id)));
  await picture('4-another');

  // Undo brings the first one back, before them; and once more, the one that was kept.
  await page.getByRole('button', { name: 'Undo' }).click();
  await settle(page);
  expect(await inHand(page)).toBe(row[1]);
  expect(await stops(page)).toEqual(before);
  await page.getByRole('button', { name: 'Undo' }).click();
  await settle(page);
  expect(await inHand(page)).toBe(row[0]);
  expect(await seen(page)).toEqual({});

  // Done whenever they like. The next time it goes on with the others.
  await press(page, 'Keep');
  await press(page, 'Keep');
  await press(page, 'Done');
  await expect(tool(page, 'Keep')).toHaveCount(0);
  await expect(page.locator('.pills')).not.toHaveClass(/pills--away/);
  await lookThrough(page);
  expect(await inHand(page)).toBe(row[2]);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(tool(page, 'Keep')).toHaveCount(0);
});

test('where there is no other one, it says so, and after the last one the table is there again', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openStandInBox(page, 30);
  const row = toLookThrough(await saved(page));
  expect(row.length).toBeGreaterThan(1);
  await lookThrough(page);
  // One after the other is passed over, until there are no more of that time. The last one stays.
  const none = page.getByText('There is no other one from then.');
  for (let i = 0; i < 12 && !(await none.isVisible()); i++) await press(page, SAYS.another);
  await expect(none).toBeVisible();
  row[0] = (await inHand(page)) as string;
  for (let i = 0; i < row.length; i++) await press(page, 'Keep');
  await expect(tool(page, 'Keep')).toHaveCount(0);
  const said = await seen(page);
  expect(row.map((id) => said[id])).toEqual(row.map(() => 'kept'));
  // Whoever wants to look once more can: at one there was room for since, or at all of them again.
  const [again] = toLookThrough(await saved(page));
  await lookThrough(page);
  expect(await inHand(page)).toBe(again);
});
