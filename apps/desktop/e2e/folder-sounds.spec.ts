/**
 * A keepsake folder with messages and songs, opened straight from the PC (`file://`), where a page may do the
 * least: plain sounds with a volume of their own, after one press on Play. In Edge; and in Firefox where
 * Playwright's own is there, which nothing here downloads (`PLAYWRIGHT` may name the copy of Playwright that has
 * it). Safari can't be tried on Windows: Playwright's WebKit there can't keep its sound going.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { type BrowserType, expect, type Page, test } from '@playwright/test';
import { buildStory } from '@recherish/autobuilder';
import { REST, roundLength, type SongSheet, type Timeline } from '@recherish/engine';
import { fillPlayer, openFile, toFile } from '@recherish/keepsake/file';
import { toVideo } from '@recherish/keepsake/video';
import { type Asset, createProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { build } from 'vite';
import { afterTheEnd, faultsHeard, goesOut, heardOut, heardSoFar, listen, tone } from './heard.ts';

const CONFIG = fileURLToPath(new URL('../../../packages/keepsake/vite.config.ts', import.meta.url));
const KEPT_SEC = 7.75;

let player = '';
test.beforeAll(async () => {
  // Kept to itself: another test may be writing the same page to the disk just now.
  const built = await build({ configFile: CONFIG, logLevel: 'silent', build: { write: false } });
  const files = [built].flat().flatMap((b) => ('output' in b ? b.output : []));
  const page = files.find((f) => f.fileName.endsWith('.html'));
  if (page?.type !== 'asset') throw new Error('the keepsake page was not built');
  player = String(page.source);
});

/** One gray dot: what is seen is tested elsewhere. */
const DOT = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==',
  'base64',
);

/** Eight photos, a message on one, one that is kept on another, words on a third, and two songs. */
function saveFolder(dir: string): { index: string; timeline: Timeline; small: number[] } {
  const photos = Array.from(
    { length: 8 },
    (_, i): Asset => ({
      id: `a${i}`,
      type: 'image',
      path: `media/originals/IMG_${i}.jpg`,
      width: 4032,
      height: 3024,
      capturedAt: `${2009 + 2 * i}-06-0${i + 1}T12:00:00.000Z`,
      dateSource: 'exif',
    }),
  );
  const voice = (id: string, durationSec: number): Asset => ({
    id,
    type: 'audio',
    path: `media/originals/${id}.wav`,
    durationSec,
    dateSource: 'unknown',
    loud: { lufs: -17 },
  });
  const built = buildStory({
    ...createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2008-05-12',
      now: '2026-12-23T09:00:00.000Z',
    }),
    assets: [...photos, voice('said', 3.5), voice('kept', KEPT_SEC)],
  });
  const [said, kept, wrote] = built.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
  const project = {
    ...built,
    nodes: built.nodes.map((n) => {
      if (n.id === said?.id) return { ...n, back: { voiceAssetId: 'said', inStory: true } };
      if (n.id === kept?.id) return { ...n, back: { voiceAssetId: 'kept', inStory: false } };
      if (n.id === wrote?.id) return { ...n, back: { note: 'It rained all day.', inStory: true } };
      return n;
    }),
  };
  const beats = Array.from({ length: 80 }, (_, i) => i * 0.5);
  const song = { length: 42, lastNote: 40, doors: [0, 8, 16, 24, 32], beats, lufs: -18 };
  const songs: SongSheet[] = [
    { ...song, id: 'warm/one', suits: ['light', 'full'] },
    { ...song, id: 'warm/two', suits: ['quiet'] },
  ];
  const keepsake = { ...layoutKeepsake(project, themeFor('family-table')), songs };
  const file = toFile(
    keepsake,
    (a) => `media/${a.id}.${a.type === 'audio' ? 'wav' : 'png'}`,
    undefined,
    (id) => `media/${id.replace('/', '-')}.wav`,
  );
  mkdirSync(join(dir, 'media'), { recursive: true });
  const put = (path: string, data: Buffer) => writeFileSync(join(dir, path), data);
  for (const a of file.keepsake.project.assets)
    put(a.path, a.type === 'audio' ? tone(a.durationSec ?? 0, 330) : DOT);
  for (const [, path] of file.songs ?? []) put(path, tone(song.length, 110));
  const written = JSON.stringify(file);
  expect(written).toContain('said');
  for (const secret of ['kept', String(KEPT_SEC)]) expect(written).not.toContain(secret);
  const index = join(dir, 'index.html');
  const page = fillPlayer(player, file, 'For Emma');
  writeFileSync(index, page);
  const opened = openFile(JSON.parse(JSON.stringify(file)));
  if (!opened.ok) throw new Error(opened.problem);
  // The page works them out by itself. The TV video is told of the same ones.
  const small = toVideo(keepsake).small.heard.map((s) => s.start);
  return { index, timeline: opened.played.timeline, small };
}

/** If it fails, all that was heard is written down beside the folder. */
async function hearIt(page: Page, dir: string, slow = false) {
  const { index, timeline, small } = saveFolder(dir);
  try {
    await toldTwice(page, index, timeline, small, slow);
  } catch (err) {
    const ears = await heardSoFar(page).catch(String);
    writeFileSync(`${dir}-heard.json`, JSON.stringify({ sounds: timeline.sounds, ears }));
    throw err;
  }
}

/** Told once to the last note, and then round and round until the message is heard again. */
async function toldTwice(
  page: Page,
  index: string,
  timeline: Timeline,
  small: number[],
  slow: boolean,
) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { duration, sounds } = timeline;
  expect(sounds.map((s) => s.kind)).toContain('song');
  const said = sounds.find((s) => s.kind === 'message');
  if (!said) throw new Error('there is a message in the story');
  await page.addInitScript(() => {
    const all: number[] = [];
    Object.assign(window, { __small: all });
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...more) {
      const t = Number(document.querySelector<HTMLElement>('.player')?.dataset.t);
      all.push(t + when - this.context.currentTime);
      return start.call(this, when, ...more);
    };
  });
  await page.goto(pathToFileURL(index).href);
  const now = async () => Number(await page.locator('.player').getAttribute('data-t'));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Play')).toBeVisible();
  await listen(page);

  await button('Play').click();
  await expect.poll(now, { timeout: 120_000 }).toBeCloseTo(duration, 2);
  // The photo with words was turned over and back, and that is heard: up, down, up, down. A slow PC may be late.
  expect(small).toHaveLength(4);
  const sheets = await page.evaluate(() => (window as never as { __small: number[] }).__small);
  expect(sheets.length).toBeGreaterThanOrEqual(slow ? 0 : 4);
  for (const at of slow ? [] : small)
    expect(Math.min(...sheets.map((s) => Math.abs(s - at)))).toBeLessThan(0.25);
  // The last note rings out over the last picture, and nothing is left of it.
  await expect(page.locator('audio')).toHaveCount(0, { timeout: 8000 });
  const last = sounds.findLast((s) => s.kind === 'song');
  const rings = afterTheEnd(await heardSoFar(page), duration, 1);
  expect(rings.length).toBeGreaterThan(0);
  for (const playing of rings) expect(playing.map((s) => s.id)).toEqual([last?.id]);
  expect(rings.some(([s]) => s && s.volume > 0.1)).toBe(true);

  await button('Keep playing').click();
  const again = roundLength(duration) + said.end + 1;
  await expect.poll(now, { timeout: 60_000 }).toBeGreaterThan(again);
  const ears = await heardSoFar(page);
  expect(faultsHeard(ears, sounds, duration, { slow })).toEqual([]);
  // To its last word, both times.
  const out = (await heardOut(page)).filter((s) => s.id === said.id);
  expect(out).toEqual([0, 1].map((round) => ({ id: said.id, round })));
  // Nothing of one round is still there in the rest before the next, which may begin with the picture before its time.
  const resting = ears.filter(
    (e) => e.t > duration + REST.still + REST.down + 0.4 && e.t < roundLength(duration) - 0.3,
  );
  // One may be played far too low to be heard, to wake the PC's sound for the next round.
  expect(resting.flatMap((e) => e.sounds.filter((s) => !s.paused && s.volume > 0.001))).toEqual([]);

  // While it fills the screen Firefox keeps Esc to itself, and gives the screen back with it. Then it can be held.
  if (
    await page.evaluate(() => document.fullscreenElement !== null && !('keyboard' in navigator))
  ) {
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  }
  // Stopped in the middle of a song, the page stands on its opening again, and the song goes out in a breath.
  const heard = await goesOut(page, '.player--keeping', async () => {
    await page.keyboard.down('Escape');
    await expect(page.locator('.player--keeping')).toHaveCount(0);
    await page.keyboard.up('Escape');
  });
  expect(heard.length).toBeGreaterThan(0);
  expect(await now()).toBe(0);
  expect(errors).toEqual([]);
}

test('a keepsake folder plays its messages and songs from the PC itself', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await hearIt(page, info.outputPath('folder'));
});

test('the same in firefox', async ({ browserName }, info) => {
  test.setTimeout(240_000);
  const copy = process.env.PLAYWRIGHT;
  const from = (await import(copy ? pathToFileURL(copy).href : '@playwright/test')) as {
    firefox?: BrowserType;
    default?: { firefox?: BrowserType };
  };
  const firefox = from.firefox ?? from.default?.firefox;
  test.skip(!firefox || !existsSync(firefox.executablePath()), "Firefox isn't on this PC");
  expect(browserName).toBe('chromium');
  // Firefox is silent by a setting of its own, and the tones are 50 dB down besides.
  const browser = await (firefox as BrowserType).launch({
    headless: true,
    firefoxUserPrefs: { 'media.volume_scale': '0.0' },
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await hearIt(page, info.outputPath('folder'), true);
  } finally {
    await browser.close();
  }
});
