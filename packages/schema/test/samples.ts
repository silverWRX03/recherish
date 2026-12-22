/**
 * Boxes that pass the check and boxes that don't, shared by the tests here and the Rust side's
 * (crates/boxes). `npm run gen:schema` writes them beside the JSON Schema for Rust to read.
 */
import { createProject, type Project, ProjectForJsonSchema } from '../src/index.ts';

const NOW = '2026-12-20T21:00:00.000Z';
const ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

export function box(): Project {
  return createProject({
    projectId: ID,
    seed: 42,
    subjects: ['Emma'],
    occasion: 'graduation',
    birthday: '2008-05-12',
    now: NOW,
  });
}

export function withPrint(p: Project): Project {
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

/** The box with whoever is drawn dressed as someone chose. */
export function withDress(p: Project): Project {
  const q = withPrint(p);
  return {
    ...q,
    theme: {
      ...q.theme,
      favoriteId: 'diving',
      dress: {
        skin: '#a9693f',
        teams: { diving: ['#14284a', '#ffffff'] },
        outfits: { diving: 'briefs' },
        hair: { worn: 'long', color: '#8a4b2a' },
        figure: 'male',
      },
    },
  };
}

/** The box with a home movie beside its photo, and Watch stopping on it. */
export function withMovie(p: Project, part?: { startSec: number; endSec: number }): Project {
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

export const broken: [string, (p: Project) => unknown][] = [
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
  ['a movie part that ends as it starts', (p) => withMovie(p, { startSec: 8, endSec: 8 })],
  ['a movie part before the beginning', (p) => withMovie(p, { startSec: -1, endSec: 4 })],
  ['a movie print showing a photo', (p) => movieShowing(withMovie(p), 'a1')],
];

/** The same boxes as plain data. A broken one says whether only its links are wrong: those are
 * checked in TypeScript alone (O9). */
export function samples() {
  return {
    good: [
      { what: 'an empty box', box: box() },
      { what: 'a box with a print', box: withPrint(box()) },
      { what: 'a box with someone dressed', box: withDress(box()) },
      { what: 'a box with a home movie', box: withMovie(box()) },
      {
        what: 'a home movie with a chosen part',
        box: withMovie(box(), { startSec: 3, endSec: 11.5 }),
      },
    ],
    broken: broken.map(([what, breakIt]) => {
      const bad = JSON.parse(JSON.stringify(breakIt(withPrint(box()))));
      return { what, onlyLinks: ProjectForJsonSchema.safeParse(bad).success, box: bad };
    }),
  };
}

function setAssetPath(p: Project, path: string): unknown {
  return { ...p, assets: [{ ...p.assets[0], path }] };
}
function setNode(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, nodes: [{ ...p.nodes[0], ...patch }] };
}
function setStop(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, camera: { ...p.camera, stops: [{ ...p.camera.stops[0], ...patch }] } };
}
function movieShowing(p: Project, assetId: string): unknown {
  return { ...p, nodes: p.nodes.map((n) => (n.id === 'm1' ? { ...n, assetId } : n)) };
}
