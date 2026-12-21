// Fails if any installed package has a license that isn't GPLv3-compatible (AGENTS.md invariant 6).
// Reads every package.json under node_modules, including nested ones.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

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

/** Accepts "MIT", "(MIT OR Apache-2.0)", "MIT AND BSD-3-Clause". */
function allowed(expr: string): boolean {
  const clean = expr.replace(/[()]/g, ' ').trim();
  return clean
    .split(/\s+OR\s+/i)
    .some((alt) =>
      alt.split(/\s+AND\s+/i).every((id) => ALLOWED.has(id.trim().replace(/\+$/, ''))),
    );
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

const bad = [...seen].filter(([id, lic]) => !allowed(lic) && !REVIEWED[id.replace(/@[^@]*$/, '')]);
if (bad.length) {
  console.error('Licenses that are not GPLv3-compatible (or not recognised):');
  for (const [id, lic] of bad) console.error(`  ${id}: ${lic}`);
  process.exit(1);
}
console.log(`license check: ${seen.size} packages, all GPLv3-compatible`);
