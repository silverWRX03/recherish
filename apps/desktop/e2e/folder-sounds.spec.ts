/**
 * A keepsake folder with messages and songs, opened straight from the PC (`file://`), where a page may do the
 * least: plain sounds with a volume of their own, after one press on Play. In Edge; and in Firefox and WebKit
 * where Playwright's own are there, which nothing here downloads (`PLAYWRIGHT` may name the copy of Playwright
 * that has them).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { type BrowserType, expect, type Page, test } from '@playwright/test';
import { buildStory } from '@recherish/autobuilder';
import { REST, roundLength, type SongSheet, type Timeline } from '@recherish/engine';
import { fillPlayer, openFile, toFile } from '@recherish/keepsake/file';
import { type Asset, createProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { build } from 'vite';
import { faultsHeard, heardSoFar, listen, tone } from './heard.ts';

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

/** Eight photos, a message on one and one that is kept on another, and two songs. */
function saveFolder(dir: string): { index: string; timeline: Timeline } {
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
  const [said, kept] = built.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
  const project = {
    ...built,
    nodes: built.nodes.map((n) => {
      if (n.id === said?.id) return { ...n, back: { voiceAssetId: 'said', inStory: true } };
      if (n.id === kept?.id) return { ...n, back: { voiceAssetId: 'kept', inStory: false } };
      return n;
    }),
  };
  const beats = Array.from({ length: 80 }, (_, i) => i * 0.5);
  const song = { length: 42, lastNote: 40, doors: [0, 8, 16, 24, 32], beats, lufs: -18 };
  const songs: SongSheet[] = [
    { ...song, id: 'warm/one', suits: ['light', 'full'] },
    { ...song, id: 'warm/two', suits: ['quiet'] },
  ];
  const file = toFile(
    { ...layoutKeepsake(project, themeFor('family-table')), songs },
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
  return { index, timeline: opened.played.timeline };
}

/** Told once to the last note, and then round and round until the message is heard again. */
async function hearIt(page: Page, dir: string, slow = false) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { index, timeline } = saveFolder(dir);
  const { duration, sounds } = timeline;
  expect(sounds.map((s) => s.kind)).toContain('song');
  const said = sounds.find((s) => s.kind === 'message');
  if (!said) throw new Error('there is a message in the story');
  await page.goto(pathToFileURL(index).href);
  const now = async () => Number(await page.locator('.player').getAttribute('data-t'));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Play')).toBeVisible();
  await listen(page);

  await button('Play').click();
  await expect.poll(now, { timeout: 120_000 }).toBeCloseTo(duration, 2);
  const song = page.locator('audio');
  expect(
    await song.evaluateAll((all) => all.filter((e) => !(e as HTMLAudioElement).paused).length),
  ).toBe(1);
  // It rings out over the last picture, and nothing is left of it.
  await expect(song).toHaveCount(0, { timeout: 8000 });

  await button('Keep playing').click();
  const again = roundLength(duration) + said.end + 1;
  await expect.poll(now, { timeout: 60_000 }).toBeGreaterThan(again);
  const ears = await heardSoFar(page);
  expect(faultsHeard(ears, sounds, duration, { slow })).toEqual([]);
  for (const round of [0, 1]) {
    const own = ears.filter((e) => e.round === round).flatMap((e) => e.sounds);
    const heard = own.filter((s) => s.id === said.id && s.round === round);
    expect(Math.max(...heard.map((s) => s.time))).toBeGreaterThan(3.3);
  }
  // Nothing of one round is still there in the rest before the next.
  const resting = ears.filter(
    (e) => e.round === 0 && e.t > duration + REST.still + REST.down + 0.4,
  );
  expect(resting.flatMap((e) => e.sounds.filter((s) => !s.paused))).toEqual([]);
  expect(errors).toEqual([]);
}

test('a keepsake folder plays its messages and songs from the PC itself', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await hearIt(page, info.outputPath('folder'));
});

for (const name of ['firefox', 'webkit'] as const) {
  test(`the same in ${name}`, async ({ browserName }, info) => {
    test.setTimeout(240_000);
    const copy = process.env.PLAYWRIGHT;
    const from = (await import(copy ? pathToFileURL(copy).href : '@playwright/test')) as Record<
      string,
      BrowserType
    > & { default?: Record<string, BrowserType> };
    const kind = from[name] ?? from.default?.[name];
    test.skip(!kind || !existsSync(kind.executablePath()), `${name} isn't on this PC`);
    expect(browserName).toBe('chromium');
    // Firefox is silent by a setting of its own. The tones are 50 dB down in every browser.
    const quiet = { firefoxUserPrefs: { 'media.volume_scale': '0.0' } };
    const browser = await (kind as BrowserType).launch({
      headless: true,
      ...(name === 'firefox' ? quiet : {}),
    });
    try {
      await hearIt(
        await browser.newPage({ viewport: { width: 1280, height: 720 } }),
        info.outputPath('folder'),
        true,
      );
    } finally {
      await browser.close();
    }
  });
}
