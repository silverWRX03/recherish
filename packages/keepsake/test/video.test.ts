import { buildStory } from '@recherish/autobuilder';
import { type MovieWindow, REST } from '@recherish/engine';
import { createProject, type Project, parseProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { play } from '../src/keepsake.ts';
import { fingerprintOf, momentOf, onFilm, PICTURES_A_SECOND, toVideo } from '../src/video.ts';

const movie = (more: Partial<MovieWindow>): MovieWindow => ({
  nodeId: 'n',
  assetId: 'm',
  start: 10,
  end: 18,
  from: 0,
  to: 8,
  shownFrom: 5,
  shownTo: 20,
  ...more,
});

describe('a home movie in the TV video', () => {
  it('begins with the picture on at the first moment after its start', () => {
    // 10.01 s lies between picture 300 and 301, which is 0.0233 s into the movie.
    const { at, pictures } = onFilm(movie({ start: 10.01, end: 18.01 }), 0);
    expect(at).toBeCloseTo(301 / PICTURES_A_SECOND - 10.01, 9);
    // 301 to 540, and one more to stand on.
    expect(pictures).toBe(541 - 301 + 1);
  });

  it('loses no picture when it starts right on one', () => {
    for (let n = 0; n < 900; n++) {
      const start = n / PICTURES_A_SECOND;
      expect(onFilm(movie({ start, end: start + 8 }), 0).at).toBeCloseTo(0, 6);
    }
  });

  it('has a file of its own for each time it plays', () => {
    expect(onFilm(movie({}), 3)).toMatchObject({ movie: 'm.mp4', file: 'film-3.mp4' });
  });
});

describe('the TV video', () => {
  it('has a picture for every thirtieth of a second, to the very end', () => {
    const box = createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      now: '2026-12-22T09:00:00.000Z',
    });
    const keepsake = layoutKeepsake(box, themeFor('celebration'));
    const { duration } = play(keepsake).timeline;
    const { first, pictures, rest } = toVideo(keepsake);
    expect(first).toBe(0);
    expect(rest).toBe(7 * PICTURES_A_SECOND);
    expect(pictures / PICTURES_A_SECOND).toBeGreaterThanOrEqual(duration);
    expect((pictures - 1) / PICTURES_A_SECOND).toBeLessThan(duration);
  });
});

describe('a video that is told once', () => {
  it('stands on its last picture, lit, while the last note rings on', () => {
    for (const n of [0, 41, 89]) {
      expect(momentOf(900, 900 + n, 90)).toEqual({ at: 30, dark: 0 });
    }
    expect(momentOf(900, 899, 90)).toEqual(momentOf(900, 899));
  });
});

describe('a video that goes round and round', () => {
  const PICTURES = 9001;
  const { rest } = toVideo(
    layoutKeepsake(
      createProject({
        projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
        seed: 7,
        subjects: ['Emma'],
        occasion: 'graduation',
        now: '2026-12-22T09:00:00.000Z',
      }),
      themeFor('celebration'),
    ),
  );
  const resting = Array.from({ length: rest }, (_, n) => momentOf(PICTURES, PICTURES + n));

  it('tells the story as one that plays once does', () => {
    for (const n of [0, 1, 4321, PICTURES - 1]) {
      expect(momentOf(PICTURES, n)).toEqual({ at: n / PICTURES_A_SECOND, dark: 0 });
    }
  });

  it('rests on the last picture first, and changes places only in the dark', () => {
    const still = resting.slice(0, REST.still * PICTURES_A_SECOND);
    for (const { at, dark } of still) {
      expect(at).toBeCloseTo(PICTURES / PICTURES_A_SECOND, 5);
      expect(dark).toBe(0);
    }
    const jump = resting.findIndex(({ at }) => at === 0);
    expect(resting[jump - 1]?.dark).toBe(1);
    expect(resting[jump]?.dark).toBe(1);
    expect(resting.slice(jump).every(({ at }) => at === 0)).toBe(true);
  });

  it('comes back to the opening so gently that nobody sees where the next round begins', () => {
    const darks = [...resting.map(({ dark }) => dark), momentOf(PICTURES, 0).dark];
    for (const [n, dark] of darks.slice(1).entries()) {
      expect(Math.abs(dark - (darks[n] ?? 0))).toBeLessThan(0.05);
    }
    expect(darks.at(-2)).toBeLessThan(0.01);
  });
});

describe('the same story', () => {
  /** A box with three photos in it, the first with a note on its back. */
  function box(): Project {
    const project = createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      now: '2026-12-22T09:00:00.000Z',
    });
    const groupId = project.groups[0]?.id ?? 'root';
    for (const id of ['a', 'b', 'c']) {
      project.assets.push({
        id,
        type: 'image',
        path: `media/originals/${id}.jpg`,
        width: 1600,
        height: 1200,
        capturedAt: `201${id.charCodeAt(0) - 96}-06-01T12:00:00.000Z`,
        dateSource: 'exif',
      });
      project.nodes.push({
        id: `n-${id}`,
        kind: 'photo',
        assetId: id,
        groupId,
        transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
        quarterTurns: 0,
        ...(id === 'a' ? { back: { note: 'Her first day', inStory: true } } : {}),
      });
    }
    return buildStory(project);
  }
  const of = (project: Project, look = 'celebration') =>
    fingerprintOf(toVideo(layoutKeepsake(project, themeFor(look))));
  const changed = (change: (project: Project) => void) => {
    const project = structuredClone(box());
    change(project);
    return of(project);
  };

  it('is known again when the box is read back from the disk', async () => {
    const was = await of(box());
    expect(was).toMatch(/^[0-9a-f]{64}$/);
    const backwards = (what: unknown): unknown =>
      Array.isArray(what)
        ? what.map(backwards)
        : what && typeof what === 'object'
          ? Object.fromEntries(
              Object.entries(what)
                .reverse()
                .map(([k, v]) => [k, backwards(v)]),
            )
          : what;
    const saved = box();
    saved.meta.updatedAt = '2027-01-01T10:00:00.000Z';
    const read = parseProject(JSON.parse(JSON.stringify(backwards(saved))));
    if (!read.ok) throw new Error(read.problems.join());
    expect(await of(read.project)).toBe(was);
  });

  it('stays the same whatever is found out about a photo later', async () => {
    const video = toVideo(layoutKeepsake(box(), themeFor('celebration')));
    const was = await fingerprintOf(video);
    const { project } = video.keepsake.keepsake;
    project.partyMode.idleReturnSeconds += 30;
    for (const asset of project.assets) Object.assign(asset, { look: { sharp: 400 }, bundle: 3 });
    expect(await fingerprintOf(video)).toBe(was);
  });

  it('is another one once anything in it is changed', async () => {
    const all = await Promise.all([
      of(box()),
      of(box(), 'remembrance'),
      changed((p) => {
        const back = p.nodes.find((n) => n.id === 'n-a')?.back;
        if (back) back.note = 'Her very first day';
      }),
      changed((p) => {
        const node = p.nodes.find((n) => n.id === 'n-b');
        if (node) node.quarterTurns = 1;
      }),
      changed((p) => {
        const asset = p.assets.find((a) => a.id === 'c');
        if (asset) asset.path = 'media/originals/d.jpg';
      }),
    ]);
    expect(new Set(all).size).toBe(all.length);
  });
});
