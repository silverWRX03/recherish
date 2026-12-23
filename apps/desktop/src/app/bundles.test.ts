import type { Asset } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { bundled, type Came } from './bundles.ts';

let n = 0;
const folders: string[] = [];
/** A photo with only its file's date: so many minutes after eight in the evening. */
function scan(minutes: number, folder?: string, more: Partial<Asset> = {}): Came {
  const id = `a${n++}`;
  if (folder !== undefined && !folders.includes(folder)) folders.push(folder);
  return {
    asset: {
      id,
      type: 'image',
      path: `media/originals/${id}.jpg`,
      capturedAt: new Date(Date.UTC(2024, 0, 15, 20, minutes)).toISOString(),
      dateSource: 'file_date',
      ...more,
    },
    ...(folder === undefined ? {} : { folder, folderNumber: folders.indexOf(folder) }),
  };
}
const numbers = (came: Came[], box: Asset[] = []) => bundled(came, box).map((a) => a.bundle);

describe('photos with no date that came together', () => {
  it('are those of one folder, whenever their files were made', () => {
    const came = [
      scan(0, 'Grandma'),
      scan(1, 'The lake'),
      scan(3000, 'Grandma'),
      scan(2, 'The lake'),
      scan(9000, 'Grandma'),
    ];
    expect(numbers(came)).toEqual([1, 2, 1, 2, 1]);
  });

  it('are kept apart when two folders have the same name', () => {
    const scans = (folderNumber: number) => ({ ...scan(0), folder: 'Scans', folderNumber });
    expect(numbers([scans(1), scans(2), scans(1), scans(2)])).toEqual([1, 2, 1, 2]);
  });

  it('are those made one after another, when no folder says so', () => {
    const came = [scan(0), scan(200), scan(25), scan(54), scan(85), scan(230)];
    // Twenty-five, then twenty-nine minutes on; then thirty-one, by itself; then half an hour exactly.
    expect(numbers(came)).toEqual([1, 2, 1, 1, undefined, 2]);
  });

  it('are found among those that were alone in their folders', () => {
    const came = [
      scan(0, 'one'),
      scan(5, 'two'),
      scan(6, 'three'),
      scan(7, 'three'),
      scan(300, '4'),
    ];
    expect(numbers(came)).toEqual([2, 2, 1, 1, undefined]);
  });

  it('leaves alone a photo that came alone, one with a date, and a screenshot', () => {
    const came = [
      scan(0, 'Mixed'),
      scan(1, 'Mixed', { dateSource: 'exif' }),
      scan(2, 'Mixed', { dateSource: 'filename' }),
      scan(3, 'Mixed', { look: { sharp: 1, screenshot: true } }),
      scan(4, 'Mixed', { when: { words: '1994', days: { from: '1994-01-01', to: '1994-12-31' } } }),
      scan(5, 'Other', { dateSource: 'unknown', capturedAt: undefined }),
    ];
    expect(numbers(came)).toEqual(Array(6).fill(undefined));
  });

  it('keeps those with no date at all together by their folder', () => {
    const nothing = { dateSource: 'unknown' as const, capturedAt: undefined };
    const came = [scan(0, 'Old', nothing), scan(0, 'Old', nothing), scan(0, undefined, nothing)];
    expect(numbers(came)).toEqual([1, 1, undefined]);
  });

  it('goes on after the highest number in the box', () => {
    const box = [scan(0, 'x', { bundle: 7 }).asset, scan(0, 'x', { bundle: 3 }).asset];
    expect(numbers([scan(0, 'New'), scan(1, 'New')], box)).toEqual([8, 8]);
  });

  it('never puts the name of a folder in the box, and changes nothing else', () => {
    const came = [scan(0, 'Private'), scan(1, 'Private'), scan(2, 'Alone')];
    const assets = bundled(came, []);
    expect(JSON.stringify(assets)).not.toMatch(/Private|Alone/);
    expect(assets.map(({ bundle: _, ...a }) => a)).toEqual(came.map((c) => c.asset));
    expect(assets[2]).toBe(came[2]?.asset);
  });

  it('includes home movies, which wait in the same pile', () => {
    expect(numbers([scan(0, 'Tapes'), scan(1, 'Tapes', { type: 'video' })])).toEqual([1, 1]);
  });
});
