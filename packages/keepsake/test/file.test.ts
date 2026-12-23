import { buildStory } from '@recherish/autobuilder';
import { placements, rng, seekTo, type Timeline } from '@recherish/engine';
import { type Asset, createProject, type Node, type Project } from '@recherish/schema';
import { type Keepsake, layoutKeepsake, themeFor, type Word } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { spell } from '../../themes/test/spelledBox.ts';
import { cutMovies, fillPlayer, openFile, toFile } from '../src/file.ts';
import { toFolder } from '../src/folder.ts';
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

  it.each(['party', 'golden-hour', 'postcards'])(
    'plays a name made of photos on the ground of %s, as Watch did',
    (look) => {
      const spelled = spell(look);
      const opened = openFile(
        JSON.parse(JSON.stringify(toFile(spelled, (a) => `media/${a.id}.jpg`))),
      );
      if (!opened.ok) throw new Error(opened.problem);
      const { line } = opened.played.keepsake;
      expect(line).toEqual(JSON.parse(JSON.stringify(spelled.line)));
      const watched = play(spelled).timeline;
      for (const t of [0, 4, watched.duration * 0.6, watched.duration])
        expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(watched, t));
    },
  );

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

  describe('with everything a box can know written in it', () => {
    // Each of these is in the box, and none of it is ever shown.
    const SECRETS = {
      when: 'the summer Dad left',
      birthday: '2008-05-12',
      since: '1999-06-05',
      until: '2025-02-03',
      made: '2026-12-21',
      saved: '2026-12-22',
      second: ':14.159',
      box: 'Surprise for Emma',
      caption: 'at 12 Elm Street',
      skin: '#8a5a3c',
      note: 'Kept between us.',
      author: 'Aunt Vera',
      written: '2026-11-30',
      name: 'IMG_',
      hash: 'ab'.repeat(32),
      mark: '0123456789abcdef',
      later: 'not thought of yet',
    };
    const later = { later: SECRETS.later };

    function full(favoriteId?: string): Project {
      const p = withMovie();
      return {
        ...p,
        ...later,
        meta: {
          ...p.meta,
          title: SECRETS.box,
          since: SECRETS.since,
          until: SECRETS.until,
          updatedAt: `${SECRETS.saved}T09:00:00.000Z`,
          ...later,
        },
        theme: {
          ...p.theme,
          ...(favoriteId ? { favoriteId } : {}),
          dress: { skin: SECRETS.skin },
          ...later,
        },
        assets: p.assets.map((a, i) => ({
          ...a,
          capturedAt: `${a.capturedAt?.slice(0, 16)}${SECRETS.second}Z`,
          ...(i % 3 ? {} : { when: { words: SECRETS.when } }),
          look: { sharp: 412.5, mark: SECRETS.mark },
          bundle: 3,
          ...later,
        })),
        groups: p.groups.map((g) => ({ ...g, ...later })),
        chapters: p.chapters.map((c) => ({ ...c, named: true, ...later })),
        nodes: p.nodes.map((n): Node => {
          const back = n.back && {
            ...n.back,
            writtenAt: SECRETS.written,
            ...(n.back.inStory ? {} : { author: SECRETS.author }),
            ...later,
          };
          return { ...n, caption: SECRETS.caption, ...(back ? { back } : {}), ...later };
        }),
      } as Project;
    }

    it.each([
      ['celebration', undefined],
      ['family-table', undefined],
      ['remembrance', undefined],
      // Drawn by a ball, which has nobody in it whose skin could be seen.
      ['celebration', 'soccer'],
    ])('says none of what stays home, and plays the very same story: %s %s', (look, favorite) => {
      const { keepsake: laid, timeline } = prepare(full(favorite), themeFor(look));
      expect(Boolean(laid.line)).toBe(Boolean(favorite));
      const text = JSON.stringify(toFile(laid, (a) => `media/${a.id}.jpg`));
      expect(Object.entries(SECRETS).filter(([, secret]) => text.includes(secret))).toEqual([]);

      const opened = openFile(JSON.parse(text));
      if (!opened.ok) throw new Error(opened.problem);
      const { played } = opened;
      const times = ({ duration, stopTimes, chapterTimes, movies }: Timeline) => {
        return { duration, stopTimes, chapterTimes, movies };
      };
      expect(times(played.timeline)).toEqual(times(timeline));
      expect(timeline.movies).toHaveLength(1);
      for (let t = 0; t <= timeline.duration; t += 0.7) {
        expect(seekTo(played.timeline, t)).toEqual(seekTo(timeline, t));
      }
      // Every print is in its place, the same way up, with the same words on it.
      const seen = ({ project }: Keepsake) =>
        project.nodes.map((n) => [
          n.id,
          n.quarterTurns,
          n.kind === 'note' ? [n.text, n.style] : n.assetId,
          n.back?.inStory ? [n.back.note, n.back.author] : null,
          project.chapters.find((c) => c.id === n.chapterId)?.title,
          project.chapters.find((c) => c.id === n.chapterId)?.subtitle,
        ]);
      expect(seen(played.keepsake)).toEqual(seen(laid));
      expect(placements(played.keepsake.project)).toEqual(placements(laid.project));
      expect(played.keepsake.words).toEqual(laid.words);
      // As it is written down, where -0 is 0.
      expect(played.keepsake.line).toEqual(laid.line && JSON.parse(JSON.stringify(laid.line)));
    });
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

  it('holds only the part that plays, and plays it at the same moments', () => {
    const { keepsake: cut, parts } = cutMovies(keepsake);
    expect([...parts]).toEqual([['v0', { startSec: 1, endSec: 9 }]]);
    const opened = openFile(JSON.parse(JSON.stringify(toFile(cut, (a) => `media/${a.id}.mp4`))));
    if (!opened.ok) throw new Error(opened.problem);
    const [whole, short] = [play(keepsake).timeline, opened.played.timeline];
    const w = whole.movies[0];
    if (!w) throw new Error('the movie should play');
    expect(short.movies).toEqual([{ ...w, from: 0, to: 8 }]);
    // Everything else is as in Watch at every moment, and the movie is a second further back.
    expect(short.duration).toBe(whole.duration);
    for (let t = 0; t <= whole.duration; t += 1.7) {
      const [want, got] = [seekTo(whole, t), seekTo(short, t)];
      const movies = Object.entries(want.movies).map(([id, m]) => [id, { ...m, time: m.time - 1 }]);
      expect(got).toEqual({ ...want, movies: Object.fromEntries(movies) });
    }
  });

  it('keeps one file for a movie that is in the story twice', () => {
    const nodes = keepsake.project.nodes.flatMap((n): Project['nodes'] =>
      n.kind === 'video'
        ? [
            { ...n, videoPart: { startSec: 4.0004, endSec: 9 } },
            { ...n, id: 'again', videoPart: { startSec: 20, endSec: 26.5 } },
          ]
        : [n],
    );
    const twice = { ...keepsake, project: { ...keepsake.project, nodes } };
    const { keepsake: cut, parts } = cutMovies(twice);
    expect(parts.get('v0')).toEqual({ startSec: 4, endSec: 26.5 });
    const shown = cut.project.nodes.flatMap((n) => (n.kind === 'video' ? [n.videoPart] : []));
    expect(shown[0]?.startSec).toBeCloseTo(0.0004);
    expect(shown[1]).toEqual({ startSec: 16, endSec: 22.5 });
    expect(cut.project.assets.find((a) => a.id === 'v0')?.durationSec).toBe(22.5);
  });

  it('says what lies beside the page, and calls it what the page does', () => {
    const player =
      '<title>x</title><script type="application/json" id="keepsake"></script><div id="root"></div>';
    const assets = keepsake.project.assets.map((a) =>
      a.id === 'a0003' ? { ...a, path: 'media/originals/a0003.tiff' } : a,
    );
    const scanned = { ...keepsake, project: { ...keepsake.project, assets } };
    const { page, beside } = toFolder(scanned, player, 'For Emma');
    expect(beside.filter((b) => b.kind !== 'photo')).toEqual([
      { kind: 'movie', name: 'v0.mp4', from: 1000, to: 9000, file: 'v0.mp4' },
      { kind: 'still', name: 'v0.mp4', to: 'v0-still.jpg' },
    ]);
    expect(beside).toContainEqual({ kind: 'photo', name: 'a0003.tiff', to: 'a0003.jpg' });
    expect(beside).toHaveLength(new Set(beside.map((b) => JSON.stringify(b))).size);
    expect(beside.filter((b) => b.kind === 'photo' && !/^[\w-]+\.jpg$/.test(b.to))).toEqual([]);
    const start = page.indexOf('id="keepsake">') + 'id="keepsake">'.length;
    const opened = openFile(JSON.parse(page.slice(start, page.indexOf('</script>'))));
    if (!opened.ok) throw new Error(opened.problem);
    const { project } = opened.played.keepsake;
    const asked = project.assets.flatMap((a) =>
      a.type === 'video' ? [a.path, opened.media.picture(a.id)] : [a.path],
    );
    const there = beside.map((b) => `media/${b.kind === 'movie' ? b.file : b.to}`);
    expect(asked.sort()).toEqual(there.sort());
  });

  it('opens a keepsake saved before home movies, with no stills', () => {
    const { stills: _none, ...older } = toFile(
      layoutKeepsake(box(), themeFor('celebration')),
      (a) => `media/${a.id}.jpg`,
    );
    expect(openFile(JSON.parse(JSON.stringify(older))).ok).toBe(true);
  });
});
