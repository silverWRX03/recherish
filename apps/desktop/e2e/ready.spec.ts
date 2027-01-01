/**
 * Ready for real photos (Phase 1.9): what a real folder needs that a tidy one doesn't. A photo left
 * out, a sideways one turned, a lid written again, a box thrown away, and Watch on the whole screen.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { grayPhoto, type MadeUpFile } from '../e2e-app/photos.ts';
import { draw, type Recipe } from '../src/dev/madeUp.ts';
import {
  BANNED,
  openStandInBox,
  SAYS,
  seek,
  settle,
  surfaceText,
  visiblePoint,
  whenSaved,
} from './helpers.ts';

/** Every box saved in the browser's private storage, and the folders of small copies beside them. */
const shelf = (page: Page) => whenSaved(page, () => readShelf(page));

async function readShelf(page: Page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const boxes: { [id: string]: unknown } = {};
    for await (const [id, handle] of (
      await root.getDirectoryHandle('boxes', { create: true })
    ).entries()) {
      const file = await (handle as FileSystemDirectoryHandle).getFileHandle('project.json');
      boxes[id] = JSON.parse(await (await file.getFile()).text());
    }
    const copies: string[] = [];
    for await (const [id] of (await root.getDirectoryHandle('cache', { create: true })).entries())
      copies.push(id);
    return { boxes: boxes as Record<string, never>, copies };
  });
}

async function saved(page: Page): Promise<Project> {
  return Object.values((await shelf(page)).boxes)[0] as unknown as Project;
}

const nodeOf = async (page: Page, id: string) =>
  (await saved(page)).nodes.find((n) => n.id === id) as Project['nodes'][number];

/** The nth photo, or the next one after it, that has nothing on its back and nothing lying on it. */
async function photoOnTop(page: Page, nth: number) {
  const plain = page.locator('.print--photo:not(:has(.back-note))');
  for (let k = nth; k < (await plain.count()); k++) {
    const found = await visiblePoint(page, plain.nth(k)).catch(() => null);
    if (found) return found;
  }
  throw new Error('no photo on top');
}

async function pickUp(page: Page, nth: number): Promise<string> {
  const { id, x, y } = await photoOnTop(page, nth);
  await page.mouse.click(x, y);
  await expect(page.locator('.print-tools')).toBeVisible();
  return id;
}

/** What is said under a print goes along with it until the view is still. Pressed only then. */
async function press(page: Page, name: string) {
  const where = async () => JSON.stringify(await tool(page, name).boundingBox());
  await expect
    .poll(async () => {
      const was = await where();
      await page.waitForTimeout(150);
      return was === (await where());
    })
    .toBe(true);
  await tool(page, name).click();
}

const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });

/** The names of the prints Watch has anywhere in its story. */
async function watched(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window.__recherishWatch?.holds ?? []).flatMap((h) => (h.nodeId ? [h.nodeId] : [])),
  );
}

test('a photo left out is in no part of Watch, stays out when more are added, and comes back', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const before = await saved(page);
  const id = await pickUp(page, 9);
  const home = before.nodes.find((n) => n.id === id)?.chapterId;
  expect(home).toBeTruthy();

  await press(page, SAYS.leaveOut);
  await expect(page.locator('.print-tools')).toBeHidden();
  await expect(page.getByText('Left out', { exact: true })).toBeVisible();
  await expect.poll(async () => (await nodeOf(page, id)).groupId).toBe('g-out');
  // Nothing else on the table moved, and nothing is gone from the box.
  const after = await saved(page);
  const places = (p: Project) =>
    p.nodes.filter((n) => n.id !== id && n.kind !== 'note').map((n) => [n.id, n.transform]);
  expect(places(after)).toEqual(places(before));
  expect(after.assets).toEqual(before.assets);

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  expect(await watched(page)).not.toContain(id);
  await page.mouse.move(400, 300);
  await page.getByRole('button', { name: 'Back to the table' }).click();
  await expect(page.locator('.watch')).toBeHidden();

  // More photos tip out; it stays where it was put.
  const png = await page.evaluate(async () => {
    const c = new OffscreenCanvas(64, 48);
    const g = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
    g.fillStyle = '#b85d3b';
    g.fillRect(0, 0, 64, 48);
    const blob = await c.convertToBlob({ type: 'image/png' });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles([
      { name: 'IMG_20150704_120000.png', mimeType: 'image/png', buffer: Buffer.from(png) },
    ]);
  await expect.poll(async () => (await saved(page)).assets.length).toBe(41);
  expect((await nodeOf(page, id)).groupId).toBe('g-out');
  await settle(page);

  const again = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(again.x, again.y);
  await press(page, 'Put back');
  await expect.poll(async () => (await nodeOf(page, id)).chapterId).toBe(home);
  await expect(page.getByText('Left out', { exact: true })).toHaveCount(0);

  // One step each: Undo leaves it out again.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await nodeOf(page, id)).groupId).toBe('g-out');
});

test('each photo is looked at, and a picture of a screen starts in "Left out"', async ({
  page,
}, info) => {
  await openStandInBox(page, 40);
  // The same pictures the app is tried with: what is seen in them has to be the same.
  const file = new URL('../../../fixtures/shared/seeing.json', import.meta.url);
  const { pictures } = JSON.parse(readFileSync(file, 'utf8'));
  const known = pictures.slice(0, 3);
  const folder = info.outputPath('Aunt June');
  mkdirSync(folder, { recursive: true });
  const put = ({ name, buffer }: MadeUpFile) => writeFileSync(join(folder, name), buffer);
  known.forEach((p: Recipe, i: number) => {
    put(grayPhoto(`drawing ${i}.png`, draw(p)));
  });
  const screen = { boxes: 60, seed: 5, from: 20, to: 240 };
  const phone = draw({ width: 1170, height: 2532, steps: [screen] });
  put(grayPhoto('IMG_0412.PNG', phone));

  await page.locator('input[webkitdirectory]').setInputFiles(folder);
  await expect(page.locator('.gentle')).toHaveText('Screenshots are in Left out.');
  await expect(page.getByText('Left out', { exact: true })).toBeVisible();
  await expect.poll(async () => (await saved(page)).assets.length).toBe(44);
  const box = await saved(page);
  const of = (name: string) => box.assets.find((a) => a.originalName === name);
  known.forEach(({ sharp, mark }: { sharp: number; mark: string }, i: number) => {
    expect(of(`drawing ${i}.png`)).toMatchObject({ look: { sharp, mark }, bundle: 1 });
  });
  const shot = of('IMG_0412.PNG');
  expect(shot?.look?.screenshot).toBe(true);
  expect(shot?.bundle).toBeUndefined();
  expect((await nodeOf(page, `n-${shot?.id}`)).groupId).toBe('g-out');
  // What the folder is called is nowhere in the box.
  expect(JSON.stringify(box)).not.toMatch(/June/);
  await settle(page);

  // Put back, it is a photo like any other, and is said nothing about when more are added.
  const lying = await visiblePoint(page, page.locator(`[data-node-id="n-${shot?.id}"]`));
  await page.mouse.click(lying.x, lying.y);
  await press(page, 'Put back');
  await expect.poll(async () => (await nodeOf(page, lying.id)).groupId).not.toBe('g-out');
  await expect(page.locator('.gentle')).toBeHidden();
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles([grayPhoto('IMG_20150704_120000.png', draw({ ...known[0], width: 320 }))]);
  await expect.poll(async () => (await saved(page)).assets.length).toBe(45);
  expect((await nodeOf(page, lying.id)).groupId).not.toBe('g-out');
  await expect(page.locator('.gentle')).toBeHidden();
});

test('photos with no date go by the year on their folder', async ({ page }, info) => {
  await openStandInBox(page, 40);
  const folder = info.outputPath('Summer 2015, at the lake');
  mkdirSync(folder, { recursive: true });
  for (const seed of [1, 2]) {
    const steps = [{ boxes: 40, seed, from: 20, to: 240 }];
    const { name, buffer } = grayPhoto(
      `lake ${seed}.png`,
      draw({ width: 640, height: 480, steps }),
    );
    writeFileSync(join(folder, name), buffer);
  }
  await page.locator('input[webkitdirectory]').setInputFiles(folder);
  await expect.poll(async () => (await saved(page)).assets.length).toBe(42);
  const box = await saved(page);
  const lake = box.assets.filter((a) => a.originalName?.startsWith('lake'));
  expect(lake.map((a) => a.when)).toEqual(
    Array(2).fill({ days: { from: '2015-06-01', to: '2015-08-31' } }),
  );
  const parts = new Map(box.chapters.map((c) => [c.groupId, c.title]));
  for (const { id } of lake) {
    expect(parts.get((await nodeOf(page, `n-${id}`)).groupId)).toBe('School days');
  }
  // What else the folder is called is nowhere in the box.
  expect(JSON.stringify(box)).not.toMatch(/lake house|at the lake/);
});

test('a photo is dragged onto the pile of photos left out, and back by its card', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  await pickUp(page, 4);
  await press(page, SAYS.leaveOut);
  await expect(page.getByText('Left out', { exact: true })).toBeVisible();
  await settle(page);

  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
  };
  const print = await photoOnTop(page, 12);
  const home = (await nodeOf(page, print.id)).chapterId as string;
  await drag(print, await visiblePoint(page, page.locator('[data-node-id="card-out"]')));
  await expect.poll(async () => (await nodeOf(page, print.id)).groupId).toBe('g-out');
  await settle(page);

  const lying = await visiblePoint(page, page.locator(`[data-node-id="${print.id}"]`));
  const card = page.locator(`[data-node-id="card-${home.slice(2)}"]`);
  await drag(lying, await visiblePoint(page, card));
  await expect.poll(async () => (await nodeOf(page, print.id)).chapterId).toBe(home);
});

test('a photo picked up while the view is still moving stays under the hand', async ({ page }) => {
  await openStandInBox(page, 40);
  await pickUp(page, 4);
  await settle(page);
  // Put down again, the view goes back to the whole table for a second or so.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const print = await photoOnTop(page, 0);
  const off = async (x: number, y: number) => {
    const b = await page.locator(`[data-node-id="${print.id}"]`).boundingBox();
    if (!b) throw new Error('the photo is gone');
    return { x: b.x + b.width / 2 - x, y: b.y + b.height / 2 - y };
  };
  await page.mouse.move(print.x, print.y);
  await page.mouse.down();
  await page.mouse.move(print.x + 12, print.y + 8, { steps: 3 });
  const held = await off(print.x + 12, print.y + 8);
  await page.waitForTimeout(1500);
  const still = await off(print.x + 12, print.y + 8);
  await page.mouse.up();
  expect(Math.hypot(still.x - held.x, still.y - held.y)).toBeLessThan(12);
});

test('the table never slips under the hand when something out of sight is reached for', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  await settle(page);
  // Close to the first photos, the last ones lie far below the window.
  const near = await photoOnTop(page, 0);
  await page.mouse.move(near.x, near.y);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
  await settle(page);
  // As the browser does by itself for a button that is clicked or tabbed to.
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('.print, .print-tools button'))
      e.scrollIntoView({ block: 'center', inline: 'center' });
  });
  const print = await photoOnTop(page, 0);
  await page.mouse.move(print.x, print.y);
  await page.mouse.down();
  await page.mouse.move(print.x + 160, print.y + 90, { steps: 8 });
  const b = await page.locator(`[data-node-id="${print.id}"]`).boundingBox();
  await page.mouse.up();
  if (!b) throw new Error('the photo is gone');
  const held = { x: print.x + 160 - b.x, y: print.y + 90 - b.y };
  expect(held.x / b.width).toBeGreaterThan(0);
  expect(held.x / b.width).toBeLessThan(1);
  expect(held.y / b.height).toBeGreaterThan(0);
  expect(held.y / b.height).toBeLessThan(1);
  const slipped = await page.evaluate(() =>
    [...document.querySelectorAll('html, body, #root, .table, .table *')]
      .filter((e) => e.scrollTop || e.scrollLeft)
      .map((e) => `${e.className} ${e.scrollLeft},${e.scrollTop}`),
  );
  expect(slipped).toEqual([]);
});

test('a sideways photo is turned, and is turned the same way in Watch', async ({ page }) => {
  await openStandInBox(page, 40);
  // One that Watch stops at.
  const p = await saved(page);
  const stops = new Set(
    p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
  );
  const id = p.nodes.find((n) => n.kind === 'photo' && stops.has(n.id) && !n.back)?.id as string;
  const at = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(at.x, at.y);
  await expect(page.locator(`[data-node-id="${id}"] textarea`)).toBeFocused();
  const shape = async (root: string) => {
    const el = page.locator(`${root} [data-node-id="${id}"]`);
    return el.evaluate((n: HTMLElement) => n.offsetWidth / n.offsetHeight);
  };
  const lay = await shape('.table--edit');

  await press(page, 'Rotate');
  // It shows its face, so the turn can be seen, and lies the other way round.
  await expect(page.locator(`[data-node-id="${id}"] textarea`)).toHaveCount(0);
  await expect.poll(async () => (await nodeOf(page, id)).quarterTurns).toBe(1);
  expect(await shape('.table--edit')).toBeCloseTo(1 / lay, 1);
  // Its back is still there to write on.
  await press(page, 'Turn over');
  await expect(page.locator(`[data-node-id="${id}"] textarea`)).toBeFocused();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const when = await page.evaluate(
    (n) => window.__recherishWatch?.holds.find((h) => h.nodeId === n)?.t ?? -1,
    id,
  );
  expect(when).toBeGreaterThan(0);
  await seek(page, when);
  const turned = await page
    .locator(`.watch [data-node-id="${id}"] .print-front img`)
    .evaluate((el: HTMLElement) => el.style.transform);
  expect(turned).toContain('rotate(90deg)');
});

test('a photo they love is shown longer', async ({ page }) => {
  await openStandInBox(page, 40);
  const id = await pickUp(page, 4);
  const longer = tool(page, 'Show longer');
  await expect(longer).toHaveAttribute('aria-pressed', 'false');
  await longer.click();
  await expect(longer).toHaveAttribute('aria-pressed', 'true');
  const stops = async () =>
    (await saved(page)).camera.stops.filter(
      (s) => s.target.kind === 'node' && s.target.nodeId === id,
    );
  await expect.poll(async () => (await stops())[0]?.holdSec).toBeGreaterThan(5);
  // Once more, and it is like the others again. It never leaves the hand.
  await longer.click();
  await expect(longer).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => 'picked' in (await nodeOf(page, id))).toBe(false);
});

test('a movie can be turned and left out too', async ({ page }) => {
  await openStandInBox(page, 20, { movies: 1 });
  const at = await visiblePoint(page, page.locator('.print--video'));
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('.print-tools button')).toHaveText([
    'Turn over',
    'Rotate',
    SAYS.shorten,
    'Show longer',
    'Move',
    SAYS.leaveOut,
    'Mark several',
  ]);
  await press(page, 'Rotate');
  await expect.poll(async () => (await nodeOf(page, at.id)).quarterTurns).toBe(1);
  await press(page, SAYS.leaveOut);
  await expect.poll(async () => (await nodeOf(page, at.id)).groupId).toBe('g-out');
  await expect(page.locator('video')).toHaveCount(0);
});

test('the lid is written again: the name put right, the chapters sorted, every note kept', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const before = await saved(page);
  const notes = (p: Project) =>
    p.nodes.flatMap((n) => (n.back?.note ? [`${n.id}: ${n.back.note}`] : [])).sort();
  expect(notes(before).length).toBeGreaterThan(2);

  await page.locator('.box-name').click();
  await expect(page.getByLabel('Who is it for?')).toHaveValue('Emma');
  await expect(page.getByLabel('Their birthday')).toHaveValue('2008-05-12');
  await expect(page.getByRole('button', { name: 'Graduation' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // Not now: nothing changes.
  await page.getByLabel('Who is it for?').fill('Someone else');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator('.box-name-title')).toHaveText('For Emma');

  await page.locator('.box-name').click();
  await page.getByLabel('Who is it for?').fill('Emmy and Jo');
  await page.getByLabel('Their birthday').fill('2003-05-12');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.box-name-title')).toHaveText('For Emmy and Jo');
  // Nobody was taken before that birthday, so there is no such part any more; and they are 23 by now.
  await expect(page.locator('.pills button')).toHaveText([
    'Whole table',
    'The early years',
    'School days',
    'Growing up',
    'The teenage years',
    'Starting out',
    'Not sure when',
  ]);
  await expect.poll(async () => (await saved(page)).meta.subjects).toEqual(['Emmy', 'Jo']);
  const after = await saved(page);
  expect(after.meta.birthday).toBe('2003-05-12');
  expect(notes(after)).toEqual(notes(before));
  expect(after.assets).toEqual(before.assets);

  // One step back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.box-name-title')).toHaveText('For Emma');
  await expect(page.locator('.pills button').nth(1)).toHaveText('Before Emma');
});

test('other words stand in the middle, and it is still for Emma', async ({ page }) => {
  await openStandInBox(page, 24);
  const before = await saved(page);
  /** How much line there is in the keepsake: longer words take more of it. */
  const written = async () => {
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    const line = page.locator('.watch .show-world path');
    await expect.poll(() => line.count(), { timeout: 30_000 }).toBeGreaterThan(20);
    const long = await line.evaluateAll((all) =>
      all.reduce((sum, e) => sum + (e as SVGPathElement).getTotalLength(), 0),
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('.watch')).toHaveCount(0);
    return long;
  };
  const name = await written();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Words in the middle' }).click();
  const words = page.getByLabel('In the middle');
  await expect(words).toBeFocused();
  // Empty, it is the name, and says so.
  await expect(words).toHaveValue('');
  await expect(words).toHaveAttribute('placeholder', 'Emma');
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // The name once more is no other words.
  await words.fill('Emma');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.lid')).toHaveCount(0);
  expect((await saved(page)).reveal).toEqual(before.reveal);

  await page.locator('.box-name').click();
  await expect(page.getByLabel('Who is it for?')).toBeFocused();
  await words.fill('  Class of  2026 ');
  await words.press('Enter');
  await expect.poll(async () => (await saved(page)).reveal.word).toBe('Class of 2026');
  await expect(page.locator('.box-name-title')).toHaveText('For Emma');
  await expect(page.locator('.pills button').nth(1)).toHaveText('Before Emma');

  expect(await written()).toBeGreaterThan(name * 1.3);

  // One step back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await saved(page)).reveal.word).toBeUndefined();
  await page.locator('.box-name').click();
  await expect(words).toHaveValue('');
});

test('the keepsake opens with the words somebody picked or wrote', async ({ page }) => {
  await page.goto('/?standins=24&loves=golf');
  await expect(page.locator('.back-note').first()).toBeAttached({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Words at the start' }).click();
  const words = page.getByLabel('At the start');
  await expect(words).toBeFocused();
  // Empty, it is what they love that speaks, and says so.
  await expect(words).toHaveValue('');
  await expect(words).toHaveAttribute('placeholder', 'Eighteen years down the middle');
  expect(await surfaceText(page)).not.toMatch(BANNED);

  await page.getByRole('button', { name: 'Eighteen years of holes in one' }).click();
  await expect(words).toHaveValue('Eighteen years of holes in one');
  await page.getByRole('button', { name: 'Done' }).click();
  const opening = async () => (await saved(page)).meta.opening;
  await expect.poll(opening).toBe('{Years} years of holes in one');

  // At a memorial nobody is offered a wink.
  await page.locator('.box-name').click();
  await expect(words).toHaveValue('Eighteen years of holes in one');
  await page.getByRole('button', { name: 'Memorial' }).click();
  await expect(page.getByRole('button', { name: 'of holes in one' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Graduation' }).click();

  await words.fill('  Look at  her go ');
  await words.press('Enter');
  await expect.poll(opening).toBe('Look at her go');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const lines = page.locator('.watch .show-world b');
  await expect(lines.first()).toHaveText('Look at', { timeout: 30_000 });
  await expect(lines.nth(1)).toHaveText('her go');
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);

  await page.locator('.box-name').click();
  await words.fill('');
  await words.press('Enter');
  await expect.poll(opening).toBeUndefined();
});

test('the lid says so when the line cannot write the words', async ({ page }) => {
  await page.goto('/?standins=24&loves=soccer');
  await expect(page.locator('.back-note').first()).toBeAttached({ timeout: 30_000 });
  await page.locator('.box-name').click();
  const words = page.getByLabel('In the middle');
  const says = page.locator('#lid-words-hint');
  await words.fill('Go Tigers!');
  await expect(says).toHaveText('their name, or other words');
  await words.fill('The best is still to come, Emma');
  await expect(says).toHaveText('long, so it goes under the line');
  await words.fill('Emma = 18');
  await expect(says).toHaveText('it goes under the line');
});

test('the lid asks for the day that belongs to the occasion, and never mixes them up', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const lid = page.locator('.lid');
  const dates = lid.locator('input[type="date"]');
  const choose = (occasion: string) =>
    lid.getByRole('button', { name: occasion, exact: true }).click();
  const done = () => page.getByRole('button', { name: 'Done' }).click();
  const meta = async () => (await saved(page)).meta;

  await page.locator('.box-name').click();
  await settle(page);
  const top = (await lid.boundingBox())?.y as number;
  const asks: [string, string[]][] = [
    ['Birthday', ['Their birthday']],
    ['Anniversary', ['Their wedding day']],
    ['Retirement', ['Their first day']],
    ['Memorial', ['Their birthday', 'The day they died']],
    ['Family trip', []],
    ['Something else', ['Their birthday']],
  ];
  for (const [occasion, labels] of asks) {
    await choose(occasion);
    await expect(dates).toHaveCount(labels.length);
    for (const label of labels) await expect(page.getByLabel(label)).toBeVisible();
    // The lid keeps still under the hand.
    expect(Math.abs(((await lid.boundingBox())?.y as number) - top)).toBeLessThan(2);
    expect(await surfaceText(page)).not.toMatch(BANNED);
  }

  // A birthday isn't a wedding day. It stays in the box, and the parts go by the wedding.
  await choose('Anniversary');
  await expect(page.getByLabel('Their wedding day')).toHaveValue('');
  await page.getByLabel('Their wedding day').fill('2012-06-16');
  await done();
  const pills = page.locator('.pills button');
  await expect(pills.nth(1)).toHaveText('Before the wedding');
  await expect.poll(async () => (await meta()).since).toBe('2012-06-16');
  expect((await meta()).birthday).toBe('2008-05-12');

  // Nor is a wedding day a first day at work.
  await page.locator('.box-name').click();
  await expect(page.getByLabel('Their wedding day')).toHaveValue('2012-06-16');
  await choose('Retirement');
  await expect(page.getByLabel('Their first day')).toHaveValue('');

  // A day that can't be right is told gently, kept as it was written, and makes nothing of it.
  await choose('Memorial');
  await expect(page.getByLabel('Their birthday')).toHaveValue('2008-05-12');
  await page.getByLabel('The day they died').fill('2001-03-04');
  await expect(lid.getByText('before their birthday')).toBeVisible();
  await page.getByLabel('The day they died').fill('2026-06-20');
  await expect(lid.getByText('before their birthday')).toHaveCount(0);
  await done();
  await expect(pills).toHaveText([
    'Whole table',
    'Before Emma',
    'The first years',
    'School days',
    'Ten to thirteen',
    'The teenage years',
    'Not sure when',
  ]);
  await expect.poll(async () => (await meta()).until).toBe('2026-06-20');

  // And back to where it began: the birthday was there all along.
  await page.locator('.box-name').click();
  await choose('Graduation');
  await expect(page.getByLabel('Their birthday')).toHaveValue('2008-05-12');
  await done();
  await expect(pills.nth(2)).toHaveText('The early years');
  await expect(pills.nth(5)).toHaveText('These last years');
});

test('another occasion brings its own look, unless one was chosen by hand', async ({ page }) => {
  await openStandInBox(page, 20);
  const lid = async (occasion: string) => {
    await page.locator('.box-name').click();
    await page.getByRole('button', { name: occasion }).click();
    await page.getByRole('button', { name: 'Done' }).click();
  };
  for (const [occasion, look] of [
    ['Birthday', 'party'],
    ['Anniversary', 'golden-hour'],
    ['Family trip', 'postcards'],
    ['Retirement', 'family-table'],
    ['Memorial', 'remembrance'],
  ] as const) {
    await lid(occasion);
    await expect.poll(async () => (await saved(page)).theme.themeId).toBe(look);
  }
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Family Table' }).click();
  await lid('Birthday');
  await expect.poll(async () => (await saved(page)).meta.occasion).toBe('birthday');
  expect((await saved(page)).theme.themeId).toBe('family-table');
});

test('a box is thrown away only after it is asked for twice, and then it is all gone', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  const [id] = Object.keys((await shelf(page)).boxes) as [string];
  expect((await shelf(page)).copies).toContain(id);

  await page.locator('.box-name').click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByText('Throw this box away for good?')).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // The safe answer is the one under the finger.
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Who is it for?')).toHaveValue('Emma');
  await page.getByRole('button', { name: 'Not now' }).click();
  expect(Object.keys((await shelf(page)).boxes)).toEqual([id]);

  // Something still unsaved must not bring it back.
  await pickUp(page, 2);
  await page.keyboard.type('Nearly lost.');
  await page.keyboard.press('Escape');
  await page.locator('.box-name').click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect.poll(async () => Object.keys((await shelf(page)).boxes)).toEqual([]);
  await expect(page.getByRole('button', { name: /For Emma/ })).toHaveCount(0);
  // Longer than any save waits.
  await page.waitForTimeout(1500);
  expect(await shelf(page)).toEqual({ boxes: {}, copies: [] });
});

test('Watch fills the whole screen, and leaving it comes back to the table', async ({ page }) => {
  await openStandInBox(page, 12);
  const whole = () => page.evaluate(() => document.fullscreenElement !== null);
  const watch = page.getByRole('button', { name: 'Watch', exact: true });

  await watch.click();
  await expect.poll(whole).toBe(true);
  // What Esc does on a whole screen: the browser gives the screen back, and Watch closes with it.
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.locator('.watch')).toBeHidden();
  await expect(page.locator('.table--edit')).toBeVisible();

  await watch.click();
  await expect.poll(whole).toBe(true);
  await page.mouse.move(300, 300);
  await page.getByRole('button', { name: 'Back to the table' }).click();
  await expect(page.locator('.watch')).toBeHidden();
  await expect.poll(whole).toBe(false);

  // A browser that won't give the whole screen still plays the story, in the window.
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = () => Promise.reject(new TypeError('no'));
  });
  await watch.click();
  await expect(page.locator('.watch')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();
});
