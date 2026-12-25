/** What somebody does with Recherish in one evening, from opening it to a video for the TV, and the day after. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { drawn, emptyBox, openBox } from '../e2e-app/app.ts';
import { tape } from '../e2e-app/films.ts';
import { addPhotos, choose, close, elsewhere, lies, open, usual } from '../store/real.ts';

const A_MINUTE = 60_000;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Presses Save & Share and one of its cards, and chooses where it goes. */
export async function share(page: Page, card: RegExp, folder: string): Promise<void> {
  await button(page, 'Save & Share').click();
  await choose(() => page.getByRole('button', { name: card }).click(), folder);
}
export const saysItIsSaved = (page: Page, what: string, minutes: number) =>
  expect(page.locator('.saving')).toContainText(`The ${what} is saved.`, {
    timeout: minutes * A_MINUTE,
  });

/** The TV's file: as large as it is to be, with sound, and every picture a thirtieth of a second after the last. */
export function isWhole(video: string): number {
  const how = '-v error -of json -show_streams -show_entries packet=stream_index,pts'.split(' ');
  const said = execFileSync(resolve('ffmpeg/built/ffprobe.exe'), [...how, video], {
    windowsHide: true,
    encoding: 'utf8',
    maxBuffer: 2 ** 28,
  });
  const { packets, streams } = JSON.parse(said) as {
    packets: { stream_index: number; pts: number }[];
    streams: {
      index: number;
      codec_name: string;
      width?: number;
      height?: number;
      time_base: string;
      duration: string;
    }[];
  };
  const picture = streams.find((s) => s.codec_name === 'h264');
  const sound = streams.find((s) => s.codec_name === 'aac');
  expect([picture?.width, picture?.height]).toEqual([1920, 1080]);
  const thirtieth = Number(picture?.time_base.split('/')[1]) / 30;
  const shown = packets.filter((p) => p.stream_index === picture?.index);
  const at = shown.map((p) => p.pts / thirtieth).sort((a, b) => a - b);
  expect(at).toEqual(Array.from(at, (_, n) => n));
  expect(Math.abs(Number(sound?.duration) - at.length / 30)).toBeLessThan(0.2);
  return at.length;
}

/** `who`: whom the box is for. */
export async function evening(exe: string, who: string): Promise<void> {
  let page = await open(exe);
  await emptyBox(page, who);
  // Two photos, and a tape as it came off an old camcorder: the window can't play that by itself.
  await addPhotos(page, who, 2, [tape('20090704_183000.avi', 6)]);
  lies(who, usual);

  await button(page, 'Watch').click();
  const played = () =>
    page.evaluate(() => {
      const movie = document.querySelector<HTMLVideoElement>('.watch video');
      return movie && !movie.paused && movie.readyState >= 3 ? movie.currentTime : 0;
    });
  await expect.poll(played, { timeout: 4 * A_MINUTE }).toBeGreaterThan(0.3);
  await page.screenshot({ path: elsewhere('..', 'watch.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);

  const place = elsewhere('Für später 草地');
  await share(page, /^Keepsake folder/, place);
  await saysItIsSaved(page, 'keepsake', 3);
  expect(existsSync(join(place, `For ${who}`, `For ${who}.html`))).toBe(true);
  await button(page, 'Done').click();

  const began = Date.now();
  await share(page, /^TV video/, place);
  await saysItIsSaved(page, 'video', 40);
  const pictures = isWhole(join(place, `${who}.mp4`));
  const minutes = ((Date.now() - began) / A_MINUTE).toFixed(1);
  console.log(`a video of ${(pictures / 30).toFixed(0)} s in ${minutes} minutes`);
  await button(page, 'Done').click();
  await close();

  page = await open(exe);
  await openBox(page, who);
  await expect.poll(() => drawn(page)).toBe(3);
  await page.screenshot({ path: elsewhere('..', 'the day after.png') });
  await close();
}
