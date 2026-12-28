import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Asset, createProject, type Occasion, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { loadSongs, ownSongs, setFor, songsFor, THEMES } from '../src/index.ts';
import { set, sheet, sheetsOf } from './songSets.ts';

const files = sheetsOf(['quiet', 'bright', 'warm']);
const music = loadSongs(files);
const { sets, songs } = music;
const NO_SONGS = { songs: [], sets: [] };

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

describe('the songs and the sets that suggest them', () => {
  it('are read from their folders, in the order of the list', () => {
    expect(music.problems).toEqual([]);
    expect(songs.map((s) => s.key)).toEqual([
      'ours/one',
      'ours/two',
      'ours/three',
      'ours/four',
      'ours/five',
    ]);
    expect(sets.map((s) => s.id)).toEqual(['warm', 'bright', 'quiet']);
    // The same song in two of them is one song.
    expect(sets[0]?.songs.full).toBe(sets[1]?.songs.full);
    expect(sets[1]?.songs.quiet).toMatchObject({ key: 'ours/five', title: 'Last Dance' });
    // One without a place comes after those that have one.
    const more = loadSongs({ ...files, 'songs/ours/ah.json': sheet('ah', { title: 'Ah' }) });
    expect(more.songs.at(-1)?.title).toBe('Ah');
  });

  it('may lie in the folder of a set, too', () => {
    const own = { light: 'one', full: 'ours/two', quiet: 'one' };
    const read = loadSongs({
      'mine/set.json': set('mine', 1, { songs: own }),
      'mine/one.json': sheet('one'),
      'ours/two.json': sheet('two'),
    });
    expect(read.problems).toEqual([]);
    expect(read.sets[0]?.songs).toMatchObject({
      light: { key: 'mine/one' },
      full: { key: 'ours/two' },
    });
  });

  it('say what is wrong in plain words, and only that is left out', () => {
    const problems = (more: Record<string, unknown>) => loadSongs({ ...files, ...more }).problems;
    const ofSet = (json: unknown) => problems({ 'songs/warm/set.json': json });
    expect(ofSet(undefined)[0]).toMatch(/^The songs in "warm" can't be used/);
    expect(ofSet(set('cold', 1))).toEqual(['The songs in "warm" call themselves "cold".']);
    const asks = (full: string) =>
      ofSet(set('warm', 1, { songs: { light: 'ours/one', full, quiet: 'ours/one' } }));
    expect(asks('ours/six')).toEqual([
      'The songs in "warm" ask for "ours/six", and it isn\'t there.',
    ]);
    // By itself a name is one in the set's own folder, and none can lead out of `songs/`.
    expect(asks('two')).toHaveLength(1);
    expect(asks('../ours/two')[0]).toContain('use a name such as "ours/aria"');
    for (const id of ['none', 'picked']) {
      expect(problems({ [`songs/${id}/set.json`]: set(id, 9) })[0]).toContain('use another name');
    }

    const broken = (more: object) => problems({ 'songs/ours/four.json': sheet('four', more) })[0];
    expect(broken({ doors: [4, 32] })).toBe(
      'The song "four" can\'t be used: doors: the first door is the beginning, 0.',
    );
    expect(broken({ doors: [0, 32, 20] })).toContain('put the doors in order');
    expect(broken({ doors: [0, 175] })).toContain('the last door comes before the last note');
    expect(broken({ lastNote: 190 })).toContain('after the end of the song');
    expect(broken({ beats: [2, 1] })).toContain('put the beats in order');
    expect(broken({ license: { ...sheet('four').license, name: 'CC BY 4.0' } })).toContain(
      'only CC0',
    );
    expect(broken({ id: 'other' })).toBe('The song "four" calls itself "other".');

    // Without a song, neither it nor the set that asks for it is there. The others are.
    const some = loadSongs({ ...files, 'songs/ours/four.json': { format: 7 } });
    expect(some.songs).toHaveLength(4);
    expect(some.sets.map((s) => s.id)).toEqual(['warm', 'quiet']);
    expect(some.problems).toHaveLength(2);
  });
});

describe('the music of a box', () => {
  it('is what its look suggests, or what its file names', () => {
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
    expect(songsFor(own, music)).toEqual([]);
    expect(setFor(own, sets)).toBeUndefined();
    expect(songsFor(box('birthday'), NO_SONGS)).toEqual([]);
  });

  it('is calm at a memorial, whatever its look', () => {
    const p = box('memorial', { themeId: 'celebration' });
    expect(setFor(p, sets)?.id).toBe('quiet');
    expect(songsFor(p, music).map((s) => s.id)).toEqual(['ours/two', 'ours/three']);
    // Only a playful song there is: better than none.
    const all = { light: 'ours/one', full: 'ours/one', quiet: 'ours/one' };
    const merrySet = set('quiet', 1, { occasions: ['memorial'], songs: all });
    const merry = loadSongs({ ...files, 'songs/quiet/set.json': merrySet });
    expect(songsFor(p, merry)).toHaveLength(1);
  });

  it('goes to the player with what it needs, and nobody can read who made it', () => {
    const told = songsFor(box('graduation'), music);
    expect(told.map((s) => [s.id, s.suits])).toEqual([
      ['ours/one', ['light']],
      ['ours/two', ['full']],
      ['ours/three', ['quiet']],
    ]);
    const picked = box('graduation', { music: 'picked', songs: ['ours/four'] });
    for (const songs of [told, songsFor(picked, music)]) {
      expect(JSON.stringify(songs)).not.toMatch(/Somebody|example|First Light|Garden|is like|CC0/);
    }
  });

  it('ends with the quiet song, also when that opens it as well', () => {
    const twice = { light: 'ours/one', full: 'ours/two', quiet: 'ours/one' };
    const two = loadSongs({ ...files, 'songs/warm/set.json': set('warm', 1, { songs: twice }) });
    const told = songsFor(box('graduation'), two);
    expect(told.map((s) => s.id)).toEqual(['ours/two', 'ours/one']);
    expect(told[1]?.suits).toEqual(['light', 'quiet']);
  });
});

describe('songs somebody picked', () => {
  const assets = [theirs('a1'), theirs('a2')];
  const picked = (songs: string[], occasion: Occasion = 'graduation', themeId = 'family-table') =>
    songsFor(box(occasion, { music: 'picked', songs, themeId }, assets), music);

  it('are all there is, in their order, ours and theirs mixed, whatever the look', () => {
    const songs = ['ours/five', 'a2', 'ours/one'];
    for (const look of ['family-table', 'party', 'remembrance']) {
      expect(picked(songs, 'graduation', look).map((s) => s.id)).toEqual(songs);
    }
    // At a memorial as well: they know best.
    expect(picked(songs, 'memorial').map((s) => s.id)).toEqual(songs);
    expect(setFor(box('graduation', { music: 'picked', songs }), sets)).toBeUndefined();
    const told = picked(songs);
    expect(told.map((s) => [s.picked, s.own, s.suits])).toEqual([
      [true, undefined, undefined],
      [true, true, undefined],
      [true, undefined, undefined],
    ]);
  });

  it('leave out what this app or this box has none of', () => {
    expect(picked(['ours/later', 'a1', 'gone']).map((s) => s.id)).toEqual(['a1']);
    expect(songsFor(box('birthday', { music: 'picked' }), music)).toEqual([]);
  });

  it('are no songs of the family, when the look suggests again', () => {
    const p = box('graduation', { songs: ['ours/five', 'a1'] }, assets);
    expect(songsFor(p, music).map((s) => s.id)).toEqual([
      'ours/one',
      'ours/two',
      'ours/three',
      'a1',
    ]);
  });
});

describe("a song of the family's own", () => {
  it('comes after ours, or alone when there are none', () => {
    const p = box('anniversary', { songs: ['a1'] }, [
      theirs('a1', { loud: { lufs: -9, peak: 0, until: 190.5 } }),
    ]);
    expect(songsFor(p, music).map((s) => s.id)).toEqual([
      'ours/one',
      'ours/two',
      'ours/three',
      'a1',
    ]);
    expect(songsFor(p, NO_SONGS)).toEqual([
      {
        id: 'a1',
        length: 190.5,
        lastNote: 187.5,
        doors: [0],
        beats: [],
        bars: [],
        lufs: -9,
        own: true,
      },
    ]);
  });

  it('has its beats as soon as they are found', () => {
    const beat = { at: [0.5, 1, 1.5, 2], bars: [0.5] };
    const p = box('anniversary', { songs: ['a1'] }, [theirs('a1', { beat })]);
    expect(ownSongs(p)).toMatchObject([{ id: 'a1', beats: beat.at, bars: beat.bars }]);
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
  const built = loadSongs(
    Object.fromEntries(paths.filter((p) => p.endsWith('.json')).map((p) => [p, read(p)])),
  );

  it('are whole: each can be used, is the one that was brought in, and says what it is like', () => {
    expect(built.problems).toEqual([]);
    for (const song of built.songs) {
      const file = join(folder, `${song.key}.m4a`);
      expect(existsSync(file), file).toBe(true);
      expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(song.sha256);
      expect(song.words, `what ${song.key} is like`).toBeDefined();
    }
    const known = THEMES.map((t) => t.id).sort();
    const looks = built.sets.flatMap((s) => s.looks).sort();
    // Every look suggests songs, and none twice.
    if (built.sets.length) expect(looks).toEqual(known);
  });
});
