/**
 * Why did the first go of this experiment hang in Edge, without a word?
 *
 *   node spikes/keepsake-sound/hang.mjs [Edge Chrome Firefox WebKit]
 *
 * It turned the song down with `1 - 0.8 * q`, where q is how far the way down has gone, and only the end of q was
 * held to 1. The moment a browser gives with a picture is the picture's own, and may lie before the moment the page
 * asked for it: then q is below 0, the volume over 1, and the browser refuses it. The loop broke, and the page waited
 * for it for ever. Here the same is done ten times over, and what the browser said is written down.
 */
import { inEach, limit } from './common.mjs';
import { page, sounds } from './make.mjs';

sounds(240);
const address = page(
  'hang.html',
  '<audio id="song" src="song-240.m4a" preload="auto"></audio><audio id="voice" src="voice.m4a" preload="auto"></audio>',
);

await inEach(60, async (browser) => {
  const tab = await browser.newPage();
  await limit(tab.goto(address), 20, 'opening the page');
  await tab.evaluate(() =>
    onPress(async () => {
      const [song, voice] = ['song', 'voice'].map((id) => document.getElementById(id));
      await song.play();
      const said = { early: 0, most: 0, refused: '' };
      for (let i = 0; i < 10; i++) {
        voice.currentTime = 0;
        await voice.play();
        const from = performance.now();
        const before = from - (await picture());
        if (before > 0) said.early++;
        said.most = Math.max(said.most, before);
        try {
          song.volume = 1 - 0.8 * Math.min(1, -before / 400);
        } catch (err) {
          said.refused = err.message;
        }
        await wait(300);
      }
      return said;
    }),
  );
  await tab.click('#press');
  const { early, most, refused, no } = await limit(
    tab.evaluate(() => window.said),
    30,
    'an answer',
  );
  if (no) throw new Error(no);
  console.log(
    `  the first picture came with a moment before the page's own in ${early} of 10, by ${most.toFixed(1)} ms at most`,
  );
  if (refused) console.log(`  the browser says: ${refused}`);
});
process.exit();
