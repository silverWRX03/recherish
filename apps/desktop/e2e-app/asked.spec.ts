/**
 * A box with more in it than its keepsake shows (Decided #37). A photo somebody asks for comes on top, and it
 * is still there when the box is opened again: nobody else has left for it, and it goes along in the folder.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { storyOnly } from '@recherish/engine';
import { openFile } from '@recherish/keepsake/file';
import { parseProject } from '@recherish/schema';
import { notShown } from '@recherish/themes';
import { visiblePoint } from '../e2e/helpers.ts';
import { added, copiedIn, emptyBox, files, type HomePC, openBox, read, test } from './app.ts';
import { type MadeUpFile, madeUpPhotos } from './photos.ts';

test.describe.configure({ timeout: 420_000 });

/** So many days of their eighteen years, with a photo of each. */
const wholeChildhood = (count: number): MadeUpFile[] =>
  madeUpPhotos(count).map((photo, i) => {
    const [year, nth] = [2008 + (i % 18), Math.floor(i / 18)];
    const day = `${year}${String(3 + (nth % 10)).padStart(2, '0')}${10 + ((nth * 7) % 18)}`;
    return { ...photo, name: `IMG_${day}_120000.png` };
  });

const folder = (pc: HomePC) => join(pc.home, 'Recherish', 'Emma');
const text = (pc: HomePC) => readFileSync(join(folder(pc), 'project.json'), 'utf8');

/** Emma's box as it lies on the disk, which any Recherish of today can read. */
function boxOf(pc: HomePC) {
  const box = parseProject(read(folder(pc)));
  if (!box.ok) throw new Error('the box can be read');
  return box.project;
}

/** Until nothing more is written: how sharp each photo is comes after the photos themselves. */
async function written(page: Page, pc: HomePC, photos: number): Promise<void> {
  await expect
    .poll(() => read(folder(pc)).assets.filter((a) => a.look).length, { timeout: 180_000 })
    .toBe(photos);
  await expect
    .poll(async () => {
      const before = text(pc);
      await page.waitForTimeout(1500);
      return text(pc) === before;
    })
    .toBe(true);
}

const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const line = (page: Page) => page.getByText('This one isn’t in the story yet.');

/** Takes one of these in the hand, whichever isn't under others. */
async function pickUpOneOf(page: Page, ids: string[]): Promise<string> {
  for (const id of ids) {
    const print = page.locator(`[data-node-id="${id}"]`);
    if (!(await print.count())) continue;
    const at = await visiblePoint(page, print).catch(() => undefined);
    if (!at) continue;
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('.print-tools')).toBeVisible();
    return id;
  }
  throw new Error('all of them are under others');
}

test('a photo asked for in a full box is still in the story when the box is opened again', async ({
  pc,
}) => {
  const photos = 260;
  let page = await pc.open();
  await emptyBox(page, 'Emma');
  const pictures = pc.puts('Pictures', wholeChildhood(photos));
  await pc.drops(page, pictures);
  await expect.poll(() => read(folder(pc)).assets.length, { timeout: 180_000 }).toBe(photos);
  await added(page);
  await written(page, pc, photos);

  const was = boxOf(pc);
  const outside = [...notShown(was)].sort();
  expect(outside.length).toBeGreaterThan(10);
  expect(was.camera.stops.filter((s) => 'asked' in s)).toEqual([]);

  const id = await pickUpOneOf(page, outside);
  await expect(line(page)).toBeVisible();
  await tool(page, 'Show it').click();
  await expect(line(page)).toHaveCount(0);
  await pc.close();

  page = await pc.open();
  await openBox(page, 'Emma');
  const now = boxOf(pc);
  expect([...notShown(now)].sort()).toEqual(outside.filter((n) => n !== id));
  // Its stop is the only one that says so, and all the others are as they were.
  const its = now.camera.stops.filter((s) => s.asked);
  expect(its.map((s) => s.target)).toEqual([expect.objectContaining({ nodeId: id })]);
  expect(now.camera.stops.filter((s) => !s.asked)).toEqual(was.camera.stops);
  await pickUpOneOf(page, [id]);
  await expect(line(page)).toHaveCount(0);
  await expect(tool(page, 'Show longer')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  const stick = join(pc.home, '..', 'stick');
  mkdirSync(stick);
  pc.picks(stick);
  await page.getByRole('button', { name: 'Save & Share', exact: true }).click();
  await page.getByRole('button', { name: /^Keepsake folder/ }).click();
  await expect(page.locator('.saving')).toContainText('The keepsake is saved.', {
    timeout: 60_000,
  });
  const html = readFileSync(join(stick, 'For Emma', 'For Emma.html'), 'utf8');
  const data = html.slice(html.indexOf('id="keepsake">') + 'id="keepsake">'.length);
  const keepsake = openFile(JSON.parse(data.slice(0, data.indexOf('</script>'))));
  if (!keepsake.ok) throw new Error(keepsake.problem);
  const { nodes, assets } = keepsake.played.keepsake.project;
  const photo = nodes.find((n) => n.id === id);
  const path = assets.find((a) => photo?.kind === 'photo' && a.id === photo.assetId)?.path ?? '';
  expect(files(stick, 'For Emma', 'media').map((f) => `media/${f}`)).toContain(path);
  await pc.close();

  // As a Recherish from before there was such a word wrote it. Opening it saves it; nothing but the time is new.
  const older = read(folder(pc)) as unknown as { camera: { stops: { asked?: true }[] } };
  for (const stop of older.camera.stops) delete stop.asked;
  const before = JSON.stringify(older);
  writeFileSync(join(folder(pc), 'project.json'), before);
  const { meta, ...all } = boxOf(pc);
  page = await pc.open();
  await openBox(page, 'Emma');
  await expect.poll(() => text(pc) !== before).toBe(true);
  await pc.close();
  const { meta: opened, ...same } = boxOf(pc);
  expect(same).toEqual(all);
  expect({ ...opened, updatedAt: '' }).toEqual({ ...meta, updatedAt: '' });

  // Left open for a little, the box has everything in it that its story shows.
  page = await pc.open();
  await openBox(page, 'Emma');
  const story = boxOf(pc);
  const left = notShown(story);
  const shown = storyOnly(story).nodes.filter((n) => n.kind !== 'note' && !left.has(n.id));
  await copiedIn(pc, shown.length);
  await pc.close();

  // Photos that no story shows stay in their folder. It was thrown away since, and one of them is asked for after all.
  rmSync(pictures, { recursive: true, maxRetries: 40, retryDelay: 250 });
  page = await pc.open();
  await openBox(page, 'Emma');
  const gone = await pickUpOneOf(page, [...notShown(boxOf(pc))]);
  await tool(page, 'Show it').click();
  await expect(page.locator('.gentle')).toContainText('isn’t where it was', { timeout: 60_000 });
  // It is shown as well as it can be: as small as on the table.
  expect([...notShown(boxOf(pc))]).not.toContain(gone);
});
