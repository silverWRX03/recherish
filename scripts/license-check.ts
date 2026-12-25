// Fails if anything Recherish is built with has a license that isn't GPLv3-compatible (AGENTS.md
// invariant 6): every package.json under node_modules, nested ones too, and every Rust library that
// goes into the Windows app, and what our FFmpeg is made of. And if the text with everybody's licenses, which
// goes along with the app, isn't what `licenses.ts` gathers now; with `--write` it is written afresh instead.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Crates, FILE, fromNpm, fromRust, inOneText, partsNamed } from './licenses.ts';

const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  '0BSD',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  'MPL-2.0',
  'LGPL-2.1-or-later',
  'LGPL-3.0',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'GPL-3.0',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'Python-2.0',
  'Zlib',
  // Rust's tables of letters; the FSF lists the Unicode license as GPLv3-compatible.
  'Unicode-3.0',
  // Data only (browser support tables); the FSF lists CC BY 4.0 as GPLv3-compatible.
  'CC-BY-4.0',
  // Fonts.
  'OFL-1.1',
]);

/** Packages reviewed by hand. Keep this list short and explain each entry. */
const REVIEWED: Record<string, string> = {};

const root = new URL('../node_modules/', import.meta.url);

function licenseOf(pkg: Record<string, unknown>): string {
  const l = pkg.license ?? pkg.licenses;
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map((x) => (typeof x === 'string' ? x : x?.type)).join(' OR ');
  if (l && typeof l === 'object' && 'type' in l) return String((l as { type: unknown }).type);
  return 'UNKNOWN';
}

/** Reads "MIT", "(MIT OR Apache-2.0) AND Unicode-3.0", and the older "MIT/Apache-2.0". */
function allowed(expr: string): boolean {
  const words = expr.replaceAll('/', ' OR ').match(/[()]|[^\s()]+/g) ?? [];
  const either = (): boolean => {
    let ok = both();
    while (words[0]?.toUpperCase() === 'OR') {
      words.shift();
      ok = both() || ok;
    }
    return ok;
  };
  const both = (): boolean => {
    let ok = one();
    while (words[0]?.toUpperCase() === 'AND') {
      words.shift();
      ok = one() && ok;
    }
    return ok;
  };
  const one = (): boolean => {
    const word = words.shift() ?? '';
    if (word !== '(') return ALLOWED.has(word.replace(/\+$/, ''));
    const ok = either();
    return words.shift() === ')' && ok;
  };
  return either() && words.length === 0;
}

const seen = new Map<string, string>();
function walk(dir: string, depth = 0): void {
  if (depth > 12) return;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    if (name.startsWith('@')) {
      walk(full, depth);
      continue;
    }
    try {
      if (!statSync(full).isDirectory()) continue;
    } catch {
      continue;
    }
    try {
      const pkg = JSON.parse(readFileSync(join(full, 'package.json'), 'utf8')) as Record<
        string,
        unknown
      >;
      if (typeof pkg.name === 'string' && !pkg.private) {
        seen.set(`${pkg.name}@${String(pkg.version)}`, licenseOf(pkg));
      }
    } catch {
      // Not a package folder.
    }
    walk(join(full, 'node_modules'), depth + 1);
  }
}

walk(root.pathname.replace(/^\/([A-Za-z]:)/, '$1'));

const rust = JSON.parse(
  execFileSync(
    'cargo',
    ['metadata', '--format-version=1', '--locked', '--filter-platform=x86_64-pc-windows-msvc'],
    {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  ),
) as Crates;
for (const { name, version, license } of rust.packages) {
  seen.set(`${name} (Rust)@${version}`, license ?? 'UNKNOWN');
}

// Beside FFmpeg, which is a program of its own: these two may go with GPLv3 but are rarely met elsewhere.
const HELPER = new Set([...ALLOWED, 'GPL-2.0-or-later', 'WTFPL']);
const made = readFileSync(new URL('../ffmpeg/sources.txt', import.meta.url), 'utf8');
for (const line of made.split('\n').filter((l) => l && !l.startsWith('#'))) {
  const [name, version, license = 'UNKNOWN'] = line.split(' ');
  // Known and fine here is as good as MIT to the check below.
  seen.set(`${name} (FFmpeg)@${version}`, HELPER.has(license) ? 'MIT' : license);
}

const bad = [...seen].filter(([id, lic]) => !allowed(lic) && !REVIEWED[id.replace(/@[^@]*$/, '')]);
if (bad.length) {
  console.error('Licenses that are not GPLv3-compatible (or not recognised):');
  for (const [id, lic] of bad) console.error(`  ${id}: ${lic}`);
  process.exit(1);
}
console.log(`license check: ${seen.size} packages, all GPLv3-compatible`);

const now = inOneText([...fromNpm(), ...fromRust(rust)]);
if (process.argv.includes('--write')) writeFileSync(FILE, now);
const kept = readFileSync(FILE, 'utf8').replaceAll('\r', '');
const [inside, told] = [partsNamed(now), partsNamed(kept)];
if (now !== kept) {
  console.error('The licenses that go along with the app are out of date: npm run gen:licenses');
  for (const name of inside) if (!told.has(name)) console.error(`  missing: ${name}`);
  for (const name of told) if (!inside.has(name)) console.error(`  not inside any more: ${name}`);
  process.exit(1);
}
console.log(`license texts: ${told.size} parts, each with its own`);
