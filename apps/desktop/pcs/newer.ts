/** Makes the app here a version newer, to put it over the one before. Only on GitHub's machine: it changes `Cargo.toml`. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (!process.env.CI) throw new Error('only on a machine that is thrown away afterwards');
const file = join(import.meta.dirname, '../../../Cargo.toml');
const before = readFileSync(file, 'utf8');
const after = before.replace(/^version = "(\d+\.\d+\.)(\d+)"$/m, (_, most, last) => {
  return `version = "${most}${Number(last) + 1}"`;
});
if (after === before) throw new Error('Cargo.toml says no version');
writeFileSync(file, after);
