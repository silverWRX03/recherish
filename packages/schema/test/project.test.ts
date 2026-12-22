import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import * as z from 'zod';
import {
  createProject,
  localDay,
  localTime,
  type Project,
  ProjectForJsonSchema,
  parseProject,
  titleFor,
} from '../src/index.ts';

const NOW = '2026-12-20T21:00:00.000Z';
const ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

function box(): Project {
  return createProject({
    projectId: ID,
    seed: 42,
    subjects: ['Emma'],
    occasion: 'graduation',
    birthday: '2008-05-12',
    now: NOW,
  });
}

function withPrint(p: Project): Project {
  return {
    ...p,
    assets: [
      {
        id: 'a1',
        type: 'image',
        path: 'media/originals/a1.jpg',
        width: 4032,
        height: 3024,
        capturedAt: '2014-09-02T08:15:00.000Z',
        dateSource: 'exif',
      },
    ],
    chapters: [{ id: 'c1', groupId: 'root', order: 0, title: 'School days', mood: 'building' }],
    nodes: [
      {
        id: 'n1',
        kind: 'photo',
        assetId: 'a1',
        groupId: 'root',
        chapterId: 'c1',
        transform: { x: 0, y: 0, scale: 1, rotationDeg: -2.5 },
        quarterTurns: 0,
        back: { note: 'First day of school.', author: 'Dad', inStory: true },
      },
    ],
    camera: {
      stops: [
        {
          id: 's1',
          target: { kind: 'node', nodeId: 'n1' },
          holdSec: 4,
          transitionSec: 2,
          easing: 'gentle',
        },
      ],
      ending: 'open_horizon',
      endingSec: 12,
    },
  };
}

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
  });
});

describe('parseProject', () => {
  it('accepts a box with a print, a note on its back and a camera stop', () => {
    const result = parseProject(withPrint(box()));
    expect(result.ok).toBe(true);
  });

  it('keeps how what they love is dressed', () => {
    const p = withPrint(box());
    p.theme.favoriteId = 'diving';
    p.theme.dress = {
      skin: '#a9693f',
      teams: { diving: ['#14284a', '#ffffff'] },
      outfits: { diving: 'briefs' },
      hair: { worn: 'long', color: '#8a4b2a' },
      figure: 'male',
    };
    const read = parseProject(JSON.parse(JSON.stringify(p)));
    expect(read.ok && read.project.theme.dress).toEqual(p.theme.dress);
  });

  it('survives a round trip through JSON text', () => {
    const p = withPrint(box());
    const result = parseProject(JSON.parse(JSON.stringify(p)));
    expect(result.ok && result.project).toEqual(p);
  });

  const broken: [string, (p: Project) => unknown][] = [
    ['an unknown key (a typo)', (p) => ({ ...p, meta: { ...p.meta, titel: 'x' } })],
    ['a path outside the box', (p) => setAssetPath(p, 'media/../../secret.txt')],
    ['an absolute path', (p) => setAssetPath(p, 'C:/Users/someone/photo.jpg')],
    ['a backslash path', (p) => setAssetPath(p, 'media\\originals\\a1.jpg')],
    ['a print pointing at a missing photo', (p) => setNode(p, { assetId: 'nope' })],
    ['a print in a missing group', (p) => setNode(p, { groupId: 'nope' })],
    [
      'a stop pointing at a missing print',
      (p) => ({
        ...p,
        camera: {
          ...p.camera,
          stops: [{ ...p.camera.stops[0], target: { kind: 'node', nodeId: 'nope' } }],
        },
      }),
    ],
    ['duplicate print ids', (p) => ({ ...p, nodes: [p.nodes[0], p.nodes[0]] })],
    [
      'a group inside itself',
      (p) => ({
        ...p,
        groups: [
          ...p.groups,
          { id: 'g1', parentId: 'g2', transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } },
          { id: 'g2', parentId: 'g1', transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } },
        ],
      }),
    ],
    ['a negative hold', (p) => setStop(p, { holdSec: -1 })],
    ['a zero scale', (p) => setNode(p, { transform: { x: 0, y: 0, scale: 0, rotationDeg: 0 } })],
    ['a quarter turn of 4', (p) => setNode(p, { quarterTurns: 4 })],
    [
      'a NaN position',
      (p) => setNode(p, { transform: { x: Number.NaN, y: 0, scale: 1, rotationDeg: 0 } }),
    ],
    [
      'a team with one color',
      (p) => ({ ...p, theme: { ...p.theme, dress: { teams: { soccer: ['#c8202f'] } } } }),
    ],
    [
      'a skin color that is not a color',
      (p) => ({ ...p, theme: { ...p.theme, dress: { skin: 'url(https://example.com/x)' } } }),
    ],
    ['schemaVersion 2', (p) => ({ ...p, schemaVersion: 2 })],
    ['no names on the lid', (p) => ({ ...p, meta: { ...p.meta, subjects: [] } })],
    ['a made-up birthday', (p) => ({ ...p, meta: { ...p.meta, birthday: '2008-13-40' } })],
  ];

  for (const [what, breakIt] of broken) {
    it(`rejects ${what}`, () => {
      const result = parseProject(breakIt(withPrint(box())));
      expect(result.ok).toBe(false);
    });
  }
});

describe('a home movie', () => {
  /** The box with a home movie beside its photo, and Watch stopping on it. */
  function withMovie(p: Project, part?: { startSec: number; endSec: number }): Project {
    const q = withPrint(p);
    return {
      ...q,
      assets: [
        ...q.assets,
        {
          id: 'v1',
          type: 'video',
          path: 'media/originals/v1.mp4',
          originalName: 'VID_20140902_081500.mp4',
          width: 1920,
          height: 1080,
          durationSec: 42.5,
          capturedAt: '2014-09-02T08:15:00.000Z',
          dateSource: 'exif',
          contentHash: 'cd'.repeat(32),
        },
      ],
      nodes: [
        ...q.nodes,
        {
          id: 'm1',
          kind: 'video',
          assetId: 'v1',
          groupId: 'root',
          chapterId: 'c1',
          transform: { x: 420, y: 0, scale: 1, rotationDeg: 1.5 },
          quarterTurns: 0,
          ...(part ? { videoPart: part } : {}),
        },
      ],
      camera: {
        ...q.camera,
        stops: [
          ...q.camera.stops,
          {
            id: 's2',
            target: { kind: 'node', nodeId: 'm1' },
            holdSec: 3,
            transitionSec: 2,
            easing: 'gentle',
          },
        ],
      },
    };
  }

  it('passes, with no part chosen or with the part a person chose', () => {
    expect(parseProject(withMovie(box())).ok).toBe(true);
    expect(parseProject(withMovie(box(), { startSec: 3, endSec: 11.5 })).ok).toBe(true);
    const p = withMovie(box(), { startSec: 3, endSec: 11.5 });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual({ ok: true, project: p });
  });

  it('is turned away with a part that ends before it starts, or on a photo', () => {
    expect(parseProject(withMovie(box(), { startSec: 8, endSec: 8 })).ok).toBe(false);
    expect(parseProject(withMovie(box(), { startSec: -1, endSec: 4 })).ok).toBe(false);
    const onPhoto = withMovie(box());
    const wrong = {
      ...onPhoto,
      nodes: onPhoto.nodes.map((n) => (n.id === 'm1' ? { ...n, assetId: 'a1' } : n)),
    };
    expect(parseProject(wrong).ok).toBe(false);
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
});

function setAssetPath(p: Project, path: string): unknown {
  return { ...p, assets: [{ ...p.assets[0], path }] };
}
function setNode(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, nodes: [{ ...p.nodes[0], ...patch }] };
}
function setStop(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, camera: { ...p.camera, stops: [{ ...p.camera.stops[0], ...patch }] } };
}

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
