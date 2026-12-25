/** Boxes from every version that people got (`fixtures/boxes`): each still opens, with everything in it. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseProject } from '../src/index.ts';

const folder = new URL('../../../fixtures/boxes/', import.meta.url);
const files = readdirSync(folder).filter((name) => name.endsWith('.json'));

it('there is at least the first one', () => {
  expect(files).toContain('0.0.1.json');
});

it.each(files)('%s still opens', (name) => {
  const box: unknown = JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
  const read = parseProject(box);
  expect(read.ok ? [] : read.problems).toEqual([]);
  expect(read.ok && read.project).toEqual(box);
});
