/**
 * Songs in the app itself (Phase 3, 3d): one of the family's own, dropped on the table, lies in the box, ends the
 * story, and is played from there. The page is muted, and the song is 50 dB down besides.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { write } from '../../../scripts/songs/sound.ts';
import { standIn, TONES } from '../../../scripts/songs/standIn.ts';
import { files, newBox, openBox, prints, test } from './app.ts';

// How long a song is, FFmpeg finds out behind everything else on the PC: a fifth of a second as a rule, and most of
// a minute while eight cores have more to do than they can.
const PATIENCE = { timeout: 120_000 };
test.describe.configure({ timeout: 300_000 });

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
