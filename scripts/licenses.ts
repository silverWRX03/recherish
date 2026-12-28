// The licenses of all the free code that goes into Recherish, in one text. They ask to go wherever the code
// goes: it lies beside the program, and "About" shows it. `npm run gen:licenses` writes it, and
// `npm run license-check` fails when it no longer says what is inside.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FILE = fileURLToPath(new URL('../apps/desktop/public/licenses.txt', import.meta.url));

export interface Part {
  name: string;
  version: string;
  license: string;
  texts: string[];
}

export interface Crates {
  packages: {
    id: string;
    name: string;
    version: string;
    license: string | null;
    source: string | null;
    manifest_path: string;
  }[];
  resolve: {
    nodes: { id: string; deps: { pkg: string; dep_kinds: { kind: string | null }[] }[] }[];
  };
}

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .replaceAll('\r', '')
    .replace(/[ \t\f]+$/gm, '')
    .trim();
const kept = (file: string) => read(join(root, 'scripts', 'notices', file));

/** Rust packages that bring no license text of their own: the one from where they are written. */
const BROUGHT: Record<string, string> = {
  'alloc-stdlib': 'rust-alloc-no-stdlib.txt',
  'jsonschema-graph': 'jsonschema.txt',
  'jsonschema-regex': 'jsonschema.txt',
  'jsonschema-value': 'jsonschema.txt',
  selectors: 'mpl-2.0.txt',
  'uuid-simd': 'simd.txt',
  vsimd: 'simd.txt',
  'webview2-com': 'webview2-rs.txt',
  'webview2-com-macros': 'webview2-rs.txt',
  'webview2-com-sys': 'webview2-rs.txt',
};

/** The license texts in a package's folder. Where MIT is one of several to choose from, that one. */
function textsIn(folder: string, license: string): string[] {
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(un)?licen[sc]e|^copying|^copyright|^notice/i.test(f.name))
    .map((f) => f.name)
    .sort();
  const choice = !/\band\b|[()]/i.test(license) && /\bMIT\b/.test(license);
  const mit = choice ? files.filter((f) => /mit/i.test(f)) : [];
  return (mit.length ? mit : files).map((f) => read(join(folder, f)));
}

/** What our own packages use of npm, and what that uses. */
export function fromNpm(): Part[] {
  const parts = new Map<string, Part>();
  const find = (name: string, from: string): string => {
    for (let dir = from; ; dir = dirname(dir)) {
      const at = join(dir, 'node_modules', name);
      if (existsSync(join(at, 'package.json'))) return realpathSync(at);
      if (dirname(dir) === dir) throw new Error(`${name} isn't installed`);
    }
  };
  const uses = (folder: string) => {
    const { dependencies = {} } = JSON.parse(read(join(folder, 'package.json')));
    for (const name of Object.keys(dependencies)) {
      if (!name.startsWith('@recherish/')) add(find(name, folder));
    }
  };
  const add = (folder: string) => {
    if (parts.has(folder)) return;
    const { name, version, license } = JSON.parse(read(join(folder, 'package.json')));
    parts.set(folder, { name, version, license, texts: textsIn(folder, license) });
    uses(folder);
  };
  for (const ours of ['apps', 'packages']) {
    for (const name of readdirSync(join(root, ours))) {
      if (existsSync(join(root, ours, name, 'package.json'))) uses(join(root, ours, name));
    }
  }
  // They put a few lines of their own into every page they build. Vite's file goes on with the licenses of
  // what it is made of itself, which stays here.
  for (const name of ['rolldown', 'vite']) {
    const folder = find(name, root);
    const { version, license } = JSON.parse(read(join(folder, 'package.json')));
    const [text = ''] = textsIn(folder, license);
    const own = text.split('\n# Licenses of bundled dependencies')[0]?.trim() ?? '';
    parts.set(folder, { name, version, license, texts: [own] });
  }
  return [...parts.values()];
}

/** What goes into the program itself, as `cargo metadata` tells it for Windows. */
export function fromRust({ packages, resolve }: Crates): Part[] {
  const nodes = new Map(resolve.nodes.map((n) => [n.id, n]));
  const inside = new Set<string>();
  const add = (id: string) => {
    if (inside.has(id)) return;
    inside.add(id);
    // Not what only builds or tests it.
    for (const { pkg, dep_kinds } of nodes.get(id)?.deps ?? [])
      if (dep_kinds.some((d) => d.kind === null)) add(pkg);
  };
  const program = packages.find((p) => p.name === 'recherish' && !p.source);
  if (!program) throw new Error('the program itself is missing');
  add(program.id);
  const parts = packages
    .filter((p) => inside.has(p.id) && p.source)
    .map(({ name, version, license, manifest_path }) => {
      const own = textsIn(dirname(manifest_path), license ?? '');
      const brought = own.length ? undefined : BROUGHT[name];
      return {
        name,
        version,
        license: license ?? 'UNKNOWN',
        texts: brought ? [kept(brought)] : own,
      };
    });
  return [
    ...parts,
    // No package, and yet in every Rust program, and in every one with Edge in its window.
    {
      name: "Rust's standard library",
      version: '',
      license: 'MIT OR Apache-2.0',
      texts: [kept('rust-library.txt')],
    },
    {
      name: 'WebView2 Loader',
      version: '',
      license: 'BSD-3-Clause',
      texts: [kept('webview2-loader.txt')],
    },
    // The numbers of the model that hears the beat of a song.
    {
      name: 'Beat This! (small0)',
      version: '',
      license: 'MIT',
      texts: [read(join(root, 'crates/beats/model/LICENSE'))],
    },
  ];
}

const named = (p: Part) => `${p.name}${p.version && ` ${p.version}`}`;
const line = '='.repeat(72);

/** Everything in one text, each license once, under the names of all it is for. */
export function inOneText(parts: Part[]): string {
  const without = parts.filter((p) => !p.texts.some((t) => t.length > 200)).map(named);
  if (without.length) throw new Error(`no license text for: ${without.join(', ')}`);
  const sorted = [...parts].sort((a, b) => (named(a) < named(b) ? -1 : 1));
  const byText = new Map<string, string[]>();
  for (const part of sorted) {
    const text = part.texts.join('\n\n');
    byText.set(text, [...(byText.get(text) ?? []), named(part)]);
  }
  return `${[
    `Recherish is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option)
any later version. It is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. The license itself is
at the end of this text.

Its source code: https://github.com/silverWRX03/recherish

A keepsake you make is yours, and free of that license. The exact words are
at the end as well.

Recherish is built with the free code of many other people. Below is each
part, and then its license. The source code of each is at https://crates.io
or https://www.npmjs.com under its name and version. FFmpeg lies beside
Recherish as a program of its own; its notice is README.txt in the folder
"ffmpeg".`,
    sorted.map((p) => `${named(p)} (${p.license})`).join('\n'),
    ...[...byText].map(([text, names]) => `${names.join(', ')}\n\n${text}`),
    `Recherish: keepsakes\n\n${read(join(root, 'LICENSE-KEEPSAKES.md'))}`,
    `Recherish\n\n${read(join(root, 'LICENSE'))}`,
  ].join(`\n\n${line}\n\n`)}\n`;
}

/** The parts a text names, as they stand in its list: "react 19.3.1". */
export function partsNamed(text: string): Set<string> {
  const [, list = ''] = text.split(`\n${line}\n`);
  return new Set(
    list
      .split('\n')
      .filter(Boolean)
      .map((l) => l.replace(/ \([^()]*(?:\([^()]*\)[^()]*)*\)$/, '')),
  );
}
