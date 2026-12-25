/**
 * A whole evening with Recherish, from its first start on: a box is made, photos, a home movie and a song go into
 * it, a back is written on, a message is left, it is watched, saved as a keepsake folder and as a TV video, left
 * open for a while, closed, and opened once more. `sends-nothing.spec.ts` watches the internet meanwhile.
 */
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { toVideo } from '@recherish/keepsake/video';
import { parseProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { write } from '../../../scripts/songs/sound.ts';
import { standIn, TONES } from '../../../scripts/songs/standIn.ts';
import { visiblePoint } from '../e2e/helpers.ts';
import { files, type HomePC, newBox, openBox, prints, read } from './app.ts';
import { counted } from './films.ts';

const PATIENCE = { timeout: 200_000 };
const NOTE = 'The day the kite finally flew.';

type Asking = {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, what?: unknown): Promise<T>;
    transformCallback(hear: () => void): number;
  };
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Two presses at one spot within half a second would be one press of someone who presses twice. */
async function press(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(600);
  await button(page, name).click();
}

/** Edge asks for new parts of itself a minute after it has started. */
const ASKS_AFTER = 75_000;

/** Does all of it, and says when each part began. `idle`: for so many seconds nobody touches anything at the end. */
export async function evening(
  pc: HomePC,
  info: TestInfo,
  idle: number,
  says: (seconds: number, name: string) => void,
): Promise<void> {
  const box = join(pc.home, 'Recherish', 'Emma');
  const began = Date.now();
  const part = (name: string) => says(Math.round((Date.now() - began) / 1000), name);

  part('opened for the first time');
  const page = await pc.open();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();

  part('a box, photos and a home movie');
  await newBox(page, pc, 'Emma', 3, [counted('VID_20090704_150000.mp4', 3)]);

  part('a song');
  const song = standIn(TONES[2], { bars: 4 });
  const file = info.outputPath('Wonderful Day.m4a');
  write(
    song.sound.map((v) => v * 0.004),
    song.rate,
    file,
  );
  await pc.dropsAt(page, { x: 30, y: 500 }, file);
  const sounds = () => files(box, 'media', 'originals').filter((f) => /\.(m4a|wav)$/.test(f));
  await expect.poll(() => sounds().length, PATIENCE).toBe(1);

  part('a note and a message on the back');
  const { id, x, y } = await visiblePoint(page, prints(page).first());
  await page.mouse.click(x, y);
  await page.locator(`[data-node-id="${id}"] textarea`).pressSequentially(NOTE, { delay: 15 });
  await press(page, 'Leave a message');
  await press(page, 'Start');
  await expect(button(page, 'Done')).toBeVisible();
  await page.waitForTimeout(2500);
  await press(page, 'Done');
  await expect(button(page, 'Listen')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => sounds().length).toBe(2);
  await expect.poll(() => read(box).nodes.find((n) => n.id === id)?.back?.note).toBe(NOTE);

  part('watched');
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  await page.waitForTimeout(8000);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();

  part('a keepsake folder');
  const stick = join(pc.home, '..', 'stick');
  mkdirSync(stick);
  pc.picks(stick);
  await button(page, 'Save & Share').click();
  await page.getByRole('button', { name: /^Keepsake folder/ }).click();
  await expect(page.locator('.saving')).toContainText('The keepsake is saved.', PATIENCE);

  part('a TV video');
  expect(await shortVideo(page, box)).toBe(true);
  expect(files(stick).sort()).toEqual(['Emma.mp4', 'For Emma']);

  part('left open for a while');
  await page.waitForTimeout(Math.max(0, began + ASKS_AFTER - Date.now()));

  if (process.env.TRY_CRASH) {
    part('the page breaks down');
    const edge = await page.context().newCDPSession(page);
    void edge.send('Page.crash').catch(() => undefined);
    await new Promise((r) => setTimeout(r, 180_000));
    dumps(join(pc.home, '..', 'window', 'EBWebView', 'Crashpad'));
  }

  part('closed, and opened again');
  await pc.close();
  // This time as they have it: at home the window can be seen, which nobody wants of a test on their own PC.
  const again = await pc.open({ inSight: Boolean(process.env.CI) });
  await openBox(again, 'Emma');
  await expect(prints(again)).toHaveCount(4);

  part(`left open for ${idle} s`);
  await again.waitForTimeout(idle * 1000);
  await pc.close();
}

/** A second of the story, as the button would ask for all of it: GitHub's machine takes half a second a picture. */
async function shortVideo(page: Page, box: string): Promise<unknown> {
  const opened = parseProject(read(box));
  if (!opened.ok) throw new Error('the box can be read');
  const { project } = opened;
  const video = toVideo(layoutKeepsake(project, themeFor(project.theme.themeId), {}));
  const [movie] = video.sounds;
  if (!movie) throw new Error('the movie is in the story');
  const first = Math.floor(movie.start * 30) - 5;
  const asked = {
    id: project.projectId,
    name: 'Emma',
    story: 'an evening',
    video: { ...video, first, pictures: first + 30 },
    plays: 'once',
    again: false,
  };
  return page.evaluate(async (what) => {
    const { invoke, transformCallback } = (window as unknown as Asking).__TAURI_INTERNALS__;
    const tell = `__CHANNEL__:${transformCallback(() => undefined)}`;
    const answer = invoke<boolean>('make_video', { ...what, tell });
    return answer.catch((e: { kind: string; more: string }) => ({ trouble: e }));
  }, asked);
}

/** What Edge has kept of a breakdown, and whether it tried to send it (crash_report_database_win.cc). */
function dumps(folder: string): void {
  for (const f of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (f.isFile())
      console.log(`  kept: ${f.name.slice(-12)} ${statSync(join(f.parentPath, f.name)).size}`);
  }
  const settings = readFileSync(join(folder, 'settings.dat'));
  console.log(
    `  settings: options ${settings.readUInt32LE(8)}, tried ${settings.readBigInt64LE(16)}`,
  );
  const all = readFileSync(join(folder, 'metadata'));
  for (let n = 0; n < all.readUInt32LE(8); n++) {
    const at = 16 + n * 56;
    console.log(
      `  dump ${n}: last tried ${all.readBigInt64LE(at + 32)}, times ${all.readInt32LE(at + 40)}, state ${all.readInt32LE(at + 44)}, flags ${all.readUInt8(at + 48)}`,
    );
  }
}
