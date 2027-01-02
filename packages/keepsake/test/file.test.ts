import { buildStory } from '@recherish/autobuilder';
import { type Heard, placements, rng, seekTo, type Timeline } from '@recherish/engine';
import { type Asset, createProject, type Node, type Project } from '@recherish/schema';
import { type Keepsake, layoutKeepsake, THEMES, themeFor, type Word } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { CHOSEN, madeUpSheet } from '../../engine/test/songSheets.ts';
import { spell } from '../../themes/test/spelledBox.ts';
import { cutMovies, fillPlayer, openFile, toFile } from '../src/file.ts';
import { type Beside, toFolder } from '../src/folder.ts';
import { play, prepare } from '../src/keepsake.ts';
import { fingerprintOf, PICTURES_A_SECOND, toVideo } from '../src/video.ts';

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

const PLAYER =
  '<title>x</title><script type="application/json" id="keepsake"></script><div id="root"></div>';

/** What the page of a folder has in it. */
function openPage(page: string) {
  const start = page.indexOf('id="keepsake">') + 'id="keepsake">'.length;
  const opened = openFile(JSON.parse(page.slice(start, page.indexOf('</script>'))));
  if (!opened.ok) throw new Error(opened.problem);
  return opened;
}
const placeOf = (b: Beside) => `media/${'file' in b ? b.file : b.to}`;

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

  it.each(THEMES.map((t) => t.id))(
    'plays back a life in %s with parts left to it, and one sport in the colors of two teams',
    (themeId) => {
      const b = box();
      const parts = [
        {},
        { favoriteId: 'soccer', colors: ['#1d4ed8', '#ffffff'] as [string, string] },
        { favoriteId: 'soccer', colors: ['#7a1f2b', '#f1c24b'] as [string, string] },
      ];
      const mixed: Project = {
        ...b,
        theme: { ...b.theme, themeId, madeFor: { soccer: 'clay' } },
        chapters: b.chapters.map((c, i) => ({ ...c, ...parts[i] })),
      };
      const { keepsake: drawn, timeline } = prepare(mixed, themeFor(themeId));
      const saved = JSON.parse(JSON.stringify(toFile(drawn, (a) => `media/${a.id}.jpg`)));
      const opened = openFile(saved);
      if (!opened.ok) throw new Error(opened.problem);
      const { line } = opened.played.keepsake;
      expect(line).toEqual(JSON.parse(JSON.stringify(drawn.line)));
      const teams = line?.favorites.filter((f) => f.id === 'soccer').map((f) => f.wears.team);
      expect(teams).toHaveLength(2);
      expect(teams?.[0]).not.toEqual(teams?.[1]);
      for (const t of [0, 4.4, timeline.duration * 0.6, timeline.duration])
        expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(timeline, t));
    },
  );

  it('carries whose handwriting it is, how old each print looks, and the pressed flowers', () => {
    const b = box();
    const sixties = b.assets.map((a) => ({
      ...a,
      ...(a.capturedAt
        ? { capturedAt: a.capturedAt.replace(/^20(\d)/, '19$1').replace(/^191/, '196') }
        : {}),
    }));
    const signed: Project = {
      ...b,
      assets: sixties,
      nodes: b.nodes.map((n) => {
        const { back } = n;
        if (!back?.note) return n;
        return { ...n, back: { ...back, author: back.inStory ? 'Grandma' : 'Secret Friend' } };
      }),
    };
    const drawn = layoutKeepsake(signed, themeFor('remembrance'));
    expect(drawn.hands?.has('grandma')).toBe(true);
    expect(drawn.aged?.size).toBeGreaterThan(0);
    expect(drawn.flowers?.length).toBeGreaterThan(0);
    const text = JSON.stringify(toFile(drawn, (a) => `media/${a.id}.jpg`));
    // Who wrote what stays in the box is nobody's business.
    expect(text.toLowerCase()).not.toContain('secret friend');
    const opened = openFile(JSON.parse(text));
    if (!opened.ok) throw new Error(opened.problem);
    const { keepsake: read } = opened.played;
    expect(read.hands?.get('grandma')).toBe(drawn.hands?.get('grandma'));
    expect(read.flowers).toEqual(drawn.flowers);
    const shown = drawn.project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId]));
    for (const id of shown) expect(read.aged?.get(id)).toEqual(drawn.aged?.get(id));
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

  /** The movie in the story twice, a scene each time. */
  const scenes = (...parts: [from: number, to: number][]): Keepsake => {
    const nodes = keepsake.project.nodes.flatMap((n): Project['nodes'] =>
      n.kind === 'video'
        ? parts.map(([startSec, endSec], i) => ({
            ...n,
            id: `scene-${i}`,
            videoPart: { startSec, endSec },
          }))
        : [n],
    );
    const film = keepsake.project.nodes.find((n) => n.kind === 'video')?.id;
    const stops = keepsake.project.camera.stops.flatMap((s) =>
      s.target.kind === 'node' && s.target.nodeId === film
        ? parts.map((_, i) => ({
            ...s,
            id: `s-scene-${i}`,
            target: { kind: 'node' as const, nodeId: `scene-${i}` },
          }))
        : [s],
    );
    const camera = { ...keepsake.project.camera, stops };
    return { ...keepsake, project: { ...keepsake.project, nodes, camera } };
  };
  const shownOf = (k: Keepsake) =>
    k.project.nodes.flatMap((n) => (n.kind === 'video' ? [[n.id, n.assetId, n.videoPart]] : []));

  it('keeps one file for two scenes that overlap', () => {
    const { keepsake: cut, parts } = cutMovies(scenes([4.5, 9], [7, 26.5]));
    expect([...parts]).toEqual([['v0', { startSec: 4.5, endSec: 26.5 }]]);
    expect(shownOf(cut)).toEqual([
      ['scene-0', 'v0', { startSec: 0, endSec: 4.5 }],
      ['scene-1', 'v0', { startSec: 2.5, endSec: 22 }],
    ]);
    expect(cut.project.assets.find((a) => a.id === 'v0')?.durationSec).toBe(22);
  });

  it('keeps a file for each of two scenes, and nothing of what lies between them', () => {
    // The later one comes first in the story.
    const { keepsake: cut, parts } = cutMovies(scenes([20, 26.5], [4.0004, 9]));
    expect([...parts]).toEqual([
      ['v0', { startSec: 4, endSec: 9 }],
      ['v0-2', { startSec: 20, endSec: 26.5 }],
    ]);
    const [late, early] = shownOf(cut);
    expect(late).toEqual(['scene-0', 'v0-2', { startSec: 0, endSec: 6.5 }]);
    expect(early?.[1]).toBe('v0');
    expect(cut.project.assets.filter((a) => a.type === 'video').map((a) => a.durationSec)).toEqual([
      5, 6.5,
    ]);
    const { beside } = toFolder(scenes([20, 26.5], [4.0004, 9]), PLAYER, 'For Emma');
    expect(beside.filter((b) => b.kind !== 'photo')).toEqual([
      { kind: 'movie', name: 'v0.mp4', from: 4000, to: 9000, file: 'v0.mp4' },
      { kind: 'still', name: 'v0.mp4', to: 'v0-still.jpg', scene: 4000 },
      { kind: 'movie', name: 'v0.mp4', from: 20000, to: 26500, file: 'v0-2.mp4' },
      { kind: 'still', name: 'v0.mp4', to: 'v0-2-still.jpg', scene: 20000 },
    ]);
  });

  it('has only the still of a movie that lies beside the line and never plays', () => {
    const { camera } = keepsake.project;
    const film = keepsake.project.nodes.find((n) => n.kind === 'video')?.id;
    const stops = camera.stops.filter((s) => s.target.kind !== 'node' || s.target.nodeId !== film);
    const quiet = { ...keepsake.project, camera: { ...camera, stops } };
    const { page, beside } = toFolder({ ...keepsake, project: quiet }, PLAYER, 'For Emma');
    expect(beside.filter((b) => b.kind !== 'photo')).toEqual([
      { kind: 'still', name: 'v0.mp4', to: 'v0-still.jpg' },
    ]);
    const { played, media } = openPage(page);
    expect(played.timeline.movies).toEqual([]);
    expect(media.picture('v0')).toBe('media/v0-still.jpg');
  });

  it('says what lies beside the page, and calls it what the page does', () => {
    const assets = keepsake.project.assets.map((a) =>
      a.id === 'a0003' ? { ...a, path: 'media/originals/a0003.tiff' } : a,
    );
    const scanned = { ...keepsake, project: { ...keepsake.project, assets } };
    const { page, beside } = toFolder(scanned, PLAYER, 'For Emma');
    expect(beside.filter((b) => b.kind !== 'photo')).toEqual([
      { kind: 'movie', name: 'v0.mp4', from: 1000, to: 9000, file: 'v0.mp4' },
      { kind: 'still', name: 'v0.mp4', to: 'v0-still.jpg' },
    ]);
    expect(beside).toContainEqual({ kind: 'photo', name: 'a0003.tiff', to: 'a0003.jpg' });
    expect(beside).toHaveLength(new Set(beside.map((b) => JSON.stringify(b))).size);
    expect(beside.filter((b) => b.kind === 'photo' && !/^[\w-]+\.jpg$/.test(b.to))).toEqual([]);
    const opened = openPage(page);
    const { project } = opened.played.keepsake;
    const asked = project.assets.flatMap((a) =>
      a.type === 'video' ? [a.path, opened.media.picture(a.id)] : [a.path],
    );
    const there = beside.map(placeOf);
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

describe('what is heard in a keepsake', () => {
  const HEARD = 41.25;
  const KEPT = 37.625;
  const TOO_FAINT = -29.5;

  /** Emma's box: a message for everybody, one that is kept, one of unknown length, and three home movies. */
  function spoken(): Project {
    const p = box();
    const [, , a, b, c, d] = p.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
    const voice = (id: string, more: Partial<Asset>): Asset => ({
      id,
      type: 'audio',
      path: `media/originals/${id}.wav`,
      originalName: `${id} from Aunt Vera.wav`,
      dateSource: 'unknown',
      contentHash: 'ef'.repeat(32),
      ...more,
    });
    const movie = (id: string, year: number, more: Partial<Asset> = {}): Asset => ({
      id,
      type: 'video',
      path: `media/originals/${id}.mp4`,
      width: 1280,
      height: 720,
      durationSec: 30,
      capturedAt: `${year}-07-04T12:00:00.000Z`,
      dateSource: 'exif',
      ...more,
    });
    const back = new Map([
      [a?.id, { voiceAssetId: 'heard', inStory: true }],
      [
        b?.id,
        { voiceAssetId: 'kept', note: 'For you alone.', author: 'Aunt Vera', inStory: false },
      ],
      [c?.id, { voiceAssetId: 'endless', note: 'Said by Grandpa.', inStory: true }],
      [d?.id, { voiceAssetId: 'both', note: 'And written down too.', inStory: true }],
    ]);
    const told = buildStory({
      ...p,
      assets: [
        ...p.assets,
        voice('heard', { durationSec: HEARD, loud: { lufs: TOO_FAINT, peak: -8.5 } }),
        voice('kept', { durationSec: KEPT, loud: { lufs: -23.75 } }),
        voice('endless', {}),
        voice('both', { durationSec: 6, loud: { lufs: -14 } }),
        movie('loud', 2011, { loud: { lufs: -8 } }),
        movie('faint', 2014, { loud: { lufs: -44 } }),
        movie('off', 2017, { loud: { lufs: -44 } }),
      ],
      nodes: p.nodes.map((n) => (back.has(n.id) ? { ...n, back: back.get(n.id) } : n)),
    });
    const nodes = told.nodes.map((n) =>
      n.kind === 'video' && n.assetId === 'off' ? { ...n, silent: true } : n,
    );
    return { ...told, nodes };
  }

  it.each(['celebration', 'family-table', 'remembrance'])(
    'sounds in the folder and in the video as it does in Watch: %s',
    (look) => {
      const { keepsake, timeline } = prepare(spoken(), themeFor(look));
      const { page, beside } = toFolder(keepsake, PLAYER, 'For Emma');
      const { played, media } = openPage(page);
      expect(timeline.messages.map((m) => m.assetId).sort()).toEqual(['both', 'heard']);
      expect(played.timeline.messages).toEqual(timeline.messages);
      expect(played.timeline.sounds).toHaveLength(4);
      // A movie begins at 0 in its folder, and all else is the same.
      const same = (list: readonly Heard[]) =>
        list.map((h) => (h.kind === 'movie' ? { ...h, from: 0 } : h));
      expect(same(played.timeline.sounds)).toEqual(same(timeline.sounds));
      expect(media.sound('heard')).toBe('media/heard.m4a');
      expect(media.sound('kept')).toBeNull();
      expect(media.sound('a0001')).toBeNull();

      const video = toVideo(keepsake);
      expect(video.beside).toEqual(beside);
      expect(video.stands).toBe(0);
      expect(video.sounds).toEqual(
        played.timeline.sounds.map((h) => ({
          file: `${h.source}.${h.kind === 'movie' ? 'mp4' : 'm4a'}`,
          from: h.from,
          start: h.start,
          lasts: h.end - h.start,
          loud: h.loud,
        })),
      );
      const there = new Set(beside.map(placeOf));
      expect(video.sounds.filter((s) => !there.has(`media/${s.file}`))).toEqual([]);
    },
  );

  /** Two of our songs, and one the family dropped on the table, as `songsFor` hands them in. */
  function told(look: string) {
    const p = spoken();
    const own: Asset = {
      id: 'their-song',
      type: 'audio',
      path: 'media/originals/their-song.mp3',
      originalName: 'Our Wedding Dance.mp3',
      durationSec: 200,
      dateSource: 'unknown',
      loud: { lufs: -26 },
    };
    const songs = [
      { ...madeUpSheet(4, { ...CHOSEN, suits: ['light'] }), id: 'warm/morning' },
      { ...madeUpSheet(5, { ...CHOSEN, suits: ['quiet'] }), id: 'warm/evening' },
      { ...madeUpSheet(6, { ...CHOSEN, own: true }), id: own.id, madeBy: 'Somebody' },
    ];
    const box = { ...p, assets: [...p.assets, own] };
    return prepare(box, themeFor(look), undefined, songs);
  }

  it.each(['celebration', 'family-table', 'remembrance'])(
    'takes the songs along that are heard, under names that say nothing: %s',
    (look) => {
      const { keepsake, timeline } = told(look);
      const sung = timeline.sounds.filter((s) => s.kind === 'song');
      expect(sung.at(-1)?.source).toBe('their-song');
      const { page, beside } = toFolder(keepsake, PLAYER, 'For Emma');
      const { played, media } = openPage(page);
      expect(played.timeline.sounds.filter((s) => s.kind === 'song')).toEqual(sung);

      const files = beside.flatMap((b) => ('file' in b && b.file.startsWith('song-') ? [b] : []));
      expect(files).toHaveLength(new Set(sung.map((s) => s.source)).size);
      expect(files.at(-1)).toEqual({
        kind: 'sound',
        name: 'their-song.mp3',
        file: `song-${files.length}.m4a`,
        louder: 6,
      });
      for (const b of files.slice(0, -1)) {
        expect(b).toEqual({ kind: 'song', set: 'warm', song: expect.any(String), file: b.file });
      }
      const there = new Set(beside.map(placeOf));
      for (const s of sung) expect(there).toContain(media.sound(s.source));
      expect(page).not.toContain('Wedding Dance');
      expect(page).not.toContain('Somebody');

      // In the video the last picture stands until the last note has rung out.
      const { pictures, stands, sounds } = toVideo(keepsake);
      const end = Math.max(...sounds.map((s) => s.start + s.lasts));
      expect(stands === 0 || stands >= 10).toBe(true);
      expect((pictures + stands) / PICTURES_A_SECOND).toBeGreaterThanOrEqual(end);
      expect(stands / PICTURES_A_SECOND).toBeLessThan(5);
      expect(sounds.filter((s) => !there.has(`media/${s.file}`))).toEqual([]);
    },
  );

  it('opens a folder made before there was any sound', () => {
    const { keepsake } = prepare(box(), themeFor('celebration'));
    const { page } = toFolder(keepsake, PLAYER, 'For Emma');
    expect(page).not.toMatch(/"songs"|"loud"|"silent"/);
    expect(openPage(page).played.timeline.sounds).toEqual([]);
  });

  it('has louder copies of what is too faint, and none of the sound of a movie that is off', () => {
    const { beside } = toFolder(prepare(spoken(), themeFor('family-table')).keepsake, PLAYER, '');
    expect(beside.filter((b) => b.kind === 'sound' || b.kind === 'movie')).toEqual(
      expect.arrayContaining([
        { kind: 'sound', name: 'heard.wav', file: 'heard.m4a', louder: 9.5 },
        { kind: 'sound', name: 'both.wav', file: 'both.m4a' },
        expect.objectContaining({ kind: 'movie', file: 'faint.mp4', louder: 12 }),
        expect.objectContaining({ kind: 'movie', file: 'off.mp4', silent: true }),
      ]),
    );
    expect(beside.filter((b) => b.kind === 'sound')).toHaveLength(2);
    const plain = beside.find((b) => b.kind === 'movie' && b.file === 'loud.mp4');
    expect(plain).not.toHaveProperty('louder');
    expect(plain).not.toHaveProperty('silent');
  });

  it.each(['celebration', 'family-table', 'remembrance'])(
    'leaves nothing of a message that is kept: no name, no path, no length: %s',
    async (look) => {
      const p = spoken();
      const { keepsake } = prepare(p, themeFor(look));
      const folder = toFolder(keepsake, PLAYER, 'For Emma');
      const video = toVideo(keepsake);
      for (const text of [JSON.stringify(folder), JSON.stringify(video)]) {
        expect(text).toContain('heard');
        for (const secret of ['kept', String(KEPT), '-23.75', 'For you alone', 'Aunt Vera'])
          expect(text).not.toContain(secret);
        // Nor of one that can't be played, or whatever else is known about them.
        for (const known of ['endless', 'ef'.repeat(32), '-8.5']) expect(text).not.toContain(known);
        expect(text).toContain('Said by Grandpa.');
      }
      // And whether there is one at all makes no difference.
      const without: Project = {
        ...p,
        assets: p.assets.filter((a) => a.id !== 'kept'),
        nodes: p.nodes.map((n) => {
          if (n.back?.voiceAssetId !== 'kept') return n;
          const { voiceAssetId: _, ...back } = n.back;
          return { ...n, back };
        }),
      };
      const other = prepare(without, themeFor(look)).keepsake;
      expect(toFolder(other, PLAYER, 'For Emma')).toEqual(folder);
      expect(await fingerprintOf(toVideo(other))).toBe(await fingerprintOf(video));
    },
  );

  it('is another video once anything that is heard is changed', async () => {
    const of = (change: (p: Project) => void) => {
      const p = structuredClone(spoken());
      change(p);
      return fingerprintOf(toVideo(prepare(p, themeFor('family-table')).keepsake));
    };
    const back = (p: Project, voice: string) =>
      p.nodes.find((n) => n.back?.voiceAssetId === voice)?.back;
    const all = await Promise.all([
      of(() => undefined),
      of((p) => {
        const said = back(p, 'heard');
        if (said) said.inStory = false;
      }),
      of((p) => {
        const said = back(p, 'heard');
        if (said) said.voiceAssetId = 'both';
      }),
      of((p) => {
        for (const n of p.nodes) if (n.kind === 'video') n.silent = true;
      }),
      of((p) => {
        for (const a of p.assets) if (a.id === 'loud') a.loud = { lufs: -9 };
      }),
    ]);
    expect(new Set(all).size).toBe(all.length);
  });
});
