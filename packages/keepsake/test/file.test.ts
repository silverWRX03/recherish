import { buildStory } from '@recherish/autobuilder';
import { rng, seekTo } from '@recherish/engine';
import { type Asset, createProject, type Project } from '@recherish/schema';
import { layoutKeepsake, themeFor, type Word } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { fillPlayer, openFile, toFile } from '../src/file.ts';
import { play, prepare } from '../src/keepsake.ts';

function box(): Project {
  const r = rng(3, 'file');
  const start = Date.UTC(2008, 6, 1);
  const assets: Asset[] = Array.from({ length: 50 }, (_, i) => ({
    id: `a${i.toString(16).padStart(4, '0')}`,
    type: 'image',
    path: `media/originals/a${i}.jpg`,
    originalName: `IMG_${i}.jpg`,
    width: 4032,
    height: 3024,
    capturedAt: new Date(start + r.next() * 5.6e11).toISOString(),
    dateSource: 'exif',
    contentHash: 'ab'.repeat(32),
  }));
  const p = createProject({
    projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    birthday: '2008-05-12',
    now: '2026-12-21T09:00:00.000Z',
  });
  const built = buildStory({ ...p, assets });
  const [a, b] = built.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
  return buildStory({
    ...built,
    nodes: built.nodes.map((n) =>
      n.id === a?.id
        ? { ...n, back: { note: 'Said out loud.', inStory: true } }
        : n.id === b?.id
          ? { ...n, back: { note: 'Kept between us.', inStory: false } }
          : n,
    ),
  });
}

describe('the keepsake as a file', () => {
  const theme = themeFor('celebration');
  const keepsake = layoutKeepsake(box(), theme);
  const file = toFile(keepsake, (a) => `media/${a.id}.jpg`);

  it('plays back exactly what Watch played', () => {
    const opened = openFile(JSON.parse(JSON.stringify(file)));
    if (!opened.ok) throw new Error(opened.problem);
    const watched = play(keepsake);
    expect(opened.played.timeline.duration).toBe(watched.timeline.duration);
    for (const t of [0, 3.3, 20, watched.timeline.duration * 0.6, watched.timeline.duration]) {
      expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(watched.timeline, t));
    }
    // Watch lays the box out the same way, every time.
    const again = prepare(box(), theme);
    expect(again.keepsake).toEqual(keepsake);
    expect(seekTo(again.timeline, 12.5)).toEqual(seekTo(watched.timeline, 12.5));
  });

  it('carries what they love, and checks it again when it is opened', () => {
    const b = box();
    const loved: Project = { ...b, theme: { ...b.theme, favoriteId: 'soccer' } };
    const { keepsake: drawn, timeline } = prepare(loved, theme);
    expect(drawn.line?.favorites.map((f) => f.id)).toEqual(['soccer']);
    const saved = JSON.parse(JSON.stringify(toFile(drawn, (a) => `media/${a.id}.jpg`)));
    const opened = openFile(saved);
    if (!opened.ok) throw new Error(opened.problem);
    expect(opened.played.timeline.duration).toBe(timeline.duration);
    for (const t of [0, 4.4, 30, timeline.duration * 0.7, timeline.duration]) {
      expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(timeline, t));
    }
    // Never our name, and nothing that isn't in the story.
    expect(JSON.stringify(saved).toLowerCase()).not.toContain('recherish');
    expect(JSON.stringify(saved)).not.toContain('Kept between us.');

    saved.keepsake.line.favorites[0].colors = ['javascript:alert(1)'];
    expect(openFile(saved).ok).toBe(false);
  });

  it('carries only what the story shows', () => {
    const text = JSON.stringify(file);
    expect(text).toContain('Said out loud.');
    expect(text).not.toContain('Kept between us.');
    expect(text).not.toContain('IMG_');
    expect(text).not.toContain('ab'.repeat(32));
    expect(text.toLowerCase()).not.toContain('recherish');
    const shown = new Set(keepsake.project.nodes.map((n) => (n.kind === 'note' ? '' : n.assetId)));
    expect(file.keepsake.project.assets.every((a) => shown.has(a.id))).toBe(true);
    expect(file.keepsake.project.assets.every((a) => a.path === `media/${a.id}.jpg`)).toBe(true);
  });

  it('turns away anything that is not a keepsake, in plain words', () => {
    expect(openFile(null)).toEqual({ ok: false, problem: "This keepsake can't be opened." });
    expect(openFile({ format: 9, keepsake: file.keepsake }).ok).toBe(false);
    const look = { ...file.keepsake.theme, motion: { hold: 'long' } };
    expect(openFile({ ...file, keepsake: { ...file.keepsake, theme: look } })).toEqual({
      ok: false,
      problem: "This keepsake's look can't be used.",
    });
  });

  it('goes inside the player page safely, whatever was written on the backs', () => {
    const page =
      '<html><head><title></title></head><body><script type="application/json" id="keepsake"></script></body></html>';
    const odd = toFile(
      {
        ...keepsake,
        words: [...keepsake.words, { ...(keepsake.words[0] as Word), text: '</script><b>' }],
      },
      (a) => `media/${a.id}.jpg`,
    );
    const filled = fillPlayer(page, odd, 'For <Emma> & Sam');
    expect(filled).toContain('<title>For &lt;Emma&gt; &amp; Sam</title>');
    expect(filled.match(/<\/script>/g)).toHaveLength(1);
    const inside = filled.slice(
      filled.indexOf('>', filled.indexOf('id="keepsake"')) + 1,
      filled.lastIndexOf('</script>'),
    );
    expect(JSON.parse(inside)).toEqual(JSON.parse(JSON.stringify(odd)));
  });
});

describe('a keepsake with a home movie', () => {
  function withMovie(): Project {
    const p = box();
    const movie: Asset = {
      id: 'v0',
      type: 'video',
      path: 'media/originals/v0.mp4',
      originalName: 'VID_20150704_120000.mp4',
      width: 1280,
      height: 720,
      durationSec: 30,
      capturedAt: '2015-07-04T12:00:00.000Z',
      dateSource: 'exif',
      contentHash: 'cd'.repeat(32),
    };
    return buildStory({ ...p, assets: [...p.assets, movie] });
  }

  const keepsake = layoutKeepsake(withMovie(), themeFor('family-table'));
  const file = toFile(
    keepsake,
    (a) => `media/${a.id}.${a.type === 'video' ? 'mp4' : 'jpg'}`,
    (a) => `media/${a.id}-still.jpg`,
  );

  it('carries the movie, its part and its still, and plays them back as Watch did', () => {
    const opened = openFile(JSON.parse(JSON.stringify(file)));
    if (!opened.ok) throw new Error(opened.problem);
    expect(opened.media.movie('v0')).toEqual({ src: 'media/v0.mp4', startSec: 0 });
    expect(opened.media.picture('v0')).toBe('media/v0-still.jpg');
    // A photo has no movie, and shows itself.
    const photo = file.keepsake.project.assets.find((a) => a.type === 'image');
    expect(photo && opened.media.movie(photo.id)).toBeNull();
    expect(photo && opened.media.picture(photo.id)).toBe(photo?.path);
    const watched = play(keepsake);
    expect(opened.played.timeline.movies).toEqual(watched.timeline.movies);
    const w = watched.timeline.movies[0];
    if (!w) throw new Error('the movie should play');
    const t = (w.start + w.end) / 2;
    expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(watched.timeline, t));
    const text = JSON.stringify(file);
    expect(text).not.toContain('VID_');
    expect(text).not.toContain('cd'.repeat(32));
  });

  it('opens a keepsake saved before home movies, with no stills', () => {
    const { stills: _none, ...older } = toFile(
      layoutKeepsake(box(), themeFor('celebration')),
      (a) => `media/${a.id}.jpg`,
    );
    expect(openFile(JSON.parse(JSON.stringify(older))).ok).toBe(true);
  });
});
