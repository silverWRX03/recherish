/**
 * Questions 1 and 2: can the turning down be heard as steps, and the beginning again as a click?
 *
 *   node spikes/keepsake-sound/clicks.mjs [Edge Chrome Firefox]
 *
 * An even, low tone shows every step: its own numbers never jump by more than a hundredth. What it gives is written
 * down number for number, while its volume is set once for every picture, and while it is set back to its beginning.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { inEach, limit, OUT, QUIET, write } from './common.mjs';
import { BOTH, base64, heard, page, RATE } from './make.mjs';

const TONE = 110;
if (!existsSync(join(OUT, 'tone.wav')))
  write(
    Float32Array.from(
      { length: 20 * RATE },
      (_, n) => QUIET * Math.sin((2 * Math.PI * TONE * n) / RATE),
    ),
    'tone.wav',
    { as: [...BOTH, '-c:a', 'pcm_f32le'] },
  );
const address = page(
  'clicks.html',
  `<audio id="song" src="tone.wav" preload="auto"></audio>
<script type="text/plain" id="held">${base64('tone.wav')}</script>
<script>{
  const raw = Uint8Array.from(atob(document.getElementById('held').textContent), (c) => c.charCodeAt(0));
  window.address = URL.createObjectURL(new Blob([raw], { type: 'audio/wav' }));
}</script>`,
);

/** Each starts with the tone playing. They are run in the page. */
const tries = {
  'left alone': () => wait(800),
  'down to a quarter in 0.4 s, set with every picture': async (el) => {
    const from = performance.now();
    for (let q = 0; q < 1; ) {
      q = Math.min(1, Math.max(0, ((await picture()) - from) / 400));
      el.volume = 1 - 0.75 * q;
    }
  },
  'set back to the beginning, five times': async (el) => {
    for (let i = 0; i < 5; i++) {
      el.currentTime = 0;
      await wait(203);
    }
  },
  'silent first, then set back, then up again, five times': async (el) => {
    const go = async (a, b) => {
      const from = performance.now();
      for (let q = 0; q < 1; ) {
        q = Math.min(1, Math.max(0, ((await picture()) - from) / 250));
        el.volume = a + (b - a) * q;
      }
    };
    for (let i = 0; i < 5; i++) {
      await go(1, 0);
      await wait(100);
      el.currentTime = 0;
      await wait(100);
      await go(0, 1);
    }
  },
};
const own = 2 * Math.sin((Math.PI * TONE) / RATE) * QUIET;

await inEach(120, async (browser, name) => {
  if (name === 'WebKit')
    return console.log('  has no Web Audio on Windows, so nothing can be written down');
  for (const [what, how] of Object.entries(tries)) {
    const tab = await browser.newPage();
    try {
      await limit(tab.goto(address), 20, 'opening the page');
      await tab.evaluate(`onPress(async () => {
        const el = new Audio(address);
        await new Promise((r) => el.addEventListener('canplaythrough', r, { once: true }));
        const { ac, take } = await recorder(el);
        await el.play();
        await wait(500);
        const from = ac.currentTime;
        await (${how})(el);
        await wait(100);
        const to = ac.currentTime;
        return { from, to, ...(await take()) };
      })`);
      await tab.click('#press');
      const said = await limit(
        tab.evaluate(() => window.said),
        30,
        'an answer',
      );
      if (said.no) throw new Error(said.no);
      const { first, all } = heard(said);
      const [a, b] = [said.from, said.to].map((t) => Math.round(t * RATE) - first);
      let most = 0;
      for (let n = Math.max(1, a); n < Math.min(b, all.length); n++)
        most = Math.max(most, Math.abs(all[n] - all[n - 1]));
      console.log(
        `  ${what}: the largest jump is ${(most / own).toFixed(1)} times the tone's own, ${((100 * most) / QUIET).toFixed(1)}% of its loudest`,
      );
    } catch (err) {
      console.log(`  ${what}: ${err.message.split('\n')[0]}`);
    } finally {
      await limit(tab.close(), 5, 'closing').catch(() => {});
    }
  }
});
process.exit();
