import { type Asset, type Project, parseProject } from '@recherish/schema';
import { beforeEach, expect, it, vi } from 'vitest';
import { box, withPrint } from '../../../../packages/schema/test/samples.ts';

const page = new EventTarget();
vi.stubGlobal('window', page);
vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
vi.stubGlobal('document', new EventTarget());
vi.stubGlobal('localStorage', { getItem: () => null });
const { useApp } = await import('./store.ts');
const { laySong, songAddress, takeOutSong } = await import('./songs.ts');

const song = (id: string): Asset => ({
  id,
  type: 'audio',
  path: `media/originals/${id}.mp3`,
  dateSource: 'unknown',
  durationSec: 200,
});
const now = () => useApp.getState().project as Project;
/** One step, and what is left can be saved. */
function step(change: (draft: Parameters<typeof laySong>[0]) => void) {
  useApp.getState().commit('A step', (draft) => {
    change(draft);
    return undefined;
  });
  expect(parseProject(now())).toMatchObject({ ok: true });
}

beforeEach(() => useApp.setState({ project: withPrint(box()), past: [], future: [] }));

it('a song they bring ends the story, and is heard although they had wanted no music', () => {
  step((d) => {
    d.theme.music = 'none';
  });
  step((d) => laySong(d, song('s1')));
  expect(now().theme.songs).toEqual(['s1']);
  expect(now().theme.music).toBeUndefined();
  step((d) => laySong(d, song('s2')));
  expect(now().theme.songs).toEqual(['s1', 's2']);
  // The first one brought again is last, and not there twice.
  step((d) => laySong(d, song('s1')));
  expect(now().theme.songs).toEqual(['s2', 's1']);
  expect(now().assets.map((a) => a.id)).toEqual(['a1', 's1', 's2']);
});

it('what was chosen by hand stays when they bring one', () => {
  step((d) => {
    d.theme.music = 'warm';
  });
  step((d) => laySong(d, song('s1')));
  expect(now().theme.music).toBe('warm');
});

it('taken out again nothing of it is left, and Undo brings it back', () => {
  const before = now();
  step((d) => laySong(d, song('s1')));
  const withIt = now();
  step((d) => takeOutSong(d, 's1'));
  expect(now()).toEqual(before);
  useApp.getState().undo();
  expect(now()).toEqual(withIt);
  useApp.getState().undo();
  expect(now()).toEqual(before);
  useApp.getState().redo();
  expect(now()).toEqual(withIt);
});

it('a recording that is also a message on a photo stays in the box', () => {
  step((d) => laySong(d, song('s1')));
  step((d) => {
    for (const n of d.nodes) n.back = { voiceAssetId: 's1', inStory: true };
  });
  step((d) => takeOutSong(d, 's1'));
  expect(now().theme.songs).toBeUndefined();
  expect(now().assets.map((a) => a.id)).toEqual(['a1', 's1']);
});

it('has an address for the songs it knows, and for no others', async () => {
  const { sheetsOf } = await import('../../../../packages/themes/test/songSets.ts');
  Object.assign(window, { __recherishSongs: sheetsOf(['warm']) });
  expect(songAddress('warm/one')).toBe('/songs/warm/one.m4a');
  for (const id of ['warm/seven', 'cold/one', 's1', '../secret'])
    expect(songAddress(id)).toBeNull();
});
