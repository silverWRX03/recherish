/**
 * Songs in the app itself (Phase 3, 3d): one of the family's own, dropped on the table or chosen, lies in the box,
 * ends the story, and is played from there. The page is muted, and the song is 50 dB down besides.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { expect } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { write } from '../../../scripts/songs/sound.ts';
import { standIn, TONES } from '../../../scripts/songs/standIn.ts';
import { files, newBox, openBox, prints, test } from './app.ts';

// How long a song is, FFmpeg finds out behind everything else on the PC: a fifth of a second as a rule, and most of
// a minute while eight cores have more to do than they can.
const PATIENCE = { timeout: 120_000 };
test.describe.configure({ timeout: 300_000 });

test('three songs are let go of at once, and all three are in the box', async ({ pc }, info) => {
  const song = standIn(TONES[2], { bars: 4 });
  const names = ['Our wedding.m4a', 'Road trip.m4a', 'Last summer.m4a'];
  const all = names.map((name, i) => {
    const file = info.outputPath(name);
    // No two alike, or the box would keep only one.
    write(
      song.sound.map((v) => v * (0.004 + i * 0.001)),
      song.rate,
      file,
    );
    return file;
  });
  const app = await pc.open();
  await newBox(app, pc, 'Emma', 4);
  const box = join(pc.home, 'Recherish', 'Emma');
  const saved = () => JSON.parse(readFileSync(join(box, 'project.json'), 'utf8')) as Project;
  await pc.dropsAt(app, { x: 30, y: 500 }, ...all);
  const theirs = () =>
    (saved().theme.songs ?? []).map((id) => saved().assets.find((a) => a.id === id));
  await expect.poll(() => theirs().map((a) => a?.originalName), PATIENCE).toEqual(names);
  expect(files(box, 'media', 'originals').filter((f) => f.endsWith('.m4a'))).toHaveLength(3);
});

test('a song dropped on the table is in the box, and ends the story', async ({ pc }, info) => {
  const song = standIn(TONES[4], { bars: 40 });
  const file = info.outputPath('Wonderful Day.m4a');
  write(
    song.sound.map((v) => v * 0.004),
    song.rate,
    file,
  );
  const before = readFileSync(file);

  const app = await pc.open();
  await newBox(app, pc, 'Emma', 6);
  const box = join(pc.home, 'Recherish', 'Emma');
  const saved = () => JSON.parse(readFileSync(join(box, 'project.json'), 'utf8')) as Project;
  // On the bare table: no print lies there.
  const bare = { x: 30, y: 500 };
  const under = await app.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('.print') !== null,
    bare,
  );
  expect(under).toBe(false);
  await pc.dropsAt(app, bare, file);
  await expect(app.getByRole('status')).toHaveText(
    'Your song ends the story. Online, this song may be muted.',
    PATIENCE,
  );
  await expect.poll(() => saved().theme.songs?.length).toBe(1);
  const asset = saved().assets.find((a) => a.id === saved().theme.songs?.[0]);
  expect(asset).toMatchObject({ type: 'audio', originalName: 'Wonderful Day.m4a' });
  expect(Math.abs((asset?.durationSec ?? 0) - song.length)).toBeLessThan(0.2);
  // The very file, and theirs is still where it was.
  expect(readFileSync(join(box, asset?.path ?? ''))).toEqual(before);
  expect(readFileSync(file)).toEqual(before);
  await expect(prints(app)).toHaveCount(6);

  // Its beat is found by itself, a moment later: this one has one every half second.
  const beat = () => saved().assets.find((a) => a.id === asset?.id)?.beat;
  await expect.poll(() => beat()?.at.length, PATIENCE).toBeGreaterThan(140);
  for (const at of beat()?.at ?? [])
    expect(Math.abs(at * 2 - Math.round(at * 2))).toBeLessThan(0.06);
  expect(beat()?.bars.length).toBeGreaterThan(30);

  // Still there when the box is opened again.
  await pc.close();
  const again = await pc.open();
  await openBox(again, 'Emma');
  const list = again.getByRole('dialog', { name: 'Songs' });
  const openList = async () => {
    await again.getByRole('button', { name: 'Settings' }).click();
    await again.getByRole('button', { name: 'Choose songs' }).click();
  };
  await openList();
  await expect(list).toContainText('Wonderful Day');
  await again.keyboard.press('Escape');
  await again.getByRole('button', { name: 'Watch', exact: true }).click();
  const playing = again.locator('audio[data-sound^="song"]').first();
  await expect
    .poll(() => playing.evaluate((e: HTMLAudioElement) => e.currentTime), { timeout: 30_000 })
    .toBeGreaterThan(1);
  expect(await playing.evaluate((e: HTMLAudioElement) => new URL(e.src).host)).toBe(
    'box.localhost',
  );
  await again.keyboard.press('Escape');

  // Taken out, no story has it any more. Its file stays while the box is open: Undo may bring it back.
  await openList();
  await list.getByRole('button', { name: 'Take out Wonderful Day' }).click();
  await again.keyboard.press('Escape');
  await expect.poll(() => saved().theme.songs).toBeUndefined();
  expect(existsSync(join(box, asset?.path ?? ''))).toBe(true);
  expect(files(box, 'media', 'originals').length).toBe(7);
});

/** An MP3 in which nothing is heard. Our FFmpeg reads them and makes none, and an empty one is always the same. */
function silentMp3(sec: number): Buffer {
  // One channel at 44.1 kHz and 128 kbit/s: 1152 samples in 417 bytes.
  const part = Buffer.alloc(417);
  part.set([0xff, 0xfb, 0x90, 0xc4]);
  return Buffer.concat(new Array<Buffer>(Math.ceil((sec * 44100) / 1152)).fill(part));
}

test('a song chosen in Windows’ own chooser comes in the same way', async ({ pc }, info) => {
  const file = info.outputPath('Wonderful Day.mp3');
  writeFileSync(file, silentMp3(90));
  const locked = info.outputPath('Bought.m4p');
  writeFileSync(locked, 'only its shop can open it');

  const app = await pc.open();
  await newBox(app, pc, 'Emma', 6);
  const box = join(pc.home, 'Recherish', 'Emma');
  const text = () => readFileSync(join(box, 'project.json'), 'utf8');
  const saved = () => JSON.parse(text()) as Project;
  await app.getByRole('button', { name: 'Settings' }).click();
  await app.getByRole('button', { name: 'Choose songs' }).click();
  const list = app.getByRole('dialog', { name: 'Songs' });
  const add = list.getByRole('button', { name: 'Add song' });
  const says = list.getByRole('status');

  // They look, and choose nothing.
  pc.picks();
  await add.click();
  await expect(says).toHaveText('');
  pc.picks(locked);
  await add.click();
  await expect(says).toHaveText('That song can’t be opened.', PATIENCE);
  expect(saved().theme.songs).toBeUndefined();

  pc.picks(file);
  await add.click();
  await expect(says).toHaveText('Your song ends the story.', PATIENCE);
  await expect(list).toContainText('Wonderful Day');
  await expect.poll(() => saved().theme.songs?.length).toBe(1);
  const asset = saved().assets.find((a) => a.id === saved().theme.songs?.[0]);
  expect(asset).toMatchObject({ type: 'audio', originalName: 'Wonderful Day.mp3' });
  expect(readFileSync(join(box, asset?.path ?? ''))).toEqual(readFileSync(file));
  // Its name is all that is known of where it was: neither the box nor the page has its path.
  const folder = basename(dirname(file));
  expect(text()).not.toContain(folder);
  expect(await app.content()).not.toContain(folder);
});
