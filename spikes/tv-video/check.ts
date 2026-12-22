/**
 * Is a picture finished when it is taken, and does each home movie show the picture it should?
 *
 *   node spikes/tv-video/check.ts app|edge [box] [older] [pictures]     pictures: leaves the movies out
 */
import { open, serve } from './open.ts';
import type {} from './page/main.tsx';

const where = (process.argv[2] ?? 'edge') as 'app' | 'edge';
const box = process.argv[3] ?? 'line';
const args = process.argv.includes('older') ? ['--disable-features=SkiaGraphite'] : [];
const s = await serve();
const o = await open(where, args);
const { page } = o;
const go = async (more: string) => {
  await page.goto(`${s.at}/?box=${box}${more}`);
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
};
try {
  // ---- Finished at once? Each moment is taken straight away, then again after half a second.
  await go('&canvas');
  for (const [name, step] of [
    ['jumping about', 0],
    ['one after another', 1 / 30],
  ] as const) {
    const { n, out: off } = await page.evaluate(async (step) => {
      const tv = window.tv;
      const take = async () => {
        await tv.draw();
        return new Uint32Array(tv.ctx.getImageData(0, 0, 1920, 1080).data.buffer);
      };
      const out: { t: number; far: number; most: number; where: string }[] = [];
      const asked: number[] = [];
      // One after another: ten pictures in each of twelve places, after four that only lead up to them.
      if (step) {
        for (let p = 0; p < 12; p++)
          for (let i = -4; i < 10; i++) asked.push((tv.duration * (p + 0.5)) / 12 + i * step);
      } else for (let i = 0; i < 24; i++) asked.push((tv.duration * ((i * 7) % 24)) / 24);
      let n = 0;
      for (const [i, t] of asked.entries()) {
        await tv.show(t);
        if (step && i % 14 < 4) {
          await tv.draw();
          continue;
        }
        n++;
        const at = await take();
        await new Promise((r) => setTimeout(r, step ? 150 : 500));
        const later = await take();
        let far = 0;
        let most = 0;
        let [x0, y0, x1, y1] = [1920, 1080, 0, 0];
        for (let k = 0; k < at.length; k++) {
          if (at[k] === later[k]) continue;
          const [a, b] = [at[k] as number, later[k] as number];
          const d = Math.max(
            Math.abs((a & 255) - (b & 255)),
            Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
            Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)),
          );
          most = Math.max(most, d);
          if (d > 8) far++;
          const [x, y] = [k % 1920, Math.floor(k / 1920)];
          [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        }
        if (most > 2)
          out.push({
            t: Math.round(t * 1000) / 1000,
            far,
            most,
            where: `${x0},${y0} to ${x1},${y1}`,
          });
      }
      return { n, out };
    }, step);
    console.log(
      `${name}: ${n - off.length} of ${n} the same`,
      off.length ? JSON.stringify(off) : '',
    );
  }

  // ---- Movies: the picture each shows, read from the number it carries.
  const seen = process.argv.includes('pictures')
    ? []
    : await page.evaluate(async () => {
        const tv = window.tv;
        const small = new OffscreenCanvas(1920, 120).getContext('2d', {
          willReadFrequently: true,
        }) as OffscreenCanvasRenderingContext2D;
        const number = (v: HTMLVideoElement) => {
          small.drawImage(v, 0, 0, 1920, 120, 0, 0, 1920, 120);
          let n = 0;
          for (let b = 0; b < 12; b++)
            if ((small.getImageData(b * 120 + 60, 60, 1, 1).data[1] ?? 0) > 128) n |= 1 << b;
          return n;
        };
        const rates = [30, 30000 / 1001, 60];
        const out: string[] = [];
        for (const [i, m] of tv.movies.entries()) {
          const rate = rates[i] as number;
          for (const shift of [0.001]) {
            let [right, early, late, n] = [0, 0, 0, 0];
            const wrong: string[] = [];
            const first = Math.ceil(m.start * 30);
            const began = performance.now();
            for (let f = first; f < m.end * 30 - 2; f += 1) {
              const t = f / 30 + shift;
              await tv.show(t);
              const v = tv.stage.querySelector(
                `video[data-movie="${m.nodeId}"]`,
              ) as HTMLVideoElement;
              const time = m.from + (t - m.start);
              const want = Math.floor(time * rate + 1e-6);
              const got = number(v);
              n++;
              if (got === want) right++;
              else {
                if (got < want) early++;
                else late++;
                if (wrong.length < 3) wrong.push(`${time.toFixed(4)}s want ${want} got ${got}`);
              }
            }
            out.push(
              `movie at ${rate.toFixed(2)}, asked ${shift * 1000} ms late: ${right} of ${n} right, ${early} early, ${late} late, ${((performance.now() - began) / n).toFixed(1)} ms each ${wrong.join('; ')}`,
            );
          }
        }
        return out;
      });
  console.log(seen.join('\n'));
} finally {
  await o.close();
  s.close();
}
