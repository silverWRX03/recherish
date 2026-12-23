import { localTime } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { whenFilmed } from './dates.ts';
import { describe as describeMovie, playableNow, type ReadAt, readMovie } from './movieFile.ts';

// ---- An MP4's boxes, built in code ----------------------------------------------------------------

const MAC_EPOCH = 2_082_844_800;

function u32(v: number): number[] {
  return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
}
function u64(v: number): number[] {
  return [...u32(Math.floor(v / 2 ** 32)), ...u32(v >>> 0)];
}
function ascii(s: string): number[] {
  return [...s].map((c) => c.charCodeAt(0));
}
function box(type: string, ...parts: number[][]): number[] {
  const body = parts.flat();
  return [...u32(8 + body.length), ...ascii(type), ...body];
}

function mvhd(created: number, scale: number, length: number, version: 0 | 1 = 0): number[] {
  const times =
    version === 1
      ? [...u64(created), ...u64(created), ...u32(scale), ...u64(length)]
      : [...u32(created), ...u32(created), ...u32(scale), ...u32(length)];
  return box('mvhd', [version, 0, 0, 0], times, new Array(80).fill(0));
}

function track(kind: 'vide' | 'soun', coding: string): number[] {
  const hdlr = box('hdlr', [0, 0, 0, 0], u32(0), ascii(kind), new Array(12).fill(0), [0]);
  const entry = box(coding, new Array(70).fill(0));
  const stsd = box('stsd', [0, 0, 0, 0], u32(1), entry);
  const stbl = box('stbl', stsd);
  const minf = box('minf', stbl);
  return box('trak', box('tkhd', new Array(84).fill(0)), box('mdia', hdlr, minf));
}

const filmed = Date.UTC(2014, 8, 2, 8, 15) / 1000 + MAC_EPOCH;

function moov(...tracks: number[][]): Uint8Array {
  return Uint8Array.from(box('moov', mvhd(filmed, 600, 600 * 42.5), ...tracks));
}

/** A reader over bytes in memory, which notes every part it was asked for. */
function reader(data: Uint8Array): { read: ReadAt; asked: [number, number][] } {
  const asked: [number, number][] = [];
  return {
    asked,
    read: async (start, end) => {
      asked.push([start, end]);
      return data.slice(start, end);
    },
  };
}

// ---- Tests -----------------------------------------------------------------------------------------

describe('what a movie says about itself', () => {
  const inside = (m: Uint8Array) => describeMovie(m.subarray(8));

  it('reads when it was filmed, how long it is, and how it is coded', () => {
    const record = inside(moov(track('vide', 'avc1'), track('soun', 'mp4a')));
    expect(record.filmedAt?.toISOString()).toBe('2014-09-02T08:15:00.000Z');
    expect(record.durationSec).toBe(42.5);
    expect(record.video).toEqual(['avc1']);
    expect(record.audio).toEqual(['mp4a']);
    expect(playableNow(record)).toBe(true);
  });

  it('reads the long form of the header too', () => {
    const m = Uint8Array.from(
      box('moov', mvhd(filmed, 90_000, 90_000 * 7, 1), track('vide', 'avc3')),
    );
    const record = inside(m);
    expect(record.filmedAt?.toISOString()).toBe('2014-09-02T08:15:00.000Z');
    expect(record.durationSec).toBe(7);
    expect(playableNow(record)).toBe(true);
  });

  it('can be played now only as H.264 pictures, with AAC sound or none', () => {
    expect(playableNow(inside(moov(track('vide', 'avc1'))))).toBe(true);
    // Newer iPhones, and other kinds of picture or sound, wait for Phase 2's working copies.
    expect(playableNow(inside(moov(track('vide', 'hvc1'), track('soun', 'mp4a'))))).toBe(false);
    expect(playableNow(inside(moov(track('vide', 'avc1'), track('soun', 'sowt'))))).toBe(false);
    expect(playableNow(inside(moov(track('soun', 'mp4a'))))).toBe(false);
  });

  it('drops a date from a camera whose clock was never set', () => {
    const first = (year: number) => Date.UTC(year, 0, 1, 0, 3, 20) / 1000 + MAC_EPOCH;
    const never = [0, 1000, MAC_EPOCH, MAC_EPOCH + 86_400 * 365 * 5, first(1980), first(2000)];
    for (const created of never) {
      const m = Uint8Array.from(box('moov', mvhd(created, 600, 6000), track('vide', 'avc1')));
      expect(inside(m).filmedAt, `created ${created}`).toBeUndefined();
    }
    const tomorrowAndMore = Date.now() / 1000 + MAC_EPOCH + 86_400 * 3;
    const m = Uint8Array.from(box('moov', mvhd(tomorrowAndMore, 600, 6000), track('vide', 'avc1')));
    expect(inside(m).filmedAt).toBeUndefined();
  });

  it('finds the description after the pictures, reading only the small parts', async () => {
    const ftyp = box('ftyp', ascii('isom'), u32(0), ascii('isomavc1'));
    // A large picture box, written in the long form a camera uses past 4 GB.
    const pictures = 50_000;
    const mdat = [
      ...u32(1),
      ...ascii('mdat'),
      ...u64(16 + pictures),
      ...new Array(pictures).fill(7),
    ];
    const description = Array.from(moov(track('vide', 'avc1'), track('soun', 'mp4a')));
    const file = Uint8Array.from([...ftyp, ...mdat, ...description]);
    const { read, asked } = reader(file);
    const record = await readMovie(read, file.length);
    expect(record?.durationSec).toBe(42.5);
    expect(record && playableNow(record)).toBe(true);
    const read_ = asked.reduce((n, [a, b]) => n + (b - a), 0);
    expect(read_).toBeLessThan(description.length + 100);
  });

  it('says nothing for a file that is not a movie, or is cut short', async () => {
    const junk = Uint8Array.from({ length: 4000 }, (_, i) => (i * 37) % 256);
    expect(await readMovie(reader(junk).read, junk.length)).toBeNull();
    const whole = moov(track('vide', 'avc1'));
    const cut = whole.slice(0, whole.length - 30);
    expect(await readMovie(reader(cut).read, cut.length)).toBeNull();
  });
});

describe('when a movie was filmed', () => {
  const at = new Date('2014-09-02T08:15:00.000Z');

  it('takes the movie’s own record first, then its name, then the file’s date', () => {
    const named = new File([], 'VID_20130704_101500.mp4', { lastModified: Date.UTC(2020, 0, 1) });
    expect(whenFilmed(at, named)).toEqual({ capturedAt: localTime(at), dateSource: 'exif' });
    expect(whenFilmed(undefined, named).dateSource).toBe('filename');
    expect(whenFilmed(undefined, named).capturedAt?.slice(0, 10)).toBe('2013-07-04');
    const plain = new File([], 'birthday.mp4', { lastModified: Date.UTC(2020, 0, 1) });
    expect(whenFilmed(undefined, plain)).toEqual({
      capturedAt: localTime(new Date(Date.UTC(2020, 0, 1))),
      dateSource: 'file_date',
    });
    const nothing = new File([], 'birthday.mp4', { lastModified: 0 });
    expect(whenFilmed(undefined, nothing)).toEqual({ dateSource: 'unknown' });
  });
});
