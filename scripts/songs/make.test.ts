import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadSongs } from '../../packages/themes/src/songs.ts';
import { set } from '../../packages/themes/test/songSets.ts';
import { RATE } from './listen.ts';
import { heard, makeSong, readSheet, toHear } from './make.ts';
import { ffmpeg, hasFFmpeg, loudness, read, wav, write } from './sound.ts';
import { howMuch, madeUpSong } from './standIn.ts';

describe.skipIf(!hasFFmpeg())('bringing a song in', { timeout: 120_000 }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'songs-'));
  const songs = join(temp, 'songs');
  const how = { tempo: 104, inBar: 4, bars: 8, tunes: 4, drums: true, strays: 0.004, slows: 1 };
  const song = madeUpSong(5, { ...how, inBar: 4 }, RATE);
  const about = {
    set: 'warm',
    id: 'first-light',
    title: 'First Light',
    words: 'Slow, calm piano',
    by: 'Somebody Kind',
    from: 'https://example.org/first-light',
    checked: '2026-12-23',
  };
  beforeAll(() => {
    // As songs come: another rate, a name in it.
    const source = join(temp, 'source.wav');
    ffmpeg(
      ['-i', 'pipe:0', '-ar', '44100', '-metadata', 'artist=Somebody Kind', source],
      wav(song.sound, RATE),
    );
    makeSong(source, about, songs);
  }, 120_000);
  afterAll(() => rmSync(temp, { recursive: true, force: true }));

  it('writes a sheet that fits the small song, and can be used', () => {
    const sheet = readSheet('warm', 'first-light', songs);
    expect(sheet.length).toBeCloseTo(song.length, 1);
    expect(Math.abs(sheet.lastNote - song.lastNote)).toBeLessThan(0.03);
    expect(Math.abs(sheet.tempo - 104)).toBeLessThan(1);
    for (const door of song.doors) {
      expect(
        sheet.doors.some((d) => Math.abs(d - door) < 0.05),
        `a door at ${door}`,
      ).toBe(true);
    }
    expect(sheet.heard).toBeUndefined();
    const songJson = JSON.parse(readFileSync(join(songs, 'warm', 'first-light.json'), 'utf8'));
    const one = { songs: { light: 'first-light', full: 'first-light', quiet: 'first-light' } };
    const { sets, problems, ...read } = loadSongs({
      'warm/set.json': set('warm', 1, one),
      'warm/first-light.json': songJson,
    });
    expect(problems).toEqual([]);
    expect(sets).toHaveLength(1);
    expect(read.songs).toMatchObject([{ key: 'warm/first-light', words: 'Slow, calm piano' }]);
  });

  it('leaves nothing in the song of what its file said of itself', () => {
    const file = readFileSync(join(songs, 'warm', 'first-light.m4a'));
    expect(file.includes('Somebody Kind')).toBe(false);
    expect(file.length).toBeLessThan(song.length * 25_000);
  });

  it('measures how loud it is: a tone of 1000 at -20 dB is -20 LUFS', () => {
    const tone = Float32Array.from(
      { length: 48000 * 5 },
      (_, i) => 0.1 * Math.sin((2 * Math.PI * 1000 * i) / 48000),
    );
    const file = join(temp, 'tone.wav');
    ffmpeg(['-i', 'pipe:0', '-af', 'pan=stereo|c0=c0|c1=c0', file], wav(tone, 48000));
    expect(loudness(file).lufs).toBeCloseTo(-20, 0);
    expect(loudness(file).peak).toBeCloseTo(-20, 0);
    write(new Float32Array(48000), 48000, file);
    expect(loudness(file).peak).toBeLessThan(-80);
  });

  it('makes a short sound of every door, of the last note and of the beats', () => {
    const sheet = readSheet('warm', 'first-light', songs);
    const folder = toHear('warm', 'first-light', songs, join(temp, 'to hear'));
    const names = readdirSync(folder);
    expect(names).toHaveLength(sheet.doors.length + 1);
    expect(names).toEqual(expect.arrayContaining(['beats.m4a', 'last note.m4a']));
    expect(names[1]).toMatch(/^door 01 at 0m\d\ds\.m4a$/);
    // Up to the door, a breath in which nothing is heard, and from the door on.
    const first = sheet.doors[1] as number;
    const door = read(join(folder, names[1] as string), RATE);
    const leaves = Math.min(6, first);
    expect(door.length / RATE).toBeCloseTo(leaves + 1.2 + 7.4, 0);
    const loud = (from: number, to: number) =>
      Math.max(...door.slice(from * RATE, to * RATE).map(Math.abs));
    expect(loud(leaves + 0.1, leaves + 1.1)).toBeLessThan(0.01);
    expect(loud(leaves + 1.5, leaves + 2.5)).toBeGreaterThan(0.1);
    // The tick falls ten seconds in, on the last note.
    const last = read(join(folder, 'last note.m4a'), RATE);
    const ticks = (at: number) => howMuch(1800, last.slice(at * RATE, (at + 0.02) * RATE), RATE);
    expect(ticks(10)).toBeGreaterThan(ticks(9.5) * 4);
  });

  it('takes down what somebody heard', () => {
    const before = readSheet('warm', 'first-light', songs);
    const beat = before.beats[70] as number;
    const verdict = { without: [1], more: [beat + 0.2], day: '2026-12-24' };
    const after = heard('warm', 'first-light', verdict, songs);
    expect(after.heard).toBe('2026-12-24');
    expect(after.doors).not.toContain(before.doors[1]);
    // What was typed by ear goes to the beat it was meant for.
    expect(after.doors).toContain(beat);
    expect(after.doors[0]).toBe(0);
    expect(readSheet('warm', 'first-light', songs)).toEqual(after);
    expect(() => heard('warm', 'first-light', { without: [40], day: '2026-12-24' }, songs)).toThrow(
      'There is no door 40.',
    );
    expect(() =>
      heard('warm', 'first-light', { without: [0], day: '2026-12-24' }, songs),
    ).toThrow();
    writeFileSync(join(songs, 'warm', 'broken.json'), '{}');
    expect(() => readSheet('warm', 'broken', songs)).toThrow(/can't be used/);
  });
});
