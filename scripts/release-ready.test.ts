import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fieldsOf, problemsIn } from './listing.ts';
import { missing, type Version } from './release-ready.ts';

const ready: Version = {
  number: '1.0.0',
  tag: 'v1.0.0',
  publisher: '{"name":"1234.Recherish"}',
  letter: ['Why I made this.'],
  box: true,
  heard: true,
  words: [],
};

describe('before a version goes out', () => {
  it('has nothing to say when all is there', () => {
    expect(missing(ready)).toEqual([]);
  });

  it.each<[string, Partial<Version>]>([
    ['another number than it is sent off as', { tag: 'v1.0.1' }],
    ['a number the Store turns away', { number: '0.0.2', tag: undefined }],
    ['made-up names', { publisher: '{"name":"Recherish.TryOut"}' }],
    ['no letter', { letter: [] }],
    ['no box to remember it by', { box: false }],
    ['a song nobody has heard', { heard: false }],
    ['words the form would turn away', { words: ['too long'] }],
  ])('names %s', (_, change) => {
    expect(missing({ ...ready, ...change })).toHaveLength(1);
  });
});

describe('the words for the Store', () => {
  const page = readFileSync('apps/desktop/store/listing/words.md', 'utf8').replaceAll('\r\n', '\n');
  const fields = fieldsOf(page);

  it('fit into its form, and sound like us', () => {
    expect(problemsIn(fields, '1.0.0')).toEqual([]);
  });

  it('say what is new from the second version on', () => {
    const none = new Map(fields).set('New in this version', '');
    expect(problemsIn(none, '1.0.0')).toEqual([]);
    expect(problemsIn(none, '1.0.1')).toHaveLength(1);
  });

  it('are turned away when they are too long, too many, or too loud', () => {
    const change = (name: string, words: string) =>
      problemsIn(new Map(fields).set(name, words), '1.0.0');
    expect(change('Short description', 'a'.repeat(271))).toHaveLength(1);
    expect(change('Features', `- ${'a'.repeat(201)}`)).toHaveLength(1);
    expect(change('Search words', '- a\n'.repeat(8))).toHaveLength(1);
    expect(change('Description', 'Stunning keepsakes.')).toHaveLength(1);
    expect(change('Description', 'See https://example.com')).toHaveLength(1);
  });

  it('name pictures that are there to be made, each with words that fit', () => {
    const pictures: { name: string; says: string }[] = JSON.parse(
      readFileSync('apps/desktop/store/listing/pictures.json', 'utf8'),
    );
    expect(pictures.length).toBeGreaterThanOrEqual(4);
    expect(pictures.length).toBeLessThanOrEqual(10);
    for (const { says } of pictures) {
      expect(says.length).toBeLessThanOrEqual(200);
      expect(says).not.toContain('!');
    }
  });
});
