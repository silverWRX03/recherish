/**
 * Question 1: what can a page opened from the disk do with sound?
 *
 *   node spikes/keepsake-sound/folder.mjs [seconds] [Edge Chrome Firefox WebKit]
 *
 * One press, then a song and a voice from two <audio> elements, the song turned down and up again with every
 * picture, a second voice 12 seconds later without another press, and the song against the page's clock for as many
 * seconds as asked (120). Then the song through Web Audio, from a file beside the page and written into the page.
 */
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, inEach, limit, number, OUT } from './common.mjs';
import { base64, heard, page, RATE, sounds } from './make.mjs';

const SECONDS = number(120);
const LONG = 240;
const made = sounds(LONG);
const song = `song-${LONG}.m4a`;
writeFileSync(join(OUT, 'held.js'), `window.held = '${base64(song)}';`);
const kb = (path) => Math.round(statSync(join(OUT, path)).size / 1024);

const unpack = `
document.getElementById('song').src = URL.createObjectURL(
  new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], { type: 'audio/mp4' }));`;
const pages = {
  'a file beside the page': page(
    'beside.html',
    `<audio id="song" src="${song}" preload="auto"></audio><audio id="voice" src="voice.m4a" preload="auto"></audio>`,
  ),
  'a data: address': page(
    'data.html',
    `<audio id="song" src="data:audio/mp4;base64,${base64(song)}" preload="auto"></audio>`,
  ),
  'a blob, from text in the page': page(
    'blob.html',
    `<audio id="song" preload="auto"></audio><script type="text/plain" id="held">${base64(song)}</script>
<script>const text = document.getElementById('held').textContent;${unpack}</script>`,
  ),
  'a blob, from a script beside the page': page(
    'script.html',
    `<audio id="song" preload="auto"></audio><script src="held.js"></script><script>const text = held;${unpack}</script>`,
  ),
};
console.log(
  `A song of ${LONG} s: ${kb(song)} KB as m4a; the page with it as text: ${kb('data.html')} KB`,
);

/** In the page: everything the first part asks. */
async function together(seconds) {
  const [song, voice] = ['song', 'voice'].map((id) => document.getElementById(id));
  const said = {};
  const pressed = performance.now();
  await song.play();
  said.begins = performance.now() - pressed;
  await wait(1000);
  await voice.play();
  await wait(500);
  said.both = [song.currentTime, voice.currentTime];

  // Down to a quarter in 0.4 s and up again in 0.8 s, worked out from the clock for every picture.
  const loud = (t) =>
    t < 0.4 ? 1 - (0.75 * t) / 0.4 : t < 1 ? 0.25 : Math.min(1, 0.25 + (0.75 * (t - 1)) / 0.8);
  const steps = [];
  const from = performance.now();
  let early = 0;
  for (let t = 0; t < 2; ) {
    const now = await picture();
    t = (now - from) / 1000;
    early = Math.max(early, -t * 1000);
    const want = loud(Math.max(0, t));
    song.volume = want;
    steps.push([want, song.volume]);
  }
  said.volume = {
    pictures: steps.length,
    most: Math.max(...steps.slice(1).map((s, i) => Math.abs(s[1] - steps[i][1]))),
    off: Math.max(...steps.map((s) => Math.abs(s[0] - s[1]))),
    early,
  };
  try {
    song.volume = 1.01;
    said.louder = 'allowed';
  } catch (err) {
    said.louder = err.name;
  }
  song.volume = 1;

  // The song against the page's clock, looked at once a second, while its volume goes on being set.
  const looks = [];
  const began = performance.now();
  let next = 0;
  while (performance.now() - began < seconds * 1000) {
    const now = await picture();
    song.volume = 0.9 + 0.1 * Math.sin(now / 500);
    if (now - began < next * 1000) continue;
    looks.push([performance.now(), song.currentTime * 1000]);
    next++;
    if (next === 12) {
      const late = new Audio('voice.m4a');
      said.later = await late.play().then(
        () => 'plays',
        (err) => err.name,
      );
    }
  }
  said.looks = looks;
  return said;
}

/**
 * How the song's lead over the clock changed, in ms. The first three seconds are left to settle. A browser may say
 * the song's place only now and then, so it is the steady change that counts, and any single leap.
 */
function drift(looks) {
  const off = looks.slice(3).map(([now, at]) => at - now);
  const mean = (some) => some.reduce((s, v) => s + v, 0) / some.length;
  const [x, y] = [mean(off.map((_, i) => i)), mean(off)];
  const slope =
    off.reduce((s, v, i) => s + (i - x) * (v - y), 0) /
    off.reduce((s, _, i) => s + (i - x) ** 2, 0);
  const leaps = off.slice(1).map((v, i) => v - off[i]);
  const say = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;
  return `${say(slope * 60)} ms a minute over ${looks.length} s; from ${say(Math.min(...off) - off[0])} to ${say(Math.max(...off) - off[0])}; largest change in a second ${say(leaps.toSorted((a, b) => Math.abs(b) - Math.abs(a))[0])}`;
}

await inEach(SECONDS + 240, async (browser, name) => {
  const press = async (address, what, asked, seconds) => {
    const tab = await browser.newPage();
    const wrong = [];
    tab.on('pageerror', (err) => wrong.push(err.message));
    tab.on('console', (m) => m.type() !== 'log' && wrong.push(m.text()));
    try {
      await limit(tab.goto(address), 30, 'opening the page');
      await tab.evaluate(`onPress(() => (${what})(${JSON.stringify(asked)}))`);
      await tab.click('#press', { timeout: 5000 });
      return { ...(await limit(tab.evaluate('said'), seconds, 'an answer')), wrong };
    } catch (err) {
      return { no: err.message.split('\n')[0], wrong };
    } finally {
      await limit(tab.close(), 10, 'closing').catch(() => {});
    }
  };

  const t = await press(pages['a file beside the page'], together, SECONDS, SECONDS + 40);
  if (t.no) console.log(`  together: ${t.no} ${t.wrong.join(' | ')}`);
  else {
    console.log(
      `  both at once: song at ${t.both[0].toFixed(2)} s, voice at ${t.both[1].toFixed(2)} s`,
    );
    console.log(`  a new voice 12 s later, no press: ${t.later}`);
    const { pictures, most, off, early } = t.volume;
    console.log(
      `  volume: ${pictures} pictures in 2 s, largest step ${most.toFixed(3)}, off by at most ${off.toFixed(4)}; a picture's own time was up to ${early.toFixed(1)} ms before the clock's`,
    );
    console.log(`  volume over 1: ${t.louder}`);
    console.log(`  song against the clock: ${drift(t.looks)}`);
    writeFileSync(join(OUT, `looks-${name}.json`), JSON.stringify(t.looks));
  }

  for (const [kind, address] of Object.entries(pages)) {
    const m = await press(
      address,
      async () => {
        const song = document.getElementById('song');
        const opened = await Promise.race([ready, wait(5000)]);
        if (typeof AudioContext === 'undefined') {
          await song.play();
          await wait(700);
          return { opened, plain: song.currentTime };
        }
        const { take } = await recorder(song);
        await song.play();
        await wait(1500);
        return { opened, ...(await take()) };
      },
      null,
      30,
    );
    if (m.no) console.log(`  ${kind}, through Web Audio: ${m.no}`);
    else if (m.plain !== undefined)
      console.log(`  ${kind}: plays (${m.plain.toFixed(2)} s); this browser has no Web Audio`);
    else {
      const peak = (some) => some.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      const { all } = heard(m);
      const say =
        peak(all) > 0
          ? `peaks at ${db(peak(all)).toFixed(1)} dB, that much of the song itself at ${db(peak(made.subarray(0, 1.5 * RATE))).toFixed(1)}`
          : 'SILENCE';
      console.log(`  ${kind}, through Web Audio: ${say}`);
    }
    if (m.opened) console.log(`    could be played ${m.opened.toFixed(0)} ms after the page began`);
    for (const w of new Set(m.wrong)) console.log(`    the browser says: ${w.slice(0, 200)}`);
  }
});
process.exit();
