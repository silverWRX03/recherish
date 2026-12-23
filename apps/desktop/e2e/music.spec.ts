/**
 * Music without anybody choosing it (milestone 3d): the songs a box has, their choice in the gear menu, and a
 * song of the family's own. With stand-in songs, each with a tone of its own, in a browser that is muted.
 */
import { expect, type Page, test } from '@playwright/test';
import { sheet, sheetsOf } from '../../../packages/themes/test/songSets.ts';
import { wav } from '../../../scripts/songs/sound.ts';
import { type StandIn, standIn, TONES } from '../../../scripts/songs/standIn.ts';
import { BANNED, openStandInBox, seek, surfaceText } from './helpers.ts';

const RATE = 8000;
/** As faint as the other tests' tones: 50 dB down. */
const faint = (song: StandIn) =>
  wav(
    song.sound.map((v) => v * 0.004),
    RATE,
  );
const SONGS: Record<string, StandIn> = {
  one: standIn(TONES[0], { bars: 64, rate: RATE }),
  two: standIn(TONES[1], { bars: 72, rate: RATE }),
  three: standIn(TONES[2], { bars: 80, rate: RATE }),
};

/** The three sets, as if their songs had been chosen. What was asked for is written down. */
async function withSongs(page: Page): Promise<string[]> {
  const sheets = sheetsOf(['warm', 'bright', 'quiet']);
  for (const path of Object.keys(sheets)) {
    const song = SONGS[/(\w+)\.json$/.exec(path)?.[1] ?? ''];
    if (!song) continue;
    const { length, lastNote, doors, beats, tempo } = song;
    const id = path.split('/').at(-1)?.replace('.json', '') as string;
    sheets[path] = sheet(id, { length, lastNote, doors, beats, tempo });
  }
  await page.addInitScript((songs) => {
    window.__recherishSongs = songs;
  }, sheets);
  const asked: string[] = [];
  const files = new Map(Object.entries(SONGS).map(([name, song]) => [name, faint(song)]));
  await page.route('**/songs/**/*.m4a', (route) => {
    const [, set, name] = /songs\/(\w+)\/(\w+)\.m4a/.exec(route.request().url()) ?? [];
    asked.push(`${set}/${name}`);
    const file = files.get(name as string) as Buffer;
    const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '') ?? [];
    const type = { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' };
    if (from === undefined) return route.fulfill({ status: 200, headers: type, body: file });
    const last = Math.min(Number(to || file.length - 1), file.length - 1);
    return route.fulfill({
      status: 206,
      headers: { ...type, 'content-range': `bytes ${from}-${last}/${file.length}` },
      body: file.subarray(Number(from), last + 1),
    });
  });
  return asked;
}

const settings = (page: Page) => page.getByRole('button', { name: 'Settings' });
const music = (page: Page) => page.getByRole('group', { name: 'Music' });
const line = (page: Page) => page.getByRole('status');

/** Which of them the menu says is chosen. */
async function chosen(page: Page): Promise<string> {
  await settings(page).click();
  const on = await music(page).getByRole('menuitemradio', { checked: true }).innerText();
  await page.keyboard.press('Escape');
  return on;
}

async function choose(page: Page, group: 'Music' | 'Look', name: string) {
  await settings(page).click();
  const one = page.getByRole('group', { name: group }).getByRole('menuitemradio', { name });
  await one.click();
  await expect(one).toBeHidden();
}

/** The songs of the story, and when it ends. */
async function songsInWatch(page: Page) {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const story = await page.evaluate(() => {
    const w = window.__recherishWatch;
    return w && { duration: w.duration, sounds: w.sounds };
  });
  if (!story) throw new Error('Watch says nothing');
  return { ...story, songs: story.sounds.filter((s) => s.kind === 'song') };
}

async function playFrom(page: Page, t: number) {
  await seek(page, t);
  await page.evaluate(() => window.__recherishWatch?.play());
}

/** How far a song that plays is from where the story wants it, in seconds; far, when it isn't playing. */
const apart = (page: Page, { id, start, from }: { id: string; start: number; from: number }) =>
  page.evaluate(
    ({ id, start, from }) => {
      const song = document.querySelector<HTMLAudioElement>(`audio[data-sound="${id}"]`);
      const t = Number(document.querySelector<HTMLElement>('.watch')?.dataset.t);
      if (!song || song.paused || !song.currentTime) return 1000;
      return Math.abs(song.currentTime - (from + t - start));
    },
    { id, start, from },
  );

async function backToTable(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();
}

/** Lets go of a file over an empty place on the table, as a hand would. */
async function drop(page: Page, name: string, type: string, bytes: Buffer) {
  await page.evaluate(
    ({ name, type, data }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes], name, { type }));
      const at = { clientX: 40, clientY: innerHeight - 40, bubbles: true, cancelable: true };
      const on = document.elementFromPoint(at.clientX, at.clientY) as Element;
      for (const what of ['dragenter', 'dragover', 'drop']) {
        on.dispatchEvent(new DragEvent(what, { ...at, dataTransfer }));
      }
    },
    { name, type, data: bytes.toString('base64') },
  );
}

test('while the app holds no songs, nothing says so and nothing is heard', async ({ page }) => {
  await openStandInBox(page, 12);
  await settings(page).click();
  await expect(page.getByRole('group', { name: 'Look' })).toBeVisible();
  await expect(music(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect((await songsInWatch(page)).sounds).toEqual([]);
  await expect(page.locator('audio')).toHaveCount(0);
});

test('each look brings its own music, and what was chosen by hand stays', async ({ page }) => {
  await withSongs(page);
  await openStandInBox(page, 12);
  await settings(page).click();
  await expect(music(page).getByRole('menuitemradio')).toHaveText([
    'Warm',
    'Bright',
    'Quiet',
    'None',
  ]);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.keyboard.press('Escape');

  await choose(page, 'Look', 'Family Table');
  expect(await chosen(page)).toBe('Warm');
  await choose(page, 'Look', 'Celebration');
  expect(await chosen(page)).toBe('Bright');
  await choose(page, 'Look', 'Remembrance');
  expect(await chosen(page)).toBe('Quiet');

  await choose(page, 'Music', 'Bright');
  expect(await chosen(page)).toBe('Bright');
  await choose(page, 'Look', 'Family Table');
  expect(await chosen(page)).toBe('Bright');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await chosen(page)).toBe('Quiet');

  await choose(page, 'Music', 'None');
  expect((await songsInWatch(page)).songs).toEqual([]);
  await expect(page.locator('audio')).toHaveCount(0);
});

test('press Watch, and there is music: light, then full, then quiet to the last note', async ({
  page,
}) => {
  const asked = await withSongs(page);
  await openStandInBox(page, 60);
  await choose(page, 'Look', 'Family Table');
  const { songs, duration } = await songsInWatch(page);
  const names = songs.map((s) => s.source).filter((s, i, all) => s !== all[i - 1]);
  expect(names).toEqual(['warm/one', 'warm/two', 'warm/three']);
  // Never two at once, and a breath between them.
  songs.slice(1).forEach((s, i) => {
    expect(s.start - (songs[i]?.end ?? 0)).toBeGreaterThan(0.9);
  });
  // The last note falls as the picture comes to rest.
  const last = songs.at(-1);
  const three = SONGS.three as StandIn;
  expect((last?.from ?? 0) + duration - (last?.start ?? 0)).toBeCloseTo(three.lastNote, 1);

  // What the page plays is that song, at the place in it that belongs to this moment.
  for (const s of [songs[0], last]) {
    if (!s) throw new Error('no song');
    await playFrom(page, Math.min(s.start + 12, duration - 8));
    const playing = page.locator(`audio[data-sound="${s.id}"]`);
    await expect(playing).toHaveAttribute('src', `/songs/${s.source}.m4a`);
    await expect.poll(() => apart(page, s), { timeout: 15_000 }).toBeLessThan(0.4);
  }
  expect(new Set(asked)).toContain('warm/one');
});

test('a song of their own is dropped on the table, ends the story, and is taken out again', async ({
  page,
}) => {
  await withSongs(page);
  await openStandInBox(page, 60);
  await choose(page, 'Look', 'Family Table');
  await choose(page, 'Music', 'None');
  const theirs = standIn(TONES[4], { bars: 40, rate: RATE });
  await drop(page, 'Wonderful Day.wav', 'audio/wav', faint(theirs));
  await expect(line(page)).toHaveText('Your song ends the story. Online, this song may be muted.');
  // Whoever brings a song wants to hear music: ours leads up to theirs.
  expect(await chosen(page)).toBe('Warm');
  await settings(page).click();
  await expect(music(page)).toContainText('Wonderful Day');
  await expect(music(page)).toContainText('Online, this song may be muted.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.keyboard.press('Escape');

  const own = await songsInWatch(page);
  const last = own.songs.at(-1);
  expect(own.songs[0]?.source).toBe('warm/one');
  expect(last?.source).toMatch(/^a[0-9a-f]{20}$/);
  await playFrom(page, own.duration - 8);
  const playing = page.locator(`audio[data-sound="${last?.id}"]`);
  await expect(playing).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => playing.evaluate((e: HTMLAudioElement) => e.duration), { timeout: 15_000 })
    .toBeCloseTo(theirs.length, 1);
  await backToTable(page);

  await settings(page).click();
  await music(page).getByRole('button', { name: 'Take out Wonderful Day' }).click();
  await expect(music(page)).not.toContainText('Wonderful Day');
  await page.keyboard.press('Escape');
  expect((await songsInWatch(page)).songs.at(-1)?.source).toBe('warm/three');
  await backToTable(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await songsInWatch(page)).songs.at(-1)?.source).toBe(last?.source);
});

test('a song of their own is enough when the app holds none', async ({ page }) => {
  await openStandInBox(page, 24);
  const theirs = standIn(TONES[4], { bars: 60, rate: RATE });
  await drop(page, 'Our song.wav', 'audio/wav', faint(theirs));
  await expect(line(page)).toContainText('Online, this song may be muted.');
  await settings(page).click();
  await expect(music(page)).toContainText('Our song');
  await expect(music(page).getByRole('menuitemradio')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const { songs } = await songsInWatch(page);
  expect(songs.length).toBeGreaterThan(0);
  expect(new Set(songs.map((s) => s.source)).size).toBe(1);
});
