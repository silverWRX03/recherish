/** Takes pictures out of the finished video, and the same moments straight from the page, to compare. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, run } from './make.ts';
import { open, serve } from './open.ts';
import type {} from './page/main.tsx';

const video = join(OUT, 'app-line-medium.mp4');
const PICTURES = [300, 960, 2205, 3300, 4400];
const s = await serve();
const o = await open('edge', ['--disable-features=SkiaGraphite']);
await o.page.goto(`${s.at}/?box=line&canvas`);
await o.page.waitForSelector('html[data-ready]', { state: 'attached' });
for (const n of PICTURES) {
  const data = await o.page.evaluate(
    async (t) => {
      await window.tv.show(t);
      await window.tv.draw();
      return window.tv.canvas.toDataURL('image/png').split(',')[1] as string;
    },
    n / 30 + 0.001,
  );
  writeFileSync(join(OUT, `look-${n}-page.png`), Buffer.from(data, 'base64'));
  for (const matrix of ['bt709', 'bt601'])
    await run([
      '-ss',
      String((n - 0.5) / 30),
      '-i',
      video,
      '-frames:v',
      '1',
      '-vf',
      `scale=in_color_matrix=${matrix}:in_range=tv:out_range=pc,format=rgb24`,
      '-f',
      'rawvideo',
      join(OUT, `look-${n}-${matrix}.raw`),
    ]);
}
await o.close();
s.close();
