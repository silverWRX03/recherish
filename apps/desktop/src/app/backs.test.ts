/** Words, a message and the tick on the back of a print, and how they come and go in the box. */
import { buildStory, nodeId } from '@recherish/autobuilder';
import { type Asset, createProject, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { layMessage, messageOn, removeMessage, tellsInWatch, writeBack } from './backs.ts';

const picture = (id: string, type: 'image' | 'video' = 'image'): Asset => ({
  id,
  type,
  path: `media/originals/${id}.${type === 'image' ? 'jpg' : 'mp4'}`,
  width: 1200,
  height: 900,
  ...(type === 'video' ? { durationSec: 9 } : {}),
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

function box(): Project {
  const empty = createProject({
    projectId: '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-23T00:00:00.000Z',
  });
  const assets = [picture('p'), picture('pp'), picture('ppp'), picture('mmmm', 'video')];
  return buildStory({ ...empty, assets });
}
const [photo, other, movie] = ['p', 'pp', 'mmmm'].map((a) => nodeId(picture(a))) as [
  string,
  string,
  string,
];
const back = (p: Project, id: string) => {
  const n = p.nodes.find((q) => q.id === id);
  return n && n.kind !== 'note' ? n.back : undefined;
};
const sounds = (p: Project) => p.assets.filter((a) => a.type === 'audio').map((a) => a.id);
/** Every one of these is a box that can be saved. */
const good = (p: Project) => {
  expect(parseProject(p)).toMatchObject({ ok: true });
  return p;
};

describe('a message on a back', () => {
  it('is laid on a photo and on a home movie, and is in the story', () => {
    for (const id of [photo, movie]) {
      const p = good(layMessage(box(), id, voice('v1')));
      expect(back(p, id)).toMatchObject({ voiceAssetId: 'v1', inStory: true });
      expect(messageOn(p, id)?.path).toBe('media/originals/v1.wav');
      expect(tellsInWatch(back(p, id))).toBe(true);
      expect(messageOn(p, other)).toBeUndefined();
    }
  });

  it('stays when words saved late come after it, and leaves them alone', () => {
    let p = writeBack(box(), photo, { note: 'The red' });
    p = layMessage(p, photo, voice('v1'));
    p = good(writeBack(p, photo, { note: 'The red boat.' }));
    expect(back(p, photo)).toMatchObject({ note: 'The red boat.', voiceAssetId: 'v1' });
    p = good(removeMessage(p, photo));
    expect(back(p, photo)).toMatchObject({ note: 'The red boat.', inStory: true });
    expect(back(p, photo)).not.toHaveProperty('voiceAssetId');
    expect(sounds(p)).toEqual([]);
  });

  it('gives way to a new one, and only that one is in the box', () => {
    const p = good(layMessage(layMessage(box(), photo, voice('v1')), photo, voice('v2')));
    expect(messageOn(p, photo)?.id).toBe('v2');
    expect(sounds(p)).toEqual(['v2']);
  });

  it('that lies on two photos is in the box once, for as long as one of them has it', () => {
    let p = layMessage(layMessage(box(), photo, voice('v1')), other, voice('v1'));
    expect(sounds(good(p))).toEqual(['v1']);
    expect(layMessage(p, photo, voice('v1'))).toBe(p);
    p = good(removeMessage(p, photo));
    expect(messageOn(p, other)?.id).toBe('v1');
    expect(sounds(good(removeMessage(p, other)))).toEqual([]);
  });

  it('taken out of the story stays there when another is said, and the tick is one for both', () => {
    let p = layMessage(writeBack(box(), photo, { note: 'Ours' }), photo, voice('v1'));
    p = writeBack(p, photo, { inStory: false });
    expect(tellsInWatch(back(p, photo))).toBe(false);
    p = good(layMessage(p, photo, voice('v2')));
    expect(back(p, photo)).toMatchObject({ note: 'Ours', voiceAssetId: 'v2', inStory: false });
  });

  it('on a print that is gone changes nothing', () => {
    const p = box();
    expect(layMessage(p, 'n-gone', voice('v1'))).toBe(p);
    expect(removeMessage(p, photo)).toBe(p);
    expect(writeBack(p, 'n-gone', { note: 'x' })).toBe(p);
  });

  it('is told in Watch, which stops there even when that photo was passed over before', () => {
    const at = (p: Project) =>
      p.camera.stops.some((s) => s.target.kind === 'node' && s.target.nodeId === photo);
    const before = box();
    const passed = {
      ...before,
      camera: {
        ...before.camera,
        stops: before.camera.stops.filter(
          (s) => s.target.kind !== 'node' || s.target.nodeId !== photo,
        ),
      },
    };
    expect(at(passed)).toBe(false);
    expect(at(good(layMessage(passed, photo, voice('v1'))))).toBe(true);
  });
});
