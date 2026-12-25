/**
 * Writes down what somebody heard who listened to a new song (`new.ts`). Until this was run for every song, the
 * check before a release fails (`all-heard.ts`): no song goes out that nobody listened to.
 *
 *   node scripts/songs/heard.ts ours/first-light [--without 2,5] [--more 64.2,128] [--last-note 171.4]
 */
import { parseArgs } from 'node:util';
import { heard, toHear } from './make.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    without: { type: 'string', default: '' },
    more: { type: 'string', default: '' },
    'last-note': { type: 'string' },
  },
});
const [set, id] = positionals[0]?.split('/') ?? [];
const numbers = (text: string) =>
  text
    .split(',')
    .filter((n) => n.trim())
    .map(Number);
if (!set || !id) {
  console.error('Needed: the song, such as ours/first-light.');
  process.exit(1);
}
const last = values['last-note'];
const sheet = heard(set, id, {
  without: numbers(values.without),
  more: numbers(values.more),
  lastNote: last === undefined ? undefined : Number(last),
  day: new Date().toISOString().slice(0, 10),
});
console.log(
  `${sheet.title} has ${sheet.doors.length - 1} doors: ${sheet.doors.slice(1).join(', ')}.`,
);
if (values.more || last) console.log(`What changed is in ${toHear(set, id)}, to listen to again.`);
