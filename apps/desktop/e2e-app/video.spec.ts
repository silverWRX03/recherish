/** The TV video (Phase 4, milestone 4b): the whole chain, in the app, from the box to the finished file. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { toVideo, type Video } from '@recherish/keepsake/video';
import { parseProject } from '@recherish/schema';
import { favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { added, emptyBox, files, prints, test } from './app.ts';
import { film } from './films.ts';
import { madeUpPhotos } from './photos.ts';

test.describe.configure({ timeout: 240_000 });

type Asking = {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, what?: unknown): Promise<T>;
    transformCallback(hear: () => void): number;
  };
};

const makeVideo = (page: Page, asked: { id: string; name: string; video: Video }) =>
  page.evaluate(async (what) => {
    const { invoke, transformCallback } = (window as unknown as Asking).__TAURI_INTERNALS__;
    const tell = `__CHANNEL__:${transformCallback(() => undefined)}`;
    const answer = invoke<boolean>('make_video', { ...what, tell });
    return answer.catch((e: { kind: string; more: string }) => ({ trouble: e }));
  }, asked);

const quiet = { windowsHide: true, encoding: 'utf8' as const };
const probe = (path: string, ...how: string[]) =>
  execFileSync(resolve('ffmpeg/built/ffprobe.exe'), ['-v', 'error', ...how, path], quiet);

test('a keepsake becomes a video a TV can play', async ({ pc }, info) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  const movie = film(
    'VID_20090704_150000.mp4',
    12,
    'size=640x360:rate=30',
    '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac',
  );
  await pc.drops(app, pc.puts('Pictures', [...madeUpPhotos(3), movie]));
  await expect(prints(app)).toHaveCount(4, { timeout: 90_000 });
  await added(app);

  const folder = join(pc.home, 'Recherish', 'Emma');
  const read = parseProject(JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8')));
  if (!read.ok) throw new Error('the box can be read');
  const { project } = read;
  const favoriteFor = favoritesOf(project);
  const look = themeFor(project.theme.themeId);
  const video = toVideo(layoutKeepsake(project, look, favoriteFor ? { favoriteFor } : {}));
  expect(video.movies).toHaveLength(1);

  const place = join(pc.home, '..', 'videos');
  mkdirSync(place);
  pc.picks(place);
  const began = Date.now();
  const asked = { id: project.projectId, name: 'Emma', video };
  expect(await makeVideo(app, asked)).toBe(true);
  const took = (Date.now() - began) / 1000;
  console.log(`${video.pictures} pictures in ${took.toFixed(1)} s`, video.movies);

  expect(files(place)).toEqual(['Emma.mp4']);
  const made = join(place, 'Emma.mp4');
  const said = JSON.parse(probe(made, '-of', 'json', '-show_streams', '-count_packets'));
  const [picture, sound] = said.streams;
  expect(picture).toMatchObject({
    codec_name: 'h264',
    profile: 'Main',
    width: 1920,
    height: 1080,
    pix_fmt: 'yuv420p',
    color_space: 'bt709',
    r_frame_rate: '30/1',
    nb_read_packets: String(video.pictures),
  });
  expect(sound).toMatchObject({ codec_name: 'aac', sample_rate: '48000', channels: 2 });
  // A look at it, for whoever wonders.
  const [m] = video.movies;
  const moments = [0, 4, (m?.start ?? 0) + 3, video.pictures / 30 - 1];
  for (const [n, t] of moments.entries()) {
    const to = info.outputPath(`look-${n}.png`);
    const how = ['-v', 'error', '-ss', t.toFixed(3), '-i', made, '-frames:v', '1', '-pix_fmt'];
    execFileSync(
      resolve('ffmpeg/built/ffmpeg.exe'),
      [...how, 'bgr24', to.replace('png', 'bmp')],
      quiet,
    );
  }
});
