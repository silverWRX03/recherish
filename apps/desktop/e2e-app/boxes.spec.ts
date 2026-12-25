/**
 * Boxes as folders on the PC (Phase 2, milestone 2.1): what a family makes is in a folder of its own,
 * saved safely, and still there whatever happens to the rest.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { BANNED, surfaceText, visiblePoint } from '../e2e/helpers.ts';
import { drawn, files, newBox, openBox, read, test } from './app.ts';
import { madeUpMovie } from './photos.ts';

/** Turns the photo in front over and writes on its back. */
async function writeOnABack(page: Page, words: string): Promise<void> {
  const { id, x, y } = await visiblePoint(page, page.locator('.print--photo').first());
  await page.mouse.click(x, y);
  await page.locator(`[data-node-id="${id}"] textarea`).first().fill(words);
}

test('a box is a folder with everything in it, saved before the window closes', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 6);
  await writeOnABack(page, 'The lake, that first summer.');
  // Closed at once: the last words must be there all the same.
  await pc.close();

  const folder = join(pc.home, 'Recherish', 'Emma');
  const box = read(folder);
  expect(box.meta.subjects).toEqual(['Emma']);
  expect(JSON.stringify(box.nodes)).toContain('The lake, that first summer.');
  expect(box.assets).toHaveLength(6);
  expect(files(folder, 'media', 'originals').sort()).toEqual(
    box.assets.map((a) => a.path.split('/').at(-1)).sort(),
  );
  expect(files(folder, 'backups').length).toBeGreaterThan(0);
  // The small copies are the app's own business, not the box's.
  expect(files(folder).sort()).toEqual(['backups', 'media', 'project.json']);
  expect(files(pc.home, 'cache', box.projectId)).toHaveLength(18);
});

test('Windows ends the app while somebody writes, and their words are there', async ({ pc }) => {
  const boxFile = () => readFileSync(join(pc.home, 'Recherish', 'Emma', 'project.json'), 'utf8');
  /** As when the PC is shut down, or a newer Recherish is put in the place of this one. */
  const windowsEndsIt = async () => {
    expect(pc.asksToShutDown().may).toBe(true);
    pc.shutsDown();
    await pc.ended();
  };
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 9);
  await writeOnABack(page, 'The lake, that first summer.');
  await windowsEndsIt();
  expect.soft(boxFile()).toContain('The lake, that first summer.');

  // The name of a part is only handed over when the line is left.
  page = await pc.open();
  await openBox(page, 'Emma');
  await page.getByRole('button', { name: 'Rename' }).first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Name' }).fill('The lake house');
  await windowsEndsIt();
  expect(boxFile()).toContain('The lake house');
});

test('a change that can’t be saved isn’t lost without a word when the window closes', async ({
  pc,
}) => {
  test.setTimeout(300_000);
  const folder = join(pc.home, 'Recherish', 'Emma');
  // Where the box's file is written first, so that no save gets any further.
  const inTheWay = join(folder, 'project.json.new');
  const saved = () => JSON.stringify(read(folder).nodes);
  const asks = (page: Page) =>
    page.getByRole('alertdialog', { name: 'Your last change isn’t saved.' });
  const shown = (page: Page) => page.evaluate(() => document.visibilityState);

  const page = await pc.open();
  await newBox(page, pc, 'Emma', 3);
  await writeOnABack(page, 'Her first goal.');
  await expect.poll(saved).toContain('Her first goal.');
  mkdirSync(inTheWay);
  await writeOnABack(page, 'The lake.');
  pc.pressesX();
  await expect(asks(page)).toBeVisible({ timeout: 10_000 });
  expect(await shown(page)).toBe('visible');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // The closing that was going on is over, and doesn't end the app after all.
  await page.waitForTimeout(6_000);
  await asks(page).getByRole('button', { name: 'Stay' }).click();
  await expect(asks(page)).toBeHidden();
  expect(saved()).not.toContain('The lake.');
  rmSync(inTheWay, { recursive: true });
  // By itself.
  await expect.poll(saved, { timeout: 40_000 }).toContain('The lake.');

  // Asked again, it closes as soon as it can be saved.
  mkdirSync(inTheWay);
  await writeOnABack(page, 'The long way home.');
  pc.pressesX();
  await expect(asks(page)).toBeVisible({ timeout: 10_000 });
  const ended = pc.ended();
  rmSync(inTheWay, { recursive: true });
  await ended;
  expect(saved()).toContain('The long way home.');
});

test('a damaged box opens as it was a little while ago, and nothing is thrown out', async ({
  pc,
}) => {
  await newBox(await pc.open(), pc, 'Emma', 3);
  await pc.close();
  const folder = join(pc.home, 'Recherish', 'Emma');
  const good = readFileSync(join(folder, 'project.json'), 'utf8');
  // The kept copy is from the box's first save; make it the whole box, as ten minutes' work would.
  const [backup] = files(folder, 'backups');
  writeFileSync(join(folder, 'backups', backup as string), good);
  writeFileSync(join(folder, 'project.json'), good.slice(0, 300));

  const page = await pc.open();
  await openBox(page, 'Emma');
  await expect(page.getByText('Opened an earlier copy of this box.')).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await expect(page.locator('.print--photo')).toHaveCount(3);
  await pc.close();
  expect(read(folder).assets).toHaveLength(3);
  expect(files(folder).filter((f) => f.startsWith('project damaged'))).toHaveLength(1);
});

test('small copies that are gone are made again, for photos and movies', async ({ pc }) => {
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 4, [await madeUpMovie()]);
  await expect(page.locator('.print--video')).toHaveCount(1);
  const { projectId } = read(join(pc.home, 'Recherish', 'Emma'));
  const cache = join(pc.home, 'cache', projectId);
  const copies = () => files(cache).filter((f) => f.endsWith('.jpg')).length;
  expect(copies()).toBe(15);
  await pc.close();
  rmSync(cache, { recursive: true });

  page = await pc.open();
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(5);
  await expect.poll(copies, { timeout: 30_000 }).toBe(15);
});

test('a home movie plays from its folder, and can be jumped far into', async ({ pc }) => {
  const page = await pc.open();
  const movie = await madeUpMovie();
  await newBox(page, pc, 'Emma', 2, [movie]);
  const { id, x, y } = await visiblePoint(page, page.locator('.print--video'));
  await page.mouse.click(x, y);
  const video = page.locator(`[data-node-id="${id}"] video`);
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.3);
  const jumped = await video.evaluate(async (v: HTMLVideoElement) => {
    v.pause();
    const to = v.duration * 0.8;
    await new Promise((done) => {
      v.addEventListener('seeked', done, { once: true });
      v.currentTime = to;
    });
    return { off: Math.abs(v.currentTime - to), ready: v.readyState, from: v.currentSrc };
  });
  expect(jumped.off).toBeLessThan(0.05);
  expect(jumped.ready).toBeGreaterThanOrEqual(2);
  expect(jumped.from).toMatch(
    /^https:\/\/box\.localhost\/[0-9a-f-]{36}\/original\/a[0-9a-f]{20}\.mp4$/,
  );
});

test('the page gets files from the boxes and from nowhere else', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 1);
  const { projectId, assets } = read(join(pc.home, 'Recherish', 'Emma'));
  const photo = assets[0]?.path.split('/').at(-1);
  const answers = await page.evaluate(
    async (paths) =>
      Promise.all(paths.map((p) => fetch(`https://box.localhost/${p}`).then((r) => r.status))),
    [
      `${projectId}/original/${photo}`,
      `${projectId}/original/..%2f..%2fproject.json`,
      `${projectId}/original/project.json`,
      `${projectId}/original/C:%5CWindows%5Cwin.ini`,
      `../../Windows/win.ini`,
      `${projectId}/backups/${photo}`,
      'arriving/0',
      'arriving/..%2f..%2fproject.json',
    ],
  );
  expect(answers).toEqual([200, 404, 404, 404, 404, 404, 404, 404]);
});

test('a box thrown away goes to the bin, whole', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  await page.getByRole('button', { name: 'For Emma' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByText('It goes to the Recycle Bin. Your own files stay.')).toBeVisible();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect(page.getByRole('button', { name: /For Emma/ })).toHaveCount(0);
  expect(files(pc.home, 'Recherish')).toEqual([]);
  expect(files(pc.home, 'cache')).toEqual([]);
  expect(read(join(pc.home, 'bin', 'Emma')).assets).toHaveLength(2);
});

test('when the bin can’t take a box, it asks again before it is gone for good', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 1);
  // A file where the bin should be: it can take nothing.
  writeFileSync(join(pc.home, 'bin'), '');
  await page.getByRole('button', { name: 'For Emma' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByText('Throw this box away for good?')).toBeVisible();
  expect(files(pc.home, 'Recherish')).toEqual(['Emma']);
  // They read it first. Pressed at once, it would be the second half of a double-click (twice.ts).
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  expect(files(pc.home, 'Recherish')).toEqual([]);
});

test('boxes can be kept in another folder, and the first ones still open', async ({ pc }) => {
  const other = join(pc.home, 'Big drive');
  mkdirSync(other, { recursive: true });
  let page = await pc.open();
  // A small laptop's window: the menu is longer than there is room for, and what opens at its end is seen.
  await page.setViewportSize({ width: 1008, height: 600 });
  await newBox(page, pc, 'Emma', 1);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.locator('.menu-path')).toHaveText(join(pc.home, 'Recherish'));
  const change = page.getByRole('button', { name: 'Change', exact: true });
  await expect(change).toBeInViewport({ ratio: 1 });
  pc.picks(other);
  // Not where “Advanced” was pressed a moment ago: there it would be the second half of a double-click.
  await change.click({ position: { x: 24, y: 12 } });
  await expect(page.locator('.menu-path')).toHaveText(join(other, 'Recherish'));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Boxes' }).click();
  await newBox(page, pc, 'Sam', 1);
  await pc.close();
  expect(files(other, 'Recherish').sort()).toEqual(['Sam', 'cache']);
  expect(files(pc.home, 'Recherish').sort()).toEqual(['Emma', 'places.json']);

  // Uninstalled and installed again: what the app keeps for itself is gone, and the boxes are found.
  rmSync(join(pc.home, 'settings.json'));
  rmSync(join(pc.home, 'shelf.json'));
  page = await pc.open();
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(1);
  await page.getByRole('button', { name: 'Boxes' }).click();
  await openBox(page, 'Sam');
  await expect.poll(() => drawn(page)).toBe(1);
});

test('where the boxes are kept can be shown, and a box is brought by its folder', async ({
  pc,
}) => {
  // One made on another PC, as it came on a stick.
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  await pc.close();
  const stick = join(pc.home, 'Stick', 'Emma');
  cpSync(join(pc.home, 'Recherish', 'Emma'), stick, { recursive: true });
  for (const name of ['Recherish', 'settings.json', 'shelf.json'])
    rmSync(join(pc.home, name), { recursive: true, force: true });
  const was = readFileSync(join(stick, 'project.json'));

  page = await pc.open();
  const heading = page.getByRole('heading', { name: 'Your boxes' });
  await expect(heading).toBeVisible();
  // Before the first box: nothing opens under a test, the app only says what it would have shown.
  type Asking = { __TAURI_INTERNALS__: { invoke(command: string): Promise<string | null> } };
  const shown = await page.evaluate(() =>
    (window as unknown as Asking).__TAURI_INTERNALS__.invoke('show_kept'),
  );
  expect(shown).toBe(join(pc.home, 'Recherish'));
  expect(existsSync(join(pc.home, 'Recherish'))).toBe(true);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.locator('.menu-path')).toHaveText(join(pc.home, 'Recherish'));
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Open folder' }).click();
  await page.waitForTimeout(600);
  await expect(page.locator('.popover-panel [role=alert], .popover-panel .gentle')).toHaveCount(0);
  await page.keyboard.press('Escape');

  const bring = page.getByRole('button', { name: 'Bring box' });
  // They look, and choose nothing; then the folder their box lies in.
  pc.picks();
  await bring.click();
  await expect(bring).toBeEnabled();
  await expect(heading).toBeVisible();
  pc.picks(join(pc.home, 'Stick'));
  await page.waitForTimeout(600);
  await bring.click();
  await expect(page.getByText('That’s no box. Choose the box’s own folder.')).toBeVisible();

  pc.picks(stick);
  await page.waitForTimeout(600);
  await bring.click();
  await expect.poll(() => drawn(page)).toBe(2);
  expect(files(pc.home, 'Recherish')).toContain('Emma');
  // The one on the stick is as it was.
  expect(readFileSync(join(stick, 'project.json'))).toEqual(was);
});

test('a box on a drive that is away stays on the shelf, and nothing is written over', async ({
  pc,
}) => {
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  await pc.close();
  const usual = join(pc.home, 'Recherish');
  const { projectId } = read(join(usual, 'Emma'));
  const shelf = join(pc.home, 'shelf.json');
  const known = () => JSON.parse(readFileSync(shelf, 'utf8'));
  // The folder, the name and the number, and nothing from inside.
  const emma = { id: projectId, title: 'For Emma', folder: join(usual, 'Emma') };
  expect(known()).toEqual({ version: 1, boxes: [emma] });

  // Another box was on a stick that isn't in now.
  const letter = [...'QRSTUVWXYZ'].find((l) => !existsSync(`${l}:\\`));
  const stick = `${letter}:\\Recherish`;
  const jonas = {
    id: '0b8e6f0c-5a3d-4c1e-9f27-3d1a5b7c9e20',
    title: 'For Jonas',
    folder: `${stick}\\Jonas`,
  };
  writeFileSync(join(pc.home, 'settings.json'), JSON.stringify({ boxes: [usual, stick] }));
  writeFileSync(shelf, JSON.stringify({ version: 1, boxes: [emma, jonas] }));

  page = await pc.open();
  let away = page.getByRole('button', { name: /Jonas/ });
  await expect(away).toContainText('Can’t be reached', { timeout: 20_000 });
  await away.click();
  let slip = page.locator('.cant-reach');
  await expect(slip).toContainText(`It’s on drive ${letter}. Is it plugged in?`);
  await slip.getByRole('button', { name: 'Look again' }).click();
  await expect(slip).toContainText('It still can’t be reached.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // The other one opens as ever.
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(2);
  await pc.close();
  const folders = known().boxes.map((b: { folder: string }) => b.folder);
  expect(folders.sort()).toEqual([emma.folder, jonas.folder].sort());

  // The stick was given away. The box is off the shelf, the next time too, and nobody is told of its drive.
  page = await pc.open();
  away = page.getByRole('button', { name: /Jonas/ });
  slip = page.locator('.cant-reach');
  await away.click();
  await slip.getByRole('button', { name: 'Look again' }).click();
  await slip.getByRole('button', { name: 'Remove' }).click();
  await expect(slip).toContainText('Nothing in the box is deleted.');
  await slip.getByRole('button', { name: 'Remove' }).click();
  await expect(away).toHaveCount(0);
  await pc.close();
  page = await pc.open();
  away = page.getByRole('button', { name: /Jonas/ });
  await expect(page.getByRole('button', { name: /Emma/ })).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(away).toHaveCount(0);
  await expect(page.getByText('can’t be reached')).toHaveCount(0);
  await pc.close();
  const left = known().boxes.find((b: { id: string }) => b.id === jonas.id);
  expect(left).toEqual({ ...jonas, off: true });
});

test('a box renamed in Explorer still opens, and a copy of it is a box of its own', async ({
  pc,
}) => {
  await newBox(await pc.open(), pc, 'Emma', 1);
  await pc.close();
  const shelf = join(pc.home, 'Recherish');
  renameSync(join(shelf, 'Emma'), join(shelf, 'Emma, for June'));
  let page = await pc.open();
  await openBox(page, 'Emma');
  await expect(page.locator('.print--photo')).toHaveCount(1);
  await pc.close();

  cpSync(join(shelf, 'Emma, for June'), join(shelf, 'Emma, to try things'), { recursive: true });
  page = await pc.open();
  await expect(page.getByRole('button', { name: /For Emma/ })).toHaveCount(2);
  const ids = files(shelf).map((name) => read(join(shelf, name)).projectId);
  expect(new Set(ids).size).toBe(2);
});

test('boxes from before they were folders move into folders by themselves', async ({ pc }) => {
  const first = await pc.open();
  await newBox(first, pc, 'Emma', 2);
  const folder = join(pc.home, 'Recherish', 'Emma');
  const { projectId, assets } = read(folder);
  // Put back as milestone 2.0 kept them: in the window's own storage, with no folder.
  await first.evaluate(
    async ({ id, names }) => {
      const get = (name: string) => fetch(`https://box.localhost/${id}/original/${name}`);
      let at = await navigator.storage.getDirectory();
      for (const part of ['boxes', id]) at = await at.getDirectoryHandle(part, { create: true });
      const put = async (d: FileSystemDirectoryHandle, name: string, data: Blob | string) => {
        const w = await (await d.getFileHandle(name, { create: true })).createWritable();
        await w.write(data);
        await w.close();
      };
      const asked = (
        window as unknown as {
          __TAURI_INTERNALS__: { invoke(c: string, a: object): Promise<{ text: string }> };
        }
      ).__TAURI_INTERNALS__.invoke('open_box', { id });
      await put(at, 'project.json', (await asked).text);
      for (const part of ['media', 'originals']) {
        at = await at.getDirectoryHandle(part, { create: true });
      }
      for (const name of names) await put(at, name, await (await get(name)).blob());
    },
    { id: projectId, names: assets.map((a) => a.path.split('/').at(-1) as string) },
  );
  await pc.close();
  rmSync(join(pc.home, 'Recherish'), { recursive: true });

  const page = await pc.open();
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(2);
  expect(read(folder).projectId).toBe(projectId);
  expect(files(folder, 'media', 'originals')).toHaveLength(2);
  // And they are let go where they were.
  const left = await page.evaluate(async () => {
    const boxes = await (await navigator.storage.getDirectory()).getDirectoryHandle('boxes');
    const names: string[] = [];
    for await (const name of boxes.keys()) names.push(name);
    return names;
  });
  expect(left).toEqual([]);
});
