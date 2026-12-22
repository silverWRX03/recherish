/**
 * The whole story as a video, in the app's own window: every picture drawn, pressed by the graphics card,
 * and put in a file. Then FFmpeg makes the TV's file from it, to see how long that part takes.
 *
 *   node spikes/tv-video/whole.ts app|edge [box] [older] [fast] [seconds]
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, run } from './make.ts';
import { open, serve } from './open.ts';
import type {} from './page/main.tsx';

declare global {
  interface Window {
    parts: Uint8Array<ArrayBuffer>[];
    pressed: VideoEncoder;
    first: number;
    wrong?: string;
  }
}

const where = (process.argv[2] ?? 'edge') as 'app' | 'edge';
const box = process.argv[3] ?? 'line';
const args = process.argv.includes('older') ? ['--disable-features=SkiaGraphite'] : [];
const last = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 0);
const s = await serve();
const o = await open(where, args, 560);
const raw = join(OUT, `${where}-${box}.h264`);
writeFileSync(raw, '');
try {
  const { page } = o;
  await page.goto(`${s.at}/?box=${box}&canvas`);
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const count = await page.evaluate((last) => {
    const w = window;
    w.parts = [];
    w.pressed = new VideoEncoder({
      output: (c) => {
        const b = new Uint8Array(c.byteLength);
        c.copyTo(b);
        w.parts.push(b);
      },
      error: (e) => {
        w.wrong = String(e);
      },
    });
    w.pressed.configure({
      codec: 'avc1.640028',
      width: 1920,
      height: 1080,
      framerate: 30,
      bitrate: 60e6,
      hardwareAcceleration: 'prefer-hardware',
      latencyMode: 'quality',
      avc: { format: 'annexb' },
    });
    const all = Math.floor(w.tv.duration * 30);
    w.first = last ? all - last * 30 : 0;
    return all - w.first;
  }, last);
  const began = performance.now();
  const PER = 150;
  for (let from = 0; from < count; from += PER) {
    const a = performance.now();
    const [text, slowest, wrong] = await page.evaluate(
      async ({ from, to }) => {
        const w = window;
        let slowest = 0;
        for (let i = from; i < to; i++) {
          const a = performance.now();
          await w.tv.show((w.first + i) / 30 + 0.001);
          await w.tv.draw();
          const f = new VideoFrame(w.tv.canvas, {
            timestamp: Math.round((i * 1e6) / 30),
            duration: 33333,
          });
          w.pressed.encode(f, { keyFrame: i % 60 === 0 });
          f.close();
          while (w.pressed.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 0));
          slowest = Math.max(slowest, performance.now() - a);
        }
        await w.pressed.flush();
        const blob = new Blob(w.parts);
        w.parts = [];
        const url = await new Promise<string>((r) => {
          const f = new FileReader();
          f.onload = () => r(f.result as string);
          f.readAsDataURL(blob);
        });
        return [url.slice(url.indexOf(',') + 1), slowest, w.wrong] as const;
      },
      { from, to: Math.min(from + PER, count) },
    );
    if (wrong) throw new Error(wrong);
    appendFileSync(raw, Buffer.from(text, 'base64'));
    const n = Math.min(PER, count - from);
    console.log(
      `${String(from + n).padStart(5)} of ${count}: ${((performance.now() - a) / n).toFixed(1)} ms each, slowest ${slowest.toFixed(0)} ms`,
    );
  }
  const sec = (performance.now() - began) / 1000;
  console.log(`${count} pictures in ${sec.toFixed(0)} s: ${(count / sec).toFixed(1)} a second`);
} finally {
  await o.close();
  s.close();
}
for (const preset of process.argv.includes('fast') ? ['medium', 'veryfast'] : ['medium']) {
  const a = performance.now();
  await run([
    '-r',
    '30',
    '-i',
    raw,
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-profile:v',
    'high',
    '-level',
    '4.0',
    '-crf',
    '18',
    '-maxrate',
    '12M',
    '-bufsize',
    '24M',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    join(OUT, `${where}-${box}-${preset}.mp4`),
  ]);
  console.log(`FFmpeg, ${preset}: ${((performance.now() - a) / 1000).toFixed(0)} s`);
}
