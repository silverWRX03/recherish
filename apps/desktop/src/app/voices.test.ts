/** Voices over the show, and how they come and go in the box. */
import { buildStory, nodeId } from '@recherish/autobuilder';
import { type Asset, createProject, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it, vi } from 'vitest';

const page = new EventTarget();
vi.stubGlobal('window', page);
vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
vi.stubGlobal('document', new EventTarget());
vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('navigator', { storage: {} });
const { layMessage, removeMessage } = await import('./backs.ts');
const { songRows, takeOutSong } = await import('./songs.ts');
const { layVoice, removeVoice } = await import('./voices.ts');

const picture = (id: string): Asset => ({
  id,
  type: 'image',
  path: `media/originals/${id}.jpg`,
  width: 1200,
  height: 900,
  capturedAt: `2015-06-0${id.length}T12:00:00.000Z`,
  dateSource: 'exif',
});
const voice = (id: string): Asset => ({
  id,
  type: 'audio',
  path: `media/originals/${id}.wav`,
  durationSec: 4,
  dateSource: 'unknown',
});
const PHOTO = nodeId(picture('pp'));

function box(): Project {
  const empty = createProject({
    projectId: '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-25T00:00:00.000Z',
  });
  return buildStory({ ...empty, assets: ['p', 'pp', 'ppp'].map(picture) });
}
const sounds = (p: Project) => p.assets.filter((a) => a.type === 'audio').map((a) => a.id);
/** Every one of these is a box that can be saved. */
const good = (p: Project) => {
  expect(parseProject(p)).toMatchObject({ ok: true });
  return p;
};

describe('a voice over the show', () => {
  it('is laid where they began, on a photo or before the first', () => {
    let p = good(layVoice(box(), { nodeId: PHOTO, afterSec: 1.5 }, voice('v1')));
    p = good(layVoice(p, { afterSec: 0.5 }, voice('v2')));
    expect(p.voiceOvers).toEqual([
      { id: 'over-1', voiceAssetId: 'v1', nodeId: PHOTO, afterSec: 1.5 },
      { id: 'over-2', voiceAssetId: 'v2', afterSec: 0.5 },
    ]);
  });

  it('is said again in its place, and the old one is gone', () => {
    const place = { nodeId: PHOTO, afterSec: 2 };
    const p = layVoice(box(), place, voice('v1'));
    const again = good(layVoice(p, place, voice('v2'), 'over-1'));
    expect(again.voiceOvers).toEqual([{ id: 'over-1', voiceAssetId: 'v2', ...place }]);
    expect(sounds(again)).toEqual(['v2']);
  });

  it('is removed, and the box is as it was', () => {
    const p = layVoice(box(), { nodeId: PHOTO, afterSec: 2 }, voice('v1'));
    const gone = good(removeVoice(p, 'over-1'));
    expect(gone).toEqual(box());
    expect(removeVoice(gone, 'over-1')).toBe(gone);
  });

  it('keeps its recording while anything still has it', () => {
    let p = layVoice(box(), { nodeId: PHOTO, afterSec: 2 }, voice('v1'));
    p = layMessage(p, PHOTO, voice('v1'));
    expect(sounds(good(removeMessage(p, PHOTO)))).toEqual(['v1']);
    expect(sounds(good(removeVoice(p, 'over-1')))).toEqual(['v1']);
    expect(sounds(good(removeVoice(removeMessage(p, PHOTO), 'over-1')))).toEqual([]);
  });

  it('never gets the name of one that is there', () => {
    let p = layVoice(box(), { afterSec: 0 }, voice('v1'));
    p = layVoice(p, { afterSec: 5 }, voice('v2'));
    p = layVoice(removeVoice(p, 'over-1'), { afterSec: 9 }, voice('v3'));
    expect(p.voiceOvers?.map((v) => v.id)).toEqual(['over-2', 'over-3']);
  });

  it('is none of their songs, and stays when the same file is taken out of the music', () => {
    const p = layVoice(box(), { afterSec: 0 }, voice('v1'));
    expect(songRows(p).some((row) => row.id === 'v1')).toBe(false);
    const both = { ...p, theme: { ...p.theme, songs: ['v1'] } } as Project;
    const draft = structuredClone(both);
    takeOutSong(draft, 'v1');
    expect(sounds(draft)).toEqual(['v1']);
  });
});
