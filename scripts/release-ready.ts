/**
 * What is still missing before this version may go out (docs/release.md):
 *
 *   node scripts/release-ready.ts           names it, whatever it is
 *   node scripts/release-ready.ts v1.0.0    the same, and stops the release when anything is
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LETTER } from '../apps/desktop/src/ui/letter.ts';
import { fieldsOf, problemsIn } from './listing.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');

export interface Version {
  /** As Cargo.toml says it. */
  number: string;
  /** What it was called when somebody sent it off: `v1.0.0`. */
  tag?: string | undefined;
  /** Whose package it is (`identity.json`). */
  publisher: string;
  letter: readonly string[];
  /** Is there a box from this version in `fixtures/boxes`? */
  box: boolean;
  /** Has somebody listened to every song? */
  heard: boolean;
  /** What is wrong with the words for its page in the Store. */
  words: string[];
}

export function missing(v: Version): string[] {
  const all: string[] = [];
  if (v.tag && v.tag !== `v${v.number}`)
    all.push(`It is sent off as ${v.tag}, but Cargo.toml says ${v.number}.`);
  if (v.number.startsWith('0.'))
    all.push(`The Store takes no ${v.number}: the first version is 1.0.0 (Cargo.toml).`);
  if (/try-?out/i.test(v.publisher))
    all.push('Whose app it is: apps/desktop/store/identity.json still holds made-up names.');
  if (!v.letter.length) all.push('The letter in "About", which only the owner writes.');
  if (!v.heard) all.push('Somebody who listens to every song (scripts/songs/all-heard.ts).');
  if (!v.box)
    all.push(`A box from this version, fixtures/boxes/${v.number}.json: later ones must open it.`);
  return [...all, ...v.words];
}

function thisVersion(tag?: string): Version {
  const number = /^version = "(.+)"$/m.exec(read('Cargo.toml'))?.[1];
  if (!number) throw new Error('Cargo.toml says no version');
  const heard = spawnSync(process.execPath, [join(root, 'scripts/songs/all-heard.ts')], {
    windowsHide: true,
  });
  return {
    number,
    tag,
    publisher: read('apps/desktop/store/identity.json'),
    letter: LETTER,
    box: existsSync(join(root, `fixtures/boxes/${number}.json`)),
    heard: heard.status === 0,
    words: problemsIn(fieldsOf(read('apps/desktop/store/listing/words.md')), number),
  };
}

if (import.meta.main) {
  const tag = process.argv[2] || undefined;
  const all = missing(thisVersion(tag));
  for (const what of all) console.log(`- ${what}`);
  console.log(all.length ? `Still missing: ${all.length}.` : 'Nothing is missing.');
  if (tag && all.length) process.exit(1);
}
