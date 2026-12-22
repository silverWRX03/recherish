import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { whenTaken } from './dates.ts';
import { isScan, isScreenshot, type Written } from './tells.ts';

/** The same lists the Rust side is tested with (`crates/indexer/src/tells.rs` and `dates.rs`). */
const shared: {
  pictures: (Written & {
    name: string;
    size: [number, number];
    unasked?: boolean;
    screenshot: boolean;
  })[];
  makers: (Written & { scan: boolean })[];
  dates: {
    name: string;
    scanned: boolean;
    taken: string | null;
    modified: string;
    source: string;
    day: string;
  }[];
} = JSON.parse(
  readFileSync(new URL('../../../../fixtures/shared/tells.json', import.meta.url), 'utf8'),
);

describe('what gives a picture away', () => {
  it.each(shared.pictures)('$name, $size: a screenshot is $screenshot', (picture) => {
    const { name, size, unasked, screenshot } = picture;
    expect(isScreenshot(name, ...size, unasked ? undefined : picture)).toBe(screenshot);
  });

  it.each(shared.makers)('$make $model $software: a scan is $scan', (maker) => {
    expect(isScan(maker)).toBe(maker.scan);
  });
});

describe('the date in a scan', () => {
  it.each(shared.dates)('$name, scanned $scanned, taken $taken: $source $day', (file) => {
    const written = {
      ...(file.taken ? { taken: new Date(file.taken) } : {}),
      ...(file.scanned ? { software: 'VueScan 9' } : {}),
    };
    const lastModified = new Date(file.modified).getTime();
    const taken = whenTaken(written, new File([], file.name, { lastModified }));
    expect(taken.dateSource).toBe(file.source);
    expect(taken.capturedAt?.slice(0, 10)).toBe(file.day);
  });

  it('is all there is to go by when nothing else is known', () => {
    const file = new File([], 'a.jpg', { lastModified: 0 });
    expect(whenTaken({ software: 'VueScan 9' }, file)).toEqual({ dateSource: 'unknown' });
    expect(whenTaken(undefined, file)).toEqual({ dateSource: 'unknown' });
  });
});
