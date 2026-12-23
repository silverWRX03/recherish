/**
 * Question 2: how does a song begin again, round after round?
 *
 *   node spikes/keepsake-sound/rounds.mjs [Edge Chrome Firefox WebKit]
 *
 * What the song gives is written down number for number with Web Audio, and each bit of it is looked up in the song
 * itself. So the gap and the place in the song are counted on the sound's own clock (48,000 a second),
 * and how busy the PC is matters little. The recorder gives the speakers silence. WebKit on Windows has no Web Audio,
 * so there is only the first part, where the browser is asked about itself.
 */
import { inEach, limit } from './common.mjs';
import { base64, heard, page, RATE, sounds } from './make.mjs';

const LONG = 20;
const song = sounds(LONG);
const kinds = {
  m4a: ['audio/mp4', `song-${LONG}.m4a`],
  wav: ['audio/wav', `song-${LONG}.wav`],
};
const pages = Object.fromEntries(
  Object.entries(kinds).map(([kind, [type, file]]) => [
    kind,
    page(
      `rounds-${kind}.html`,
      `<audio id="song" src="${file}" preload="auto"></audio>
<script type="text/plain" id="held">${base64(file)}</script>
<script>{
  const raw = Uint8Array.from(atob(document.getElementById('held').textContent), (c) => c.charCodeAt(0));
  window.address = URL.createObjectURL(new Blob([raw], { type: '${type}' }));
}</script>`,
    ),
  ]),
);

sounds(240);
const whole = page(
  'rounds-whole.html',
  '<audio id="song" src="song-240.m4a" preload="auto"></audio>',
);

/** The ways to begin again. Each is run in the page with a recorder on, and says when it asked (on the sound's clock). */
const ways = {
  'set back while it plays': async (el, ac) => {
    await el.play();
    await wait(1500);
    const at = ac.currentTime;
    el.currentTime = 0;
    await wait(1500);
    return { at };
  },
  'loop, over its own end': async (el) => {
    el.loop = true;
    el.currentTime = 18.5;
    await el.play();
    await wait(4000);
    return {};
  },
  'played again when it has ended': async (el) => {
    el.addEventListener('ended', () => el.play(), { once: true });
    el.currentTime = 18.5;
    await el.play();
    await wait(4000);
    return {};
  },
  'set back while stopped, then played': async (el, ac) => {
    await el.play();
    await wait(1000);
    el.pause();
    el.currentTime = 0;
    await wait(1000);
    const at = ac.currentTime;
    await el.play();
    await wait(1500);
    return { at };
  },
  'set to 7.3217 s while stopped, then played': async (el, ac) => {
    el.currentTime = 7.3217;
    await wait(1000);
    const at = ac.currentTime;
    await el.play();
    await wait(1500);
    return { at };
  },
};

/** Where in the song `some` comes from: the best fit within `from`..`to`, or -1 when it is silence or none fits. */
function place(some, from, to) {
  let power = 0;
  for (const v of some) power += v * v;
  if (power < 1e-9) return -1;
  let best = 0;
  let at = -1;
  for (let p = Math.max(0, from); p < Math.min(song.length - some.length, to); p++) {
    let both = 0;
    let own = 0;
    for (let i = 0; i < some.length; i += 2) {
      both += some[i] * song[p + i];
      own += song[p + i] ** 2;
    }
    const fit = both / Math.sqrt((own * power) / 2 || 1);
    if (fit > best) {
      best = fit;
      at = p;
    }
  }
  return best > 0.5 ? at : -1;
}

/** Follows the recording through the song, and lists each unbroken stretch: from where to where, in numbers. */
function stretches(all) {
  const SIZE = 256;
  const found = [];
  let guess = -1;
  for (let n = 0; n + SIZE <= all.length; n += SIZE) {
    const some = all.subarray(n, n + SIZE);
    let p = guess >= 0 ? place(some, guess - 2, guess + 3) : -1;
    if (p < 0) p = place(some, 0, song.length);
    const last = found.at(-1);
    if (p >= 0 && last && Math.abs(p - n - last.lead) <= 2) last.to = n + SIZE;
    else if (p >= 0) found.push({ from: n, to: n + SIZE, lead: p - n });
    guess = p >= 0 ? p + SIZE : -1;
  }
  // A place found once and never again was only a chance likeness.
  const real = found.filter((s) => s.to - s.from >= 4 * SIZE);
  // To the number: how far each reaches while it still is what the song is there.
  const same = (s, n) => {
    let off = 0;
    let power = 0;
    for (let i = n; i < n + 32; i++) {
      off += ((all[i] ?? 0) - (song[i + s.lead] ?? 0)) ** 2;
      power += (song[i + s.lead] ?? 0) ** 2;
    }
    return off < power / 2;
  };
  for (const s of real) {
    while (s.from > 0 && same(s, s.from - 8)) s.from -= 8;
    while (same(s, s.to - 24)) s.to += 8;
  }
  return real;
}

const ms = (n) => ((n / RATE) * 1000).toFixed(1);

await inEach(500, async (browser, name) => {
  // First as a keepsake would: a song of 4 minutes from its file, from far in it back to its beginning. What the
  // browser says about itself: when it is there, and how much of the song is missing a second later.
  const tab = await browser.newPage();
  await tab.goto(whole);
  await tab.evaluate(() =>
    onPress(async () => {
      const song = document.getElementById('song');
      const there = () => new Promise((r) => song.addEventListener('seeked', r, { once: true }));
      const said = [];
      await song.play();
      for (let i = 0; i < 5; i++) {
        song.currentTime = 200;
        await there();
        await wait(1500);
        const from = performance.now();
        song.currentTime = 0;
        await there();
        const seeked = performance.now() - from;
        await wait(1000);
        await picture();
        said.push([seeked, performance.now() - from - song.currentTime * 1000]);
      }
      return said;
    }),
  );
  await tab.click('#press');
  const five = await limit(
    tab.evaluate(() => window.said),
    60,
    'an answer',
  );
  if (five.no) console.log(`  a song of 4 minutes from its file: ${five.no}`);
  else {
    const all = (nth) => five.map((f) => f[nth].toFixed(0)).join(', ');
    console.log(
      `  a song of 4 minutes from its file, back from 200 s, five times: there after ${all(0)} ms; behind by ${all(1)} ms`,
    );
  }
  await limit(tab.close(), 5, 'closing').catch(() => {});
  if (name === 'WebKit') return;
  for (const [kind, address] of Object.entries(pages))
    for (const [way, how] of Object.entries(ways)) {
      const tab = await browser.newPage();
      try {
        await limit(tab.goto(address), 20, 'opening the page');
        await tab.evaluate(`onPress(async () => {
          const el = new Audio(address);
          await new Promise((r) => el.addEventListener('canplaythrough', r, { once: true }));
          const { ac, take } = await recorder(el);
          const said = await (${how})(el, ac);
          return { ...said, ...(await take()) };
        })`);
        await tab.click('#press');
        const said = await limit(
          tab.evaluate(() => window.said),
          30,
          'an answer',
        );
        if (said.no) throw new Error(said.no);
        const { all, first } = heard(said);
        const parts = stretches(all);
        const asked = said.at === undefined ? undefined : said.at * RATE - first;
        const told = parts.map((s) => `${ms(s.from + s.lead)}..${ms(s.to + s.lead)}`).join(' | ');
        console.log(`  ${kind}, ${way}: heard ${told}`);
        const last = parts.at(-1);
        if (asked !== undefined && last)
          console.log(`    ${ms(last.from - asked)} ms after it was asked for`);
        for (let i = 1; i < parts.length; i++) {
          const [a, b] = [parts[i - 1], parts[i]];
          console.log(`    between them ${ms(b.from - a.to)} ms`);
        }
      } catch (err) {
        console.log(`  ${kind}, ${way}: ${err.message.split('\n')[0]}`);
      } finally {
        await limit(tab.close(), 5, 'closing').catch(() => {});
      }
    }
});
process.exit();
