import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { FILE, fromNpm, inOneText, type Part, partsNamed } from './licenses.ts';

const part = (name: string, text = `${name}: `.padEnd(400, 'free to use. ')): Part => ({
  name,
  version: '1.2.3',
  license: '(MIT OR Apache-2.0) AND Unicode-3.0',
  texts: [text],
});

test('what goes along with the app names every npm package our own packages use', () => {
  const told = partsNamed(readFileSync(FILE, 'utf8').replaceAll('\r', ''));
  const used = fromNpm().map((p) => `${p.name} ${p.version}`);
  // Zod is one the app itself never asks for: only the packages it is made of do.
  for (const name of ['react', 'react-dom', 'zod', 'zustand', 'vite'])
    expect(used.some((u) => u.startsWith(`${name} `))).toBe(true);
  expect(used.filter((u) => !told.has(u))).toEqual([]);
});

test('each part is named, and the same words stand there once', () => {
  const same = 'the very same words '.repeat(20).trim();
  const text = inOneText([part('b', same), part('a', same), part('@c/d')]);
  expect([...partsNamed(text)]).toEqual(['@c/d 1.2.3', 'a 1.2.3', 'b 1.2.3']);
  expect(text).toContain('\na 1.2.3, b 1.2.3\n\nthe very same words');
  expect(text.split(same)).toHaveLength(2);
});

test('one that has no license text is not passed over', () => {
  expect(() => inOneText([part('a'), part('b', ''), { ...part('c'), texts: [] }])).toThrow(
    'no license text for: b 1.2.3, c 1.2.3',
  );
});
