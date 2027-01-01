/**
 * "Move", under a photo in the hand: the names of the parts are there to press, and it goes to the one that is
 * pressed. It does what dragging the photo there does, for whoever has never dragged one.
 */
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import {
  BANNED,
  openStandInBox,
  SAYS,
  settle,
  surfaceText,
  visiblePoint,
  whenSaved,
} from './helpers.ts';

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

const print = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`);
const pills = (page: Page) => page.locator('.pills');
const pill = (page: Page, name: string) => pills(page).getByRole('button', { name, exact: true });
const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });

async function pickUp(page: Page, id: string): Promise<void> {
  const { x, y } = await visiblePoint(page, print(page, id));
  await page.mouse.click(x, y);
  await expect(tool(page, 'Turn over')).toBeVisible();
  await settle(page);
}

/** The parts, the photos in each, and all that is told of them: when they were taken, and in what order they come. */
async function told(page: Page) {
  const { nodes, assets, chapters, camera } = await saved(page);
  return { nodes, assets, chapters, camera };
}
const pileOf = async (page: Page, id: string) =>
  (await saved(page)).nodes.find((n) => n.id === id)?.groupId;

/** A photo of the part "School days", and the group of the part "Growing up". */
async function school(page: Page) {
  const p = await saved(page);
  const part = (title: string) => p.chapters.find((c) => c.title === title)?.groupId as string;
  const photos = p.nodes.filter((n) => n.kind === 'photo' && n.groupId === part('School days'));
  return { id: photos[1]?.id as string, from: part('School days'), to: part('Growing up') };
}

test('a photo goes to the part that is pressed, just as if it was dragged there', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const { id, from, to } = await school(page);
  const before = await told(page);
  await pickUp(page, id);
  await expect(pills(page)).toHaveClass(/pills--away/);

  await tool(page, 'Move').click();
  await expect(pills(page).getByText('Move it to')).toBeVisible();
  // Only the parts are left to press, and the one it is in is marked.
  await expect(pill(page, 'Whole table')).toBeHidden();
  await expect(pills(page).locator('[aria-current]')).toHaveText('School days');
  await expect(page.locator('.print-tools button')).toHaveText(['Not now']);
  await settle(page);
  // The photo is still seen, over the names and off them.
  const [photo, names] = [await print(page, id).boundingBox(), await pills(page).boundingBox()];
  expect((photo?.y ?? 0) + (photo?.height ?? 0)).toBeLessThan(names?.y ?? 0);
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // A double-click is one press.
  await pill(page, 'Growing up').dblclick();
  await expect.poll(() => pileOf(page, id)).toBe(to);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await expect(undo(page)).toHaveAttribute('title', 'Move to another pile');
  await settle(page);
  // The whole table is seen again, as before.
  await expect(pills(page).locator('[aria-current]')).toHaveText('Whole table');
  const pressed = await told(page);

  // One step back, and nothing is left of it.
  await undo(page).click();
  await expect.poll(() => pileOf(page, id)).toBe(from);
  await expect.poll(() => told(page)).toEqual(before);
  await settle(page);

  // Dragged onto the same name, it is the same box to the letter.
  const at = await visiblePoint(page, print(page, id));
  const onto = await pill(page, 'Growing up').boundingBox();
  if (!onto) throw new Error('no such part');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 30, at.y + 30, { steps: 4 });
  await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => pileOf(page, id)).toBe(to);
  expect(await told(page)).toEqual(pressed);
});

test('not now, Esc, or the part it is in already: nothing has changed', async ({ page }) => {
  await openStandInBox(page, 40);
  const { id } = await school(page);
  const before = await told(page);
  const step = (await undo(page).getAttribute('title')) ?? '';
  await pickUp(page, id);
  for (const back of [() => tool(page, 'Not now').click(), () => page.keyboard.press('Escape')]) {
    await tool(page, 'Move').click();
    await expect(pills(page)).toHaveClass(/pills--sorting/);
    await settle(page);
    await back();
    // One step back: it is in the hand as before, with all there is to press.
    await expect(tool(page, 'Move')).toBeVisible();
    await expect(pills(page)).toHaveClass(/pills--away/);
    await settle(page);
  }
  await tool(page, 'Move').click();
  await pill(page, 'School days').click();
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await settle(page);
  await expect(undo(page)).toHaveAttribute('title', step);
  expect(await told(page)).toEqual(before);
});

test('it is dragged from the hand onto a name too, and a part without photos keeps its name', async ({
  page,
}) => {
  test.slow();
  await openStandInBox(page, 24);
  const p = await saved(page);
  const photosOf = (groupId: string) =>
    p.nodes.filter((n) => n.groupId === groupId && n.kind === 'photo').map((n) => n.id);
  const [alone, other] = [...p.chapters].sort(
    (a, b) => photosOf(a.groupId).length - photosOf(b.groupId).length,
  );
  if (!alone || !other) throw new Error('two parts are wanted');
  const [id, ...rest] = photosOf(alone.groupId);
  if (!id) throw new Error('a part with a photo is wanted');
  // All but one go to another part first.
  for (const one of rest) {
    await pickUp(page, one);
    await tool(page, 'Move').click();
    await settle(page);
    await pill(page, other.title).click();
    await expect.poll(() => pileOf(page, one)).toBe(other.groupId);
    await settle(page);
  }
  // From close by.
  await pill(page, alone.title).click();
  await settle(page);
  await pickUp(page, id);
  await tool(page, 'Move').click();
  await settle(page);
  const at = await visiblePoint(page, print(page, id));
  const onto = await pill(page, other.title).boundingBox();
  if (!onto) throw new Error('no such part');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => pileOf(page, id)).toBe(other.groupId);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await settle(page);
  // Its card still lies there, to take photos again.
  await expect(pill(page, alone.title)).toBeVisible();
  await expect(page.locator('.print--chapter_card', { hasText: alone.title })).toHaveCount(1);
  await expect(undo(page)).toHaveAttribute('title', 'Move to another pile');
});

test('there is no Move for a photo that is left out, nor where there is only one part', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const { id } = await school(page);
  await pickUp(page, id);
  await tool(page, SAYS.leaveOut).click();
  await expect.poll(() => pileOf(page, id)).toBe('g-out');
  await settle(page);
  await pickUp(page, id);
  await expect(tool(page, 'Put back')).toBeVisible();
  await expect(tool(page, 'Move')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await settle(page);

  // One pile after another goes into the first, until there is only that one.
  const titles = (await saved(page)).chapters.map((c) => c.title);
  const card = (title: string) => page.locator('.print--chapter_card').filter({ hasText: title });
  for (const title of titles.slice(1)) {
    const from = await visiblePoint(page, card(title));
    const onto = await pill(page, titles[0] as string).boundingBox();
    if (!onto) throw new Error('no such part');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y + 20, { steps: 4 });
    await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(pill(page, title)).toHaveCount(0);
    await settle(page);
  }
  const left = (await saved(page)).nodes.find(
    (n) => n.kind === 'photo' && n.groupId !== 'g-out' && n.groupId !== 'g-unsure',
  );
  await pickUp(page, left?.id as string);
  await expect(tool(page, SAYS.leaveOut)).toBeVisible();
  await expect(tool(page, 'Move')).toHaveCount(0);
});
