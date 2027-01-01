import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import * as z from 'zod';
import {
  localDay,
  localTime,
  ProjectForJsonSchema,
  parseProject,
  takenAt,
  titleFor,
  together,
} from '../src/index.ts';
import { box, broken, samples, withDress, withMovie, withPrint, withStack } from './samples.ts';

describe('createProject', () => {
  it('makes a valid empty box with a title from the lid', () => {
    const p = box();
    expect(p.meta.title).toBe('For Emma');
    expect(p.groups).toHaveLength(1);
    expect(parseProject(p).ok).toBe(true);
  });

  it('names more than one person', () => {
    expect(titleFor(['Mom', 'Dad'])).toBe('For Mom and Dad');
    expect(titleFor(['Ana', 'Ben', 'Cy'])).toBe('For Ana, Ben and Cy');
    // However long the names are, and wherever they stop, the title holds no half emoji.
    for (let n = 30; n < 44; n++) {
      const title = titleFor(['x'.repeat(70), `${'y'.repeat(n)}🎂🎂🎂🎂`]);
      expect(title.length).toBeLessThanOrEqual(120);
      expect(() => encodeURIComponent(title)).not.toThrow();
    }
    expect(together(['Emma'])).toBe('Emma');
    expect(together(['Mom', 'Dad'])).toBe('Mom and Dad');
  });
});

describe('parseProject', () => {
  it('accepts a box with a print, a note on its back and a camera stop', () => {
    const result = parseProject(withPrint(box()));
    expect(result.ok).toBe(true);
  });

  it('keeps how what they love is dressed', () => {
    const p = withDress(box());
    const read = parseProject(JSON.parse(JSON.stringify(p)));
    expect(read.ok && read.project.theme.dress).toEqual(p.theme.dress);
  });

  it('survives a round trip through JSON text', () => {
    const p = withPrint(box());
    const result = parseProject(JSON.parse(JSON.stringify(p)));
    expect(result.ok && result.project).toEqual(p);
  });

  for (const [what, breakIt] of broken) {
    it(`rejects ${what}`, () => {
      const result = parseProject(breakIt(withPrint(box())));
      expect(result.ok).toBe(false);
    });
  }
});

describe('a box from a newer Recherish', () => {
  const newer = (input: unknown) => {
    const read = parseProject(input);
    return !read.ok && read.newer;
  };
  const p = withPrint(box());

  it('is known by keys we have never heard of, wherever they are', () => {
    expect(newer({ ...p, weather: 'sunny' })).toBe(true);
    expect(newer({ ...p, assets: [{ ...p.assets[0], smell: 'roses' }] })).toBe(true);
    expect(newer({ ...p, nodes: [{ ...p.nodes[0], sparkle: true }] })).toBe(true);
    expect(newer({ ...p, schemaVersion: 2 })).toBe(true);
  });

  it('is not a damaged one, or one with something else wrong in it', () => {
    expect(newer({ ...p, weather: 'sunny', seed: -1 })).toBe(false);
    expect(newer({ ...p, nodes: [{ ...p.nodes[0], kind: 'balloon' }] })).toBe(false);
    for (const junk of [null, 'box', [], {}, { ...p, schemaVersion: 0 }]) {
      expect(newer(junk)).toBe(false);
    }
  });
});

describe('when it was', () => {
  const camera = { capturedAt: '1994-07-14T10:00:00.000-05:00', dateSource: 'exif' as const };
  const summer = { from: '1994-06-01', to: '1994-08-31' };

  it('is what the camera says, and never the date of the file', () => {
    expect(takenAt(camera)).toBe(camera.capturedAt);
    expect(takenAt({ ...camera, dateSource: 'file_date' })).toBeUndefined();
  });

  it('is what a person wrote, with the camera filling in the day when both can be true', () => {
    expect(takenAt({ ...camera, when: { words: 'summer 1994', days: summer } })).toBe(
      camera.capturedAt,
    );
    const wrongClock = { ...camera, capturedAt: '2005-01-01T00:00:00.000Z' };
    expect(takenAt({ ...wrongClock, when: { words: 'summer 1994', days: summer } })).toBe(
      '1994-07-16T12:00:00.000Z',
    );
  });

  it('is not changed by words nobody can read as a date', () => {
    const when = { words: 'by the lake' };
    expect(takenAt({ ...camera, when })).toBe(camera.capturedAt);
    expect(takenAt({ dateSource: 'unknown', when })).toBeUndefined();
  });

  it('is the name of its folder only when nothing else says', () => {
    const when = { days: { from: '1990-01-01', to: '1999-12-31' } };
    expect(takenAt({ ...camera, capturedAt: '2005-01-01T00:00:00.000Z', when })).toBe(
      '2005-01-01T00:00:00.000Z',
    );
    expect(takenAt({ ...camera, dateSource: 'file_date', when })?.slice(0, 7)).toBe('1994-12');
  });
});

describe('a stack', () => {
  it('passes with everything Phase 2.5 can write, and comes back the same', () => {
    const p = withStack(box());
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual({ ok: true, project: p });
  });

  it('is never two prints deep', () => {
    const p = withStack(box());
    const nodes = p.nodes.map((n) => (n.id === 'n3' ? { ...n, under: 'n2' } : n));
    expect(parseProject({ ...p, nodes }).ok).toBe(false);
  });
});

describe('a home movie', () => {
  it('passes, with no part chosen or with the part a person chose', () => {
    expect(parseProject(withMovie(box())).ok).toBe(true);
    expect(parseProject(withMovie(box(), { startSec: 3, endSec: 11.5 })).ok).toBe(true);
    const p = withMovie(box(), { startSec: 3, endSec: 11.5 });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual({ ok: true, project: p });
  });
});

describe('JSON Schema', () => {
  it('is generated and committed, and not stale', () => {
    const committed = readFileSync(
      new URL('../json-schema/project.v1.schema.json', import.meta.url),
      'utf8',
    );
    const fresh = `${JSON.stringify(z.toJSONSchema(ProjectForJsonSchema), null, 2)}\n`;
    expect(committed, 'run: npm run gen:schema').toBe(fresh);
  });

  it('has sample boxes beside it for the Rust side, not stale and with the same answers', () => {
    const file = new URL('../json-schema/project.v1.samples.json', import.meta.url);
    const committed = readFileSync(file, 'utf8');
    expect(committed, 'run: npm run gen:schema').toBe(`${JSON.stringify(samples(), null, 2)}\n`);
    const read = JSON.parse(committed) as ReturnType<typeof samples>;
    for (const { what, box } of read.good) expect(parseProject(box).ok, what).toBe(true);
    for (const { what, box } of read.broken) expect(parseProject(box).ok, what).toBe(false);
  });
});

describe('the time it was for the family', () => {
  /** The same list the Rust side is tested with (`crates/indexer/src/dates.rs`). */
  const { times }: { times: { zone: string; moment: string; written: string }[] } = JSON.parse(
    readFileSync(new URL('../../../fixtures/shared/local-times.json', import.meta.url), 'utf8'),
  );
  const here = process.env.TZ;
  afterEach(() => {
    if (here === undefined) delete process.env.TZ;
    else process.env.TZ = here;
  });

  it.each(times)('in $zone, $moment is $written', ({ zone, moment, written }) => {
    process.env.TZ = zone;
    expect(localTime(new Date(moment))).toBe(written);
    expect(localDay(new Date(moment))).toBe(written.slice(0, 10));
    // Nothing is lost: it is still the same moment, and the box takes it.
    expect(Date.parse(written)).toBe(Date.parse(moment));
    expect(z.iso.datetime({ offset: true }).safeParse(written).success).toBe(true);
  });
});
