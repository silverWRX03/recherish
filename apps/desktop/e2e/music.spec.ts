/**
 * Music without anybody choosing it (milestone 3d), the list to choose from (Decided #41), and a song of the
 * family's own. With stand-in songs, each with a tone of its own, in a browser that is muted.
 */
import { writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { sheetsOf } from '../../../packages/themes/test/songSets.ts';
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
const five = (...bars: number[]): Record<string, StandIn> =>
  Object.fromEntries(
    ['one', 'two', 'three', 'four', 'five'].map((name, i) => [
      name,
      standIn(TONES[i] as (typeof TONES)[number], { bars: bars[i] as number, rate: RATE }),
    ]),
  );
const SONGS = five(64, 72, 80, 68, 76);
/** So short that a small box plays all three its look suggests. */
const SHORT_SONGS = five(20, 24, 24, 20, 24);

/** As if no songs came with the app. */
const withoutSongs = (page: Page) =>
  page.addInitScript(() => {
    window.__recherishSongs = {};
  });

/** Five songs, and a set for each of three looks. What was asked for is written down. */
async function withSongs(page: Page, all = SONGS): Promise<string[]> {
  const sheets = sheetsOf(['warm', 'bright', 'quiet']);
  for (const path of Object.keys(sheets)) {
    const song = all[/(\w+)\.json$/.exec(path)?.[1] ?? ''];
    if (!song) continue;
    const { length, lastNote, doors, beats, tempo } = song;
    sheets[path] = { ...(sheets[path] as object), length, lastNote, doors, beats, tempo };
  }
  await page.addInitScript((songs) => {
    window.__recherishSongs = songs;
  }, sheets);
  const asked: string[] = [];
  const files = new Map(Object.entries(all).map(([name, song]) => [name, faint(song)]));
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

/** The list of songs, on its sheet of paper. */
const list = (page: Page) => page.getByRole('dialog', { name: 'Songs' });
const way = (page: Page, name: 'Suggested' | 'No music') =>
  list(page).getByRole('button', { name, exact: true });
/** A song in it, to press. Its name is its title and what it is like. */
const inList = (page: Page, title: string) =>
  list(page).getByRole('button', { name: new RegExp(`^${title}`) });

async function openList(page: Page) {
  await settings(page).click();
  await music(page).getByRole('button', { name: 'Choose songs' }).click();
  await expect(list(page)).toBeVisible();
  // It lies there before it knows which songs the story has room for, and counts them again then.
  let was: string | undefined;
  await expect
    .poll(
      async () => {
        const now = (await numbered(page)).join();
        const same = now === was;
        was = now;
        return same;
      },
      { intervals: [500] },
    )
    .toBe(true);
}
async function closeList(page: Page) {
  await page.keyboard.press('Escape');
  await expect(list(page)).toBeHidden();
}

/** The songs that have a number, in their order. */
const numbered = (page: Page) =>
  list(page)
    .locator('.song')
    .evaluateAll((rows) =>
      rows
        .map((row) => ({
          number: Number(row.querySelector('.song-number')?.textContent),
          title: row.querySelector('.song-title')?.textContent ?? '',
        }))
        .filter((row) => row.number)
        .sort((a, b) => a.number - b.number)
        .map((row, i) => (row.number === i + 1 ? row.title : 'out of order')),
    );
async function chosen(page: Page): Promise<string[]> {
  await openList(page);
  const songs = await numbered(page);
  await closeList(page);
  return songs;
}

async function chooseLook(page: Page, name: string) {
  await settings(page).click();
  const look = page.getByRole('group', { name: 'Look' }).getByRole('menuitemradio', { name });
  await look.click();
  await expect(look).toBeHidden();
}

const WARM = ['First Light', 'School Days', 'Porch Light'];
const BRIGHT = ['Garden Party', 'School Days', 'Last Dance'];

const NAMES: Record<string, string> = {
  'ours/one': 'First Light',
  'ours/two': 'School Days',
  'ours/three': 'Porch Light',
  'ours/four': 'Garden Party',
  'ours/five': 'Last Dance',
};
/** Their own songs come last, after those the look suggests that the story has room for. */
async function endsWith(page: Page, own: string[]) {
  await expect.poll(async () => (await numbered(page)).slice(-own.length)).toEqual(own);
  const ours = (await numbered(page)).slice(0, -own.length);
  expect(ours).toEqual(WARM.filter((name) => ours.includes(name)));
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

/** Lets go of a sound file over the bare table, as a hand does. */
async function drop(page: Page, file: string, song: StandIn) {
  writeFileSync(file, faint(song));
  await dropAll(page, [file]);
}
async function dropAll(page: Page, files: string[]) {
  const hand = await page.context().newCDPSession(page);
  const data = { items: [], files, dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const)
    await hand.send('Input.dispatchDragEvent', { type, x: 40, y: 500, data });
  await hand.detach();
}

test('while the app holds no songs, nothing says so and nothing is heard', async ({ page }) => {
  await withoutSongs(page);
  await openStandInBox(page, 12);
  await settings(page).click();
  await expect(page.getByRole('group', { name: 'Look' })).toBeVisible();
  await expect(music(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect((await songsInWatch(page)).sounds).toEqual([]);
  await expect(page.locator('audio')).toHaveCount(0);
});

test('each look suggests its own songs, and what somebody picked stays, in their order', async ({
  page,
}) => {
  await withSongs(page, SHORT_SONGS);
  await openStandInBox(page, 40);
  await chooseLook(page, 'Family Table');
  await settings(page).click();
  // One entry in the menu, whatever there is to choose from.
  await expect(music(page).getByRole('button')).toHaveText(['Choose songs']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual(WARM);
  await chooseLook(page, 'Celebration');
  await openList(page);
  expect(await numbered(page)).toEqual(BRIGHT);
  await expect(way(page, 'Suggested')).toHaveAttribute('aria-pressed', 'true');
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // A press takes one out, another puts it at the end.
  await inList(page, 'School Days').click();
  await expect(inList(page, 'School Days')).toHaveAttribute('aria-pressed', 'false');
  await inList(page, 'School Days').click();
  await inList(page, 'First Light').click();
  await inList(page, 'Garden Party').click();
  const picked = ['Last Dance', 'School Days', 'First Light'];
  expect(await numbered(page)).toEqual(picked);
  await expect(way(page, 'Suggested')).toHaveAttribute('aria-pressed', 'false');
  await expect(inList(page, 'First Light')).toHaveAttribute('aria-pressed', 'true');
  await closeList(page);
  await chooseLook(page, 'Remembrance');
  expect(await chosen(page)).toEqual(picked);

  // Each press was a step: the look, then the last song.
  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.click();
  await undo.click();
  expect(await chosen(page)).toEqual(['Garden Party', ...picked]);

  await openList(page);
  await way(page, 'Suggested').click();
  expect(await numbered(page)).toEqual(BRIGHT);
  await way(page, 'No music').click();
  expect(await numbered(page)).toEqual([]);
  await expect(way(page, 'No music')).toHaveAttribute('aria-pressed', 'true');
  await closeList(page);
  expect((await songsInWatch(page)).songs).toEqual([]);
  await expect(page.locator('audio')).toHaveCount(0);
});

test('what somebody picked is what Watch plays', async ({ page }) => {
  await withSongs(page);
  await openStandInBox(page, 60);
  await openList(page);
  await way(page, 'No music').click();
  const order = ['Last Dance', 'First Light', 'Garden Party'];
  for (const title of order) await inList(page, title).click();
  expect(await numbered(page)).toEqual(order);
  await closeList(page);
  const { songs, duration } = await songsInWatch(page);
  const names = [...new Set(songs.map((s) => s.source))];
  expect(names).toEqual(['ours/five', 'ours/one', 'ours/four']);
  const four = SONGS.four as StandIn;
  const last = songs.at(-1);
  expect((last?.from ?? 0) + duration - (last?.start ?? 0)).toBeCloseTo(four.lastNote, 1);
});

test('a song the story has no room for says so', async ({ page }) => {
  await withSongs(page);
  await openStandInBox(page, 6);
  await openList(page);
  // What is only suggested is passed over in silence: what has a number is what plays.
  const suggested = await numbered(page);
  await expect(list(page).getByText('too short')).toHaveCount(0);
  await closeList(page);
  const { songs } = await songsInWatch(page);
  expect(suggested).toEqual([...new Set(songs.map((s) => NAMES[s.source]))]);
  await backToTable(page);
  await openList(page);
  await way(page, 'No music').click();
  for (const title of ['Last Dance', 'First Light', 'Garden Party'])
    await inList(page, title).click();
  await expect(list(page).getByText('The story is too short for this one.')).toHaveCount(2);
  await expect(inList(page, 'Garden Party')).not.toContainText('too short');
  expect(await surfaceText(page)).not.toMatch(BANNED);
});

test('one song at a time can be listened to, and it stops when the list is put away', async ({
  page,
}) => {
  const asked = await withSongs(page);
  await openStandInBox(page, 12);
  await openList(page);
  const before = await numbered(page);
  // Nothing plays by itself, and nothing is fetched.
  await expect(page.locator('audio')).toHaveCount(0);
  expect(asked).toEqual([]);
  const heard = () =>
    page
      .locator('audio')
      .evaluateAll((all) =>
        (all as HTMLAudioElement[])
          .filter((a) => !a.paused && a.volume > 0.05)
          .map((a) => a.dataset.listen),
      );
  await list(page).getByRole('button', { name: 'Listen to Garden Party' }).click();
  await expect.poll(heard).toEqual(['ours/four']);
  await list(page).getByRole('button', { name: 'Listen to Last Dance' }).click();
  await expect.poll(heard).toEqual(['ours/five']);
  await expect(list(page).getByRole('button', { name: 'Listen to Garden Party' })).toBeVisible();
  await list(page).getByRole('button', { name: 'Stop Last Dance' }).click();
  await expect(page.locator('audio')).toHaveCount(0);
  // Hearing one picks nothing.
  expect(await numbered(page)).toEqual(before);

  await list(page).getByRole('button', { name: 'Listen to Garden Party' }).click();
  await expect.poll(heard).toEqual(['ours/four']);
  await closeList(page);
  await expect(page.locator('audio')).toHaveCount(0);
});

test('the list works from the keyboard', async ({ page }) => {
  await withSongs(page);
  await openStandInBox(page, 12);
  await settings(page).focus();
  await page.keyboard.press('Enter');
  await music(page).getByRole('button', { name: 'Choose songs' }).press('Enter');
  await expect(list(page)).toBeVisible();
  await inList(page, 'Garden Party').focus();
  const was = await inList(page, 'Garden Party').getAttribute('aria-pressed');
  await page.keyboard.press('Space');
  const is = was === 'true' ? 'false' : 'true';
  await expect(inList(page, 'Garden Party')).toHaveAttribute('aria-pressed', is);
  await expect(inList(page, 'Garden Party')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list(page).getByRole('button', { name: 'Listen to Garden Party' })).toBeFocused();
  await closeList(page);
});

test('press Watch, and there is music: light, then full, then quiet to the last note', async ({
  page,
}) => {
  const asked = await withSongs(page);
  await openStandInBox(page, 60);
  await chooseLook(page, 'Family Table');
  const { songs, duration } = await songsInWatch(page);
  const names = songs.map((s) => s.source).filter((s, i, all) => s !== all[i - 1]);
  expect(names).toEqual(['ours/one', 'ours/two', 'ours/three']);
  // Each fades into the next: there is no silence between them, and they are together for no more than a moment.
  songs.slice(1).forEach((s, i) => {
    const both = (songs[i]?.end ?? 0) - s.start;
    expect(both).toBeGreaterThan(0);
    expect(both).toBeLessThan(4);
  });
  // The last note falls as the picture comes to rest.
  const last = songs.at(-1);
  const three = SONGS.three as StandIn;
  expect((last?.from ?? 0) + duration - (last?.start ?? 0)).toBeCloseTo(three.lastNote, 1);

  // What the page plays is that song, at the place in it that belongs to this moment. Less than half a
  // second out, a song is left alone while it is loud (`FAR` in packages/keepsake/src/sounds.ts).
  for (const s of [songs[0], last]) {
    if (!s) throw new Error('no song');
    await playFrom(page, Math.min(s.start + 12, duration - 8));
    const playing = page.locator(`audio[data-sound="${s.id}"]`);
    await expect(playing).toHaveAttribute('src', `/songs/${s.source}.m4a`);
    await expect.poll(() => apart(page, s), { timeout: 15_000 }).toBeLessThan(0.6);
  }
  expect(new Set(asked)).toContain('ours/one');
});

test('a song of their own is dropped on the table, ends the story, and is taken out again', async ({
  page,
}, info) => {
  await withSongs(page, SHORT_SONGS);
  await openStandInBox(page, 60);
  await chooseLook(page, 'Family Table');
  await openList(page);
  await way(page, 'No music').click();
  await closeList(page);
  const theirs = standIn(TONES[4], { bars: 40, rate: RATE });
  await drop(page, info.outputPath('Wonderful Day.wav'), theirs);
  await expect(line(page)).toHaveText('Your song ends the story. Online, this song may be muted.');
  // Whoever brings a song wants to hear music: ours lead up to theirs.
  await openList(page);
  // The sheet says it from here on, and nothing lies over its buttons.
  await expect(page.locator('.gentle')).toHaveCount(0);
  await endsWith(page, ['Wonderful Day']);
  await expect(list(page)).toContainText('Online, a song of yours may be muted.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await closeList(page);

  const own = await songsInWatch(page);
  const last = own.songs.at(-1);
  expect(own.songs[0]?.source).toMatch(/^ours\//);
  expect(last?.source).toMatch(/^a[0-9a-f]{20}$/);
  await playFrom(page, own.duration - 8);
  const playing = page.locator(`audio[data-sound="${last?.id}"]`);
  await expect(playing).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => playing.evaluate((e: HTMLAudioElement) => e.duration), { timeout: 15_000 })
    .toBeCloseTo(theirs.length, 1);
  await backToTable(page);

  await openList(page);
  await list(page).getByRole('button', { name: 'Take out Wonderful Day' }).click();
  await expect(list(page)).not.toContainText('Wonderful Day');
  await closeList(page);
  expect((await songsInWatch(page)).songs.at(-1)?.source).toBe('ours/three');
  await backToTable(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await songsInWatch(page)).songs.at(-1)?.source).toBe(last?.source);
  await backToTable(page);

  // Theirs can go anywhere among ours: pressed out and in again, another comes after it.
  await openList(page);
  const before = await numbered(page);
  const moved = before.at(-2) as string;
  expect(WARM).toContain(moved);
  await inList(page, moved).click();
  await inList(page, moved).click();
  expect(await numbered(page)).toEqual([...before.slice(0, -2), 'Wonderful Day', moved]);
  await closeList(page);
  const mixed = (await songsInWatch(page)).songs.map((s) => s.source);
  expect(NAMES[mixed.at(-1) as string]).toBe(moved);
});

test('several songs are dropped at once, and all of them come in', async ({ page }, info) => {
  await withSongs(page);
  await openStandInBox(page, 60);
  await chooseLook(page, 'Family Table');
  await openList(page);
  await way(page, 'No music').click();
  await closeList(page);
  const file = (name: string) => info.outputPath(name);
  const theirs = faint(standIn(TONES[4], { bars: 8, rate: RATE }));
  const names = ['Our wedding', 'Road trip', 'Last summer'];
  // The same sound twice would be one song, so each has a little more at its end.
  for (const [i, name] of names.entries())
    writeFileSync(file(`${name}.wav`), Buffer.concat([theirs, Buffer.alloc(4 * (i + 1))]));
  writeFileSync(file('Broken.mp3'), 'nothing can be heard in it');
  const all = ['Our wedding.wav', 'Broken.mp3', 'Road trip.wav', 'Last summer.wav'].map(file);
  await dropAll(page, all);
  await expect(line(page)).toHaveText('Not every song could be opened.');
  await openList(page);
  await endsWith(page, names);
});

test('a song of their own is chosen on the list, and what comes of it is said there', async ({
  page,
}, info) => {
  await withSongs(page);
  await openStandInBox(page, 24);
  await chooseLook(page, 'Family Table');
  await openList(page);
  const add = list(page).getByRole('button', { name: 'Add song' });
  const choose = async (...files: string[]) => {
    const chooser = page.waitForEvent('filechooser');
    await add.click();
    await (await chooser).setFiles(files);
  };
  const says = list(page).getByRole('status');
  const suggested = await numbered(page);

  // Nothing chosen, nothing said.
  await choose();
  await expect(says).toHaveText('');
  // Bought and locked, or not a song at all inside.
  const locked = info.outputPath('Bought.m4p');
  const broken = info.outputPath('Broken.mp3');
  for (const file of [locked, broken]) {
    writeFileSync(file, 'no music');
    await choose(file);
    await expect(says).toHaveText('That song can’t be opened.');
    expect(await numbered(page)).toEqual(suggested);
  }

  const theirs = info.outputPath('Wonderful Day.wav');
  writeFileSync(theirs, faint(standIn(TONES[4], { bars: 40, rate: RATE })));
  await choose(theirs);
  await expect(says).toHaveText('Your song ends the story.');
  await expect(page.locator('.gentle')).toHaveCount(0);
  await endsWith(page, ['Wonderful Day']);
  await expect(add).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await closeList(page);
  expect((await songsInWatch(page)).songs.at(-1)?.source).toMatch(/^a[0-9a-f]{20}$/);
});

test('a song of their own is enough when the app holds none', async ({ page }, info) => {
  await withoutSongs(page);
  await openStandInBox(page, 24);
  const theirs = standIn(TONES[4], { bars: 60, rate: RATE });
  await drop(page, info.outputPath('Our song.wav'), theirs);
  await expect(line(page)).toContainText('Online, this song may be muted.');
  expect(await chosen(page)).toEqual(['Our song']);
  const { songs } = await songsInWatch(page);
  expect(songs.length).toBeGreaterThan(0);
  expect(new Set(songs.map((s) => s.source)).size).toBe(1);
});
