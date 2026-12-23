import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Asset, createProject, type Occasion, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { loadSet, loadSets, ownSongs, setFor, songsFor, THEMES } from '../src/index.ts';

const sheet = (id: string, more: object = {}) => ({
  format: 0,
  id,
  title: `The ${id} one`,
  license: {
    name: 'CC0-1.0',
    by: 'Somebody Kind',
    from: 'https://example.org/song',
    checked: '2026-12-23',
  },
  sha256: '0'.repeat(64),
  length: 180,
  lastNote: 174,
  doors: [0, 32, 64],
  tempo: 120,
  beats: [0, 0.5, 1],
  lufs: -14,
  peak: -1,
  ...more,
});
const set = (id: string, place: number, more: object = {}) => ({
  format: 0,
  id,
  name: id,
  place,
  looks: [],
  songs: { light: 'one', full: 'two', quiet: 'three' },
  ...more,
});
const sheets = { one: sheet('one', { playful: true }), two: sheet('two'), three: sheet('three') };
const files = {
  'songs/quiet/set.json': set('quiet', 3, { looks: ['remembrance'], occasions: ['memorial'] }),
  'songs/bright/set.json': set('bright', 2, { looks: ['celebration', 'party'] }),
  'songs/warm/set.json': set('warm', 1, { looks: ['family-table'] }),
  ...Object.fromEntries(
    ['warm', 'bright', 'quiet'].flatMap((s) =>
      Object.entries(sheets).map(([name, json]) => [`songs/${s}/${name}.json`, json]),
    ),
  ),
};
const { sets, problems } = loadSets(files);

const box = (occasion: Occasion, theme: Partial<Project['theme']> = {}, assets: Asset[] = []) => {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 1,
    subjects: ['Emma'],
    occasion,
    now: '2026-12-23T21:00:00.000Z',
  });
  return { ...p, assets, theme: { ...p.theme, ...theme } };
};
const theirs = (id: string, more: Partial<Asset> = {}): Asset => ({
  id,
  type: 'audio',
  path: `media/originals/${id}.mp3`,
  dateSource: 'unknown',
  durationSec: 200,
  ...more,
});

describe('the sets of songs', () => {
  it('are read from their folder, in the order of the menu', () => {
    expect(problems).toEqual([]);
    expect(sets.map((s) => s.id)).toEqual(['warm', 'bright', 'quiet']);
    expect(sets[0]?.songs.quiet.id).toBe('three');
  });

  it('say what is wrong in plain words, and only that set is left out', () => {
    const problem = (json: unknown, songs: Record<string, unknown> = sheets) => {
      const loaded = loadSet('warm', json, songs);
      return loaded.ok ? '' : loaded.problem;
    };
    const warm = set('warm', 1);
    expect(problem(undefined)).toMatch(/^The songs in "warm" can't be used/);
    expect(problem(set('cold', 1))).toBe('The songs in "warm" call themselves "cold".');
    expect(problem(warm, { one: sheets.one, two: sheets.two })).toBe(
      'The songs in "warm" ask for "three", and it isn\'t there.',
    );
    const broken = (more: object) => problem(warm, { ...sheets, two: sheet('two', more) });
    expect(broken({ doors: [4, 32] })).toBe(
      'The song "two" can\'t be used: doors: the first door is the beginning, 0.',
    );
    expect(broken({ doors: [0, 32, 20] })).toContain('put the doors in order');
    expect(broken({ doors: [0, 175] })).toContain('the last door comes before the last note');
    expect(broken({ lastNote: 190 })).toContain('after the end of the song');
    expect(broken({ beats: [2, 1] })).toContain('put the beats in order');
    expect(broken({ license: { ...sheets.one.license, name: 'CC BY 4.0' } })).toContain('only CC0');
    expect(broken({ id: 'other' })).toBe('The song "two" calls itself "other".');

    const some = loadSets({ ...files, 'songs/bright/two.json': { format: 7 } });
    expect(some.sets.map((s) => s.id)).toEqual(['warm', 'quiet']);
    expect(some.problems).toHaveLength(1);
  });
});

describe('the music of a box', () => {
  it("is its look's own, until one is chosen by hand", () => {
    expect(setFor(box('graduation'), sets)?.id).toBe('warm');
    expect(setFor(box('graduation', { themeId: 'celebration' }), sets)?.id).toBe('bright');
    // A look nobody chose songs for has the first.
    expect(setFor(box('birthday', { themeId: 'postcards' }), sets)?.id).toBe('warm');
    const chosen = { music: 'quiet' };
    for (const themeId of ['family-table', 'celebration']) {
      expect(setFor(box('graduation', { ...chosen, themeId }), sets)?.id).toBe('quiet');
    }
    // One this app doesn't have.
    expect(setFor(box('graduation', { music: 'jazz' }), sets)?.id).toBe('warm');
  });

  it('is none at all when they want none, and when there are no songs', () => {
    const own = box('birthday', { music: 'none', songs: ['a1'] }, [theirs('a1')]);
    expect(songsFor(own, sets)).toEqual([]);
    expect(setFor(own, sets)).toBeUndefined();
    expect(songsFor(box('birthday'), [])).toEqual([]);
  });

  it('is calm at a memorial, whatever its look', () => {
    const p = box('memorial', { themeId: 'celebration' });
    expect(setFor(p, sets)?.id).toBe('quiet');
    expect(songsFor(p, sets).map((s) => s.id)).toEqual(['quiet/two', 'quiet/three']);
    // Only a playful song there is: better than none.
    const merry = loadSet(
      'bright',
      set('bright', 1, { songs: { light: 'one', full: 'one', quiet: 'one' } }),
      sheets,
    );
    expect(merry.ok && songsFor(p, [merry.set])).toHaveLength(1);
  });

  it('goes to the player with what it needs, and nobody can read who made it', () => {
    const songs = songsFor(box('graduation'), sets);
    expect(songs.map((s) => [s.id, s.suits])).toEqual([
      ['warm/one', ['light']],
      ['warm/two', ['full']],
      ['warm/three', ['quiet']],
    ]);
    expect(JSON.stringify(songs)).not.toMatch(/Somebody|example|The one|CC0/);
  });

  it('ends with the quiet song, also when that opens it as well', () => {
    const two = loadSet(
      'warm',
      set('warm', 1, { songs: { light: 'one', full: 'two', quiet: 'one' } }),
      sheets,
    );
    const songs = two.ok ? songsFor(box('graduation'), [two.set]) : [];
    expect(songs.map((s) => s.id)).toEqual(['warm/two', 'warm/one']);
    expect(songs[1]?.suits).toEqual(['light', 'quiet']);
  });
});

describe("a song of the family's own", () => {
  it('comes after ours, or alone when there are none', () => {
    const p = box('anniversary', { songs: ['a1'] }, [
      theirs('a1', { loud: { lufs: -9, peak: 0, until: 190.5 } }),
    ]);
    expect(songsFor(p, sets).map((s) => s.id)).toEqual([
      'warm/one',
      'warm/two',
      'warm/three',
      'a1',
    ]);
    expect(songsFor(p, [])).toEqual([
      { id: 'a1', length: 190.5, lastNote: 187.5, doors: [0], beats: [], lufs: -9, own: true },
    ]);
  });

  it('is played before it has been measured, and not when nothing is on it', () => {
    const p = box('anniversary', { songs: ['a1', 'a2', 'gone', 'a3'] }, [
      theirs('a1'),
      theirs('a2', { loud: {} }),
      theirs('a3', { durationSec: undefined }),
    ]);
    expect(ownSongs(p)).toMatchObject([{ id: 'a1', length: 200 }]);
  });
});

/** The songs in the repo, when there are any. */
describe('the songs that come with the app', () => {
  const folder = join(import.meta.dirname, '../../../songs');
  const paths = readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((p) =>
    p.replaceAll('\\', '/'),
  );
  const read = (path: string): unknown => JSON.parse(readFileSync(join(folder, path), 'utf8'));
  const built = loadSets(
    Object.fromEntries(paths.filter((p) => p.endsWith('.json')).map((p) => [p, read(p)])),
  );

  it('are whole: every set can be used, and every song is the one that was chosen', () => {
    expect(built.problems).toEqual([]);
    const known = new Set(THEMES.map((t) => t.id));
    for (const { id, looks, songs } of built.sets) {
      for (const look of looks) expect(known, id).toContain(look);
      for (const song of Object.values(songs)) {
        const file = join(folder, id, `${song.id}.m4a`);
        expect(existsSync(file), file).toBe(true);
        expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(song.sha256);
        expect(song.heard, `somebody has to listen to ${id}/${song.id}`).toBeDefined();
      }
    }
  });
});
