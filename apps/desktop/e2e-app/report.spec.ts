/**
 * What went wrong, for whoever helps them (docs/phases/phase-release.md, step 3): the small diary the app
 * keeps, "Save report" in Settings → Advanced, and what it says when it can't open. Neither the diary nor
 * the report may name anybody.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { BANNED, surfaceText } from '../e2e/helpers.ts';
import { emptyBox, files, type HomePC, newBox, openBox, read, test } from './app.ts';
import { madeUpPhotos } from './photos.ts';

const diary = (pc: HomePC) =>
  files(pc.home).includes('faults.txt') ? readFileSync(join(pc.home, 'faults.txt'), 'utf8') : '';
const report = (pc: HomePC, name: string) => readFileSync(join(pc.home, 'desktop', name), 'utf8');

/** Asks the app for something, as the page does, and says why it couldn't. */
const asks = (page: Page, command: string, what: object) =>
  page.evaluate(
    ([c, a]) => {
      type Asking = { __TAURI_INTERNALS__: { invoke(c: string, a: object): Promise<unknown> } };
      const { invoke } = (window as unknown as Asking).__TAURI_INTERNALS__;
      return invoke(c, a).then(
        () => 'done',
        (why: { kind: string }) => why.kind,
      );
    },
    [command, what] as const,
  );

async function saveReport(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  // Not where “Advanced” was pressed a moment ago: there it would be the second half of a double-click.
  const save = page.getByRole('button', { name: 'Save report' });
  await save.click({ position: { x: 24, y: 12 } });
}

test('a report is put on the desktop, in plain words, and none is written over', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  await saveReport(page);
  const said = page.locator('.menu-kept .menu-said');
  await expect(said).toHaveText('“Recherish report” is on your desktop.');
  await expect(said).toBeInViewport({ ratio: 1 });
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(files(pc.home, 'desktop')).toEqual(['Recherish report.txt']);
  const first = report(pc, 'Recherish report.txt');
  for (const words of [
    'It names no person, no photo and no place',
    'Nothing was sent to anybody.',
    'Recherish has noticed nothing that went wrong.',
  ])
    expect(first).toContain(words);
  expect(first).toMatch(
    /^Recherish \d+\.\d+\.\d+\r\nWindows 1[01] \(10\.0\.\d+\)\r\nWebView2 \d+\.[\d.]+\r$/m,
  );
  expect(first).not.toMatch(/!|Emma/);

  // They may ask for another, and the first may be half written on by then.
  writeFileSync(join(pc.home, 'desktop', 'Recherish report.txt'), 'mine');
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Save report' }).click();
  await expect(said).toHaveText('“Recherish report 2” is on your desktop.');
  expect(report(pc, 'Recherish report.txt')).toBe('mine');
  expect(report(pc, 'Recherish report 2.txt')).toBe(first);
});

test('what breaks is in the report, and nobody it broke for', async ({ pc }) => {
  let page = await pc.open();
  // None like the first two.
  const photos = madeUpPhotos(4)
    .slice(2)
    .map((one, n) => ({ ...one, name: `Tobias swims ${n}.png` }));
  const torn = { name: 'Marrowby.avi', mimeType: '', buffer: Buffer.alloc(50_000, 7) };
  await newBox(page, pc, 'Emmeline', 2);
  await pc.drops(page, pc.puts('Quillhaven', [...photos, torn]));
  await expect(page.locator('.gentle')).toContainText('“Marrowby” couldn’t be opened.');
  await expect(page.locator('.print--photo')).toHaveCount(4);
  await page.getByRole('button', { name: 'Boxes' }).click();
  await emptyBox(page, 'Tobias');
  await page.getByRole('button', { name: 'Boxes' }).click();
  await expect(page.getByRole('button', { name: /For Tobias/ })).toBeVisible();

  // The page breaks, and tells of it as itself.
  await page.evaluate(() => {
    setTimeout(() => {
      throw new TypeError('Emmeline has no photo in Quillhaven');
    });
    void Promise.reject(new RangeError('Tobias'));
  });
  // The app is asked for what can't be, with their words in it.
  const box = read(join(pc.home, 'Recherish', 'Emmeline'));
  const away = { ...box, projectId: '00000000-0000-4000-8000-000000000000' };
  expect(await asks(page, 'save_box', { id: box.projectId, text: '{"Emmeline' })).toBe('failed');
  const text = JSON.stringify(away);
  expect(await asks(page, 'save_box', { id: box.projectId, text })).toBe('failed');
  expect(await asks(page, 'open_box', { id: 'Quillhaven' })).toBe('failed');
  // The page may say no word of its own.
  const own = { what: 'Emmeline', kind: 'Quillhaven', trouble: 'Tobias', at: [] };
  await asks(page, 'note_fault', { fault: own });
  await asks(page, 'note_fault', { fault: { ...own, what: 'open' } });

  // And a box has become nothing anyone can read.
  const tobias = join(pc.home, 'Recherish', 'Tobias');
  rmSync(join(tobias, 'backups'), { recursive: true, force: true });
  writeFileSync(join(tobias, 'project.json'), '{ "Tobias": "Quillhaven');
  await page.getByRole('button', { name: /For Tobias/ }).click();
  await expect(page.locator('.gentle')).toBeVisible();

  const broke = [
    'something in the page broke: TypeError',
    "something in the page wasn't finished: RangeError",
    "something was asked for that couldn't be done",
    "a movie was turned away: it won't open",
    "a box couldn't be opened: KeepError",
  ];
  await expect
    .poll(() => broke.filter((words) => !diary(pc).includes(words)), { message: diary(pc) })
    .toEqual([]);
  // Where in our own script, for whoever mends it.
  expect(diary(pc)).toMatch(/a box couldn't be opened: KeepError, .*index-[\w-]+\.js \d+:\d+/);

  // The next day it is all still there.
  await pc.close();
  page = await pc.open();
  await openBox(page, 'Emmeline');
  await saveReport(page);
  await expect(page.locator('.menu-kept .menu-said')).toContainText('is on your desktop.');
  const whole = report(pc, 'Recherish report.txt');
  for (const words of broke) expect(whole).toContain(words);
  for (const text of [diary(pc), whole]) {
    expect(text).not.toMatch(/Emmeline|Quillhaven|Tobias|Marrowby|swims|IMG_/i);
    expect(text).not.toContain(box.projectId);
    // Nor a folder, or a file but for our own scripts.
    expect(text).not.toMatch(/\\|[a-z]:\/|\.(png|avi|json|exe)/i);
  }
});

test('how smoothly a story played is in the report too, and nobody in it', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emmeline', 6);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLElement>('[data-t]')?.dataset.t) > 9,
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeVisible();
  await expect.poll(() => files(pc.home).includes('watches.txt')).toBe(true);
  // What isn't a number or a word of ours never gets there.
  await asks(page, 'note_watch', { watch: { look: 'Emmeline', seconds: 'Quillhaven' } });

  await saveReport(page);
  await expect(page.locator('.menu-kept .menu-said')).toContainText('is on your desktop.');
  const whole = report(pc, 'Recherish report.txt');
  expect(whole).toContain('How smoothly the last stories played, the newest last:');
  expect(whole).toMatch(/ {2}a story of \d+:\d\d, 6 prints, 0 movies, [a-z-]+/);
  expect(whole).toMatch(
    /shown \d+ x \d+ at \d+ %, drawn by .+; movies were being copied for \d+ s/,
  );
  expect(whole).toMatch(/PC: .+, \d+ threads; \d+ MB of memory, \d+ free; /);
  expect(whole).toMatch(/^ {2}photo held( +\d+){9}\r$/m);
  expect(whole).not.toMatch(/Emmeline|Quillhaven|IMG_|\\|[a-z]:\/|!/i);
});

test('where it can’t open it says what to do, and notes why', async ({ pc }) => {
  const missing = await pc.cantOpen({ RECHERISH_TEST_NO_EDGE: '1' });
  expect(missing.code).toBe(1);
  for (const words of [
    'Recherish can’t open yet. It needs a part of Windows that isn’t on this PC.',
    'developer.microsoft.com/microsoft-edge/webview2/consumer',
    'open Recherish again',
    'Your boxes are just as you left them',
  ])
    expect(missing.words).toContain(words);
  expect(diary(pc)).toContain("the app can't open: WebView2 is missing");

  // A test without a home of its own is as good as any other reason: it stops before it touches anybody's boxes.
  const other = await pc.cantOpen({ RECHERISH_TEST_HOME: undefined });
  expect(other.code).toBe(1);
  expect(other.words).toContain('Recherish can’t open just now. Something in it didn’t start.');
  expect(other.words).toContain('Your boxes are just as you left them');

  // And where everything is there, it opens.
  const page = await pc.open();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
});
