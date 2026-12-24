/**
 * Brings a new song in. `docs/music.md` says when and how; nothing is ever downloaded here.
 *
 *   node scripts/songs/new.ts "<sound file>" --set warm --id first-light --title "First Light"
 *     --by "<who made it>" --from "<the page that says CC0>" [--playful]
 */
import { parseArgs } from 'node:util';
import { makeSong, toHear } from './make.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    set: { type: 'string' },
    id: { type: 'string' },
    title: { type: 'string' },
    by: { type: 'string' },
    from: { type: 'string' },
    playful: { type: 'boolean', default: false },
  },
});
const { set, id, title, by, from, playful } = values;
const [source] = positionals;
if (!source || !set || !id || !title || !by || !from) {
  console.error('Needed: the sound file, --set, --id, --title, --by and --from (docs/music.md).');
  process.exit(1);
}
const checked = new Date().toISOString().slice(0, 10);
const sheet = makeSong(source, { set, id, title, by, from, checked, playful });
const folder = toHear(set, id);
console.log(`${title}: ${sheet.length} s, ${sheet.tempo} beats a minute, ${sheet.lufs} LUFS.`);
console.log(
  `Last note at ${sheet.lastNote} s. Doors that may be right: ${sheet.doors.length - 1}.`,
);
console.log(`Listen to what is in ${folder}, then run:`);
console.log(`  node scripts/songs/heard.ts ${set}/${id} --without <numbers of the wrong doors>`);
