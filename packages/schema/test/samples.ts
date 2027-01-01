/**
 * Boxes that pass the check and boxes that don't, shared by the tests here and the Rust side's
 * (crates/boxes). `npm run gen:schema` writes them beside the JSON Schema for Rust to read.
 */
import { createProject, type Project, ProjectForJsonSchema, parseProject } from '../src/index.ts';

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
      madeOf: 'clay',
      madeFor: { softball: 'watercolor', dance: 'paper' },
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

/** The box with everything Phase 2.5 can write in it (docs/phases/phase-2.5.md, "The box's file"). */
export function withStack(p: Project): Project {
  const q = withPrint(p);
  const [asset, chapter, node] = [q.assets[0], q.chapters[0], q.nodes[0]];
  if (!asset || !chapter || node?.kind !== 'photo') throw new Error('a print wanted');
  const { back: _words, ...bare } = node;
  return {
    ...q,
    meta: { ...q.meta, occasion: 'memorial', since: '1994-06-18', until: '2025-11-02' },
    assets: [
      { ...asset, look: { sharp: 41.5, mark: '00ff3c7e81a5c3e7', screenshot: false } },
      {
        ...asset,
        id: 'a2',
        path: 'media/originals/a2.jpg',
        look: { sharp: 12.25 },
        when: { words: 'summer 1994', days: { from: '1994-06-01', to: '1994-08-31' } },
      },
      {
        id: 'a3',
        type: 'image',
        path: 'media/originals/a3.jpg',
        dateSource: 'unknown',
        when: { words: 'when we lived by the lake' },
        bundle: 3,
      },
    ],
    chapters: [{ ...chapter, title: 'The lake', named: true }],
    nodes: [
      { ...node, picked: true },
      { ...bare, id: 'n2', assetId: 'a2', under: 'n1' },
      { ...bare, id: 'n3', assetId: 'a3', under: null },
    ],
  };
}

/** The box with a stop that is only there because somebody asked for its photo. */
export function withAsked(p: Project): Project {
  const q = withPrint(p);
  const stops = q.camera.stops.map((s) => ({ ...s, asked: true }));
  return { ...q, camera: { ...q.camera, stops } };
}

/** The box with a photo left out that had a moment in the story, and has it again once it is put back. */
export function withOut(p: Project): Project {
  const q = withPrint(p);
  const spare = { x: 0, y: 0, scale: 1, rotationDeg: 0 };
  return {
    ...q,
    groups: [...q.groups, { id: 'g-out', parentId: 'root', transform: spare }],
    nodes: q.nodes.map((n) => {
      if (n.kind === 'note') return n;
      const { chapterId: _, ...rest } = n;
      return { ...rest, groupId: 'g-out', hadStop: true };
    }),
    camera: { ...q.camera, stops: q.camera.stops.filter((s) => s.target.kind !== 'node') },
  };
}

/** The box with a voice over the show, from a photo on, and one from its very beginning. */
export function withVoiceOver(p: Project): Project {
  const q = withSound(p);
  return {
    ...q,
    voiceOvers: [
      { id: 'o1', voiceAssetId: 'voice1', nodeId: 'n1', afterSec: 2.5 },
      { id: 'o2', voiceAssetId: 'voice1', afterSec: 0 },
    ],
  };
}

/** The box with songs somebody picked: ours by their names, and one of their own among them. */
export function withPicked(p: Project): Project {
  const q = withSound(p);
  const songs = ['ours/aria', 'song1', 'ours/great-aunt-henrietta'];
  return { ...q, theme: { ...q.theme, music: 'picked', songs } };
}

/** The box with everything Phase 3 can write in it (docs/phases/phase-3.md, "The box's file"). */
export function withSound(p: Project): Project {
  const q = withMovie(p, { startSec: 3, endSec: 11.5 });
  const heard = (id: string, durationSec: number): Project['assets'][number] => ({
    id,
    type: 'audio',
    path: `media/originals/${id}.wav`,
    durationSec,
    dateSource: 'unknown',
    loud: { lufs: -23.4, peak: -6.1 },
  });
  return {
    ...q,
    theme: { ...q.theme, music: 'warm', songs: ['song1'] },
    assets: [
      ...q.assets.map((a) =>
        a.type === 'video' ? { ...a, loud: { even: true, pauses: [2.4, 7.95] } } : a,
      ),
      heard('voice1', 14.2),
      heard('song1', 201.5),
    ],
    nodes: q.nodes.map((n) =>
      n.kind === 'video'
        ? { ...n, silent: true, back: { note: 'His first step.', inStory: true } }
        : n.kind === 'photo'
          ? { ...n, back: { voiceAssetId: 'voice1', inStory: true } }
          : n,
    ),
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
  ['a print under a missing print', (p) => setNode(p, { under: 'nope' })],
  ['a moment it had that is no yes or no', (p) => setNode(p, { hadStop: 'yes' })],
  ['a print under itself', (p) => setNode(p, { under: 'n1' })],
  ['a mark that is too short', (p) => setAsset(p, { look: { sharp: 1, mark: 'ff' } })],
  ['a when that ends before it starts', (p) => setWhen(p, '1994-08-31', '1994-06-01')],
  ['a when on a made-up day', (p) => setWhen(p, '1994-02-30', '1994-06-01')],
  ['a song that is not in the box', (p) => setSongs(p, ['nope'])],
  ['a song that is a photo', (p) => setSongs(p, ['a1'])],
  ['a song from outside our folders', (p) => setSongs(p, ['../ours/aria'])],
  ['a song too deep in our folders', (p) => setSongs(p, ['songs/ours/aria'])],
  ['more songs than there is room for', (p) => setSongs(p, Array(13).fill('ours/aria'))],
  ['no songs, said with an empty list', (p) => setSongs(p, [])],
  ['a loudness no sound has', (p) => setAsset(p, { loud: { lufs: 90 } })],
  ['a pause before the beginning', (p) => setAsset(p, { loud: { pauses: [-1] } })],
  [
    'a voice over the show that is a photo',
    (p) => ({ ...p, voiceOvers: [{ id: 'o1', voiceAssetId: 'a1', afterSec: 0 }] }),
  ],
  ['a key we do not know in a print', (p) => setNode(p, { sparkle: true })],
];

/** The same boxes as plain data. A broken one says whether only its links are wrong: those are
 * checked in TypeScript alone (O9). And whether it is not broken at all, but from a newer Recherish. */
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
      { what: 'a stack, a part someone named and dates in words', box: withStack(box()) },
      { what: 'a message, songs and a movie with its sound off', box: withSound(box()) },
      { what: 'songs somebody picked, ours and theirs', box: withPicked(box()) },
      { what: 'a photo somebody asked for', box: withAsked(box()) },
      { what: 'a photo left out that had a moment', box: withOut(box()) },
      { what: 'a voice over the show', box: withVoiceOver(box()) },
      {
        what: 'words of their own at the start',
        box: { ...box(), meta: { ...box().meta, opening: '{Years} years of holes in one' } },
      },
    ],
    broken: broken.map(([what, breakIt]) => {
      const bad = JSON.parse(JSON.stringify(breakIt(withPrint(box()))));
      const read = parseProject(bad);
      return {
        what,
        onlyLinks: ProjectForJsonSchema.safeParse(bad).success,
        newer: !read.ok && read.newer,
        box: bad,
      };
    }),
  };
}

function setAsset(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, assets: [{ ...p.assets[0], ...patch }] };
}
const setAssetPath = (p: Project, path: string) => setAsset(p, { path });
const setWhen = (p: Project, from: string, to: string) =>
  setAsset(p, { when: { words: 'then', days: { from, to } } });
const setSongs = (p: Project, songs: string[]): unknown => ({ ...p, theme: { ...p.theme, songs } });
function setNode(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, nodes: [{ ...p.nodes[0], ...patch }] };
}
function setStop(p: Project, patch: Record<string, unknown>): unknown {
  return { ...p, camera: { ...p.camera, stops: [{ ...p.camera.stops[0], ...patch }] } };
}
function movieShowing(p: Project, assetId: string): unknown {
  return { ...p, nodes: p.nodes.map((n) => (n.id === 'm1' ? { ...n, assetId } : n)) };
}
