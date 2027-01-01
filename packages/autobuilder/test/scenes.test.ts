import { compile, moviePart, placementBounds, placements, rng } from '@recherish/engine';
import {
  type Asset,
  assertProject,
  createProject,
  type Node,
  type Project,
} from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  anotherScene,
  buildStory,
  changeLid,
  chooseScene,
  hasAnother,
  leaveOut,
  moveTo,
  nodeId,
  putBack,
  putIn,
  sceneIn,
  soundOff,
  toItsPlace,
  UNSURE,
  writeWhen,
} from '../src/index.ts';

type MoviePrint = Extract<Node, { kind: 'video' }>;

function photos(label: string, count: number, years: [number, number]): Asset[] {
  const r = rng(9, label);
  return Array.from({ length: count }, (_, i) => ({
    id: `${label}${String(i).padStart(3, '0')}`,
    type: 'image',
    path: `media/originals/${label}${i}.jpg`,
    originalName: `${label}_${i}.jpg`,
    width: 4032,
    height: 3024,
    capturedAt: new Date(
      Date.UTC(years[0], 0, 2) + r.next() * (years[1] - years[0] + 0.98) * 31.5e9,
    ).toISOString(),
    dateSource: 'exif',
  }));
}

/** Two hours of tape, filmed one afternoon. */
const tape: Asset = {
  id: 'tape',
  type: 'video',
  path: 'media/originals/tape.avi',
  originalName: 'tape.avi',
  width: 720,
  height: 576,
  durationSec: 7200,
  capturedAt: '2012-07-14T15:00:00.000Z',
  dateSource: 'exif',
};

function box(assets: Asset[], birthday?: string): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...(birthday ? { birthday } : {}),
    now: '2026-12-23T21:00:00.000Z',
  });
  return buildStory({ ...p, assets });
}

const FIRST = nodeId(tape);
const start = box([...photos('a', 60, [2008, 2015]), tape]);
const movie = (p: Project, id: string) => p.nodes.find((n) => n.id === id) as MoviePrint;
const scenes = (p: Project) => p.nodes.filter((n): n is MoviePrint => n.kind === 'video');
const stopsAt = (p: Project) =>
  p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
const add = (p: Project, more: Asset[]) => {
  const next = buildStory({ ...p, assets: [...p.assets, ...more] });
  assertProject(next);
  expect(buildStory(next)).toStrictEqual(next);
  return next;
};
function another(p: Project, id: string): { p: Project; id: string } {
  const made = anotherScene(p, id);
  if (!made) throw new Error('no other scene');
  assertProject(made.project);
  return { p: made.project, id: made.nodeId };
}

describe('the scene of a movie', () => {
  it('stays inside the movie, a second at least and ten minutes at most', () => {
    expect(sceneIn(7200, { startSec: -4, endSec: 12.3456 })).toEqual({
      startSec: 0,
      endSec: 12.345,
    });
    expect(sceneIn(7200, { startSec: 100, endSec: 5000 })).toEqual({ startSec: 100, endSec: 700 });
    expect(sceneIn(7200, { startSec: 100, endSec: 100.2 })).toEqual({ startSec: 100, endSec: 101 });
    expect(sceneIn(60, { startSec: 59.8, endSec: 70 })).toEqual({ startSec: 59, endSec: 60 });
    // A Live Photo's movie.
    expect(sceneIn(0.8, { startSec: 0.3, endSec: 4 })).toEqual({ startSec: 0, endSec: 0.8 });
  });

  it('is on the print, and nothing about the movie changes', () => {
    const p = chooseScene(start, FIRST, { startSec: 3600, endSec: 3790 });
    assertProject(p);
    expect(movie(p, FIRST).videoPart).toEqual({ startSec: 3600, endSec: 3790 });
    expect(p.assets).toBe(start.assets);
    expect(chooseScene(p, FIRST, { startSec: 3600, endSec: 3790 })).toBe(p);
    expect(chooseScene(p, 'n-a000', { startSec: 0, endSec: 9 })).toBe(p);
  });

  it('is none again when somebody takes it back, as if nobody had ever chosen', () => {
    const p = chooseScene(start, FIRST, { startSec: 3600, endSec: 3790 });
    const back = chooseScene(p, FIRST, undefined);
    assertProject(back);
    expect(movie(back, FIRST)).not.toHaveProperty('videoPart');
    expect(compile(back).movies).toEqual(compile(start).movies);
    expect(chooseScene(back, FIRST, undefined)).toBe(back);
  });

  it('is in the story from then on, also among many other movies', () => {
    const others = photos('m', 300, [2008, 2015]).map(
      (a): Asset => ({ ...a, type: 'video', durationSec: 40 }),
    );
    const many = box([...photos('a', 60, [2008, 2015]), ...others, tape]);
    const quiet = scenes(many).find((n) => !stopsAt(many).includes(n.id)) as MoviePrint;
    const p = chooseScene(many, quiet.id, { startSec: 12, endSec: 30 });
    expect(stopsAt(p)).toContain(quiet.id);
    expect(stopsAt(add(p, photos('b', 200, [2008, 2020])))).toContain(quiet.id);
  });

  it('makes the story that much longer when it is ten minutes long', () => {
    const p = chooseScene(start, FIRST, { startSec: 60, endSec: 9999 });
    const longer = compile(p).duration - compile(start).duration;
    expect(longer).toBeCloseTo(600 - 8, 0);
  });
});

describe('another scene', () => {
  const chosen = chooseScene(start, FIRST, { startSec: 3000, endSec: 3020 });
  const two = another(chosen, FIRST);

  it('is a second print of the movie beside the first, with the scene that comes next', () => {
    const [a, b] = [movie(two.p, FIRST), movie(two.p, two.id)];
    expect(b.assetId).toBe(a.assetId);
    expect([b.groupId, b.chapterId]).toEqual([a.groupId, a.chapterId]);
    expect(b.videoPart).toEqual({ startSec: 3020, endSec: 3028 });
    expect(two.p.assets).toBe(start.assets);
    const placed = placements(two.p);
    const [p, q] = [FIRST, two.id].map((id) => placed.get(id)) as [never, never];
    const [m, n] = [placementBounds(p), placementBounds(q)];
    // Side by side: neither hides the other, and nothing else has moved.
    const over = Math.min(m.maxX, n.maxX) - Math.max(m.minX, n.minX);
    const above = Math.min(m.maxY, n.maxY) - Math.max(m.minY, n.minY);
    expect(Math.min(over, above)).toBeLessThan(60);
    for (const o of chosen.nodes) if (o.id !== two.id) expect(two.p.nodes).toContain(o);
  });

  it('plays its own scene in the story, one after the other as they happened', () => {
    const earlier = chooseScene(two.p, two.id, { startSec: 600, endSec: 612 });
    for (const p of [two.p, earlier]) {
      const mine = compile(p).movies.filter((m) => m.assetId === tape.id);
      expect(mine).toHaveLength(2);
      expect(mine[1]?.from).toBeGreaterThan(mine[0]?.from as number);
      for (const m of mine) {
        const { startSec, endSec } = moviePart(movie(p, m.nodeId), tape);
        expect([m.from, m.to]).toEqual([startSec, endSec]);
        expect(m.end - m.start).toBeCloseTo(endSec - startSec, 6);
      }
    }
  });

  it('begins where the scene before it really ends, and ends in a pause itself', () => {
    const talk = { ...tape, loud: { lufs: -20, pauses: [9.75, 16.5, 19.25] } };
    const said = another(box([talk, ...photos('a', 12, [2010, 2014])]), FIRST);
    // The first one plays from 1 to 10, for the pause at 9.75. Eight seconds on somebody is in the middle of a word.
    expect(movie(said.p, said.id).videoPart).toEqual({ startSec: 10, endSec: 16.75 });
  });

  it('goes on to a third, and stops when all of the movie lies there', () => {
    const three = another(two.p, two.id);
    expect(movie(three.p, three.id).videoPart).toEqual({ startSec: 3028, endSec: 3036 });
    expect(scenes(three.p)).toHaveLength(3);
    // The last scene of a movie has only what comes before it.
    const last = another(chooseScene(start, FIRST, { startSec: 7000, endSec: 7199.5 }), FIRST);
    expect(movie(last.p, last.id).videoPart).toEqual({ startSec: 0, endSec: 8 });
    const short = box([{ ...tape, durationSec: 9 }]);
    expect(hasAnother(short, FIRST)).toBe(false);
    expect(anotherScene(short, FIRST)).toBeUndefined();
    expect(hasAnother(start, 'n-a000')).toBe(false);
  });

  it('is still there, with its scene and without its sound, when photos come in', () => {
    const quiet = soundOff(chooseScene(two.p, two.id, { startSec: 90, endSec: 95 }), two.id);
    const next = add(quiet, photos('b', 100, [2016, 2026]));
    expect(scenes(next)).toHaveLength(2);
    const [a, b] = [movie(next, FIRST), movie(next, two.id)];
    expect(a.videoPart).toEqual({ startSec: 3000, endSec: 3020 });
    expect(a.silent).toBeUndefined();
    expect(b.videoPart).toEqual({ startSec: 90, endSec: 95 });
    expect(b.silent).toBe(true);
    expect(b.groupId).toBe(a.groupId);
    expect(movie(soundOff(next, two.id), two.id).silent).toBeUndefined();
  });

  it('is never counted as a photo: the parts are the same with ten of them', () => {
    let p = two.p;
    for (let k = 0; k < 9; k++) p = another(p, FIRST).p;
    expect(scenes(p)).toHaveLength(11);
    const more = photos('b', 3, [2012, 2012]);
    const parts = (q: Project) => q.chapters.map((c) => [c.id, c.title, c.startDate, c.endDate]);
    expect(parts(add(p, more))).toEqual(parts(add(start, more)));
  });

  it('goes along when the lid or the date says that the movie belongs elsewhere', () => {
    const lid = { subjects: ['Emma'], occasion: 'graduation' as const, birthday: '2008-05-12' };
    const told = changeLid(two.p, lid);
    assertProject(told);
    expect(scenes(told)).toHaveLength(2);
    expect(movie(told, two.id).groupId).toBe(movie(told, FIRST).groupId);

    const reading = { today: '2026-12-23', dayFirst: false };
    const dated = toItsPlace(writeWhen(two.p, tape.id, 'June 2008', reading), two.id);
    assertProject(dated);
    expect(movie(dated, FIRST).groupId).not.toBe(movie(two.p, FIRST).groupId);
    expect(movie(dated, two.id).groupId).toBe(movie(dated, FIRST).groupId);
  });

  it('stays where a hand put it, and out of the story when it was left out', () => {
    const other = two.p.chapters.find((c) => c.groupId !== movie(two.p, FIRST).groupId);
    const put = add(putIn(two.p, two.id, other?.groupId as string), photos('c', 3, [2010, 2011]));
    expect(movie(put, two.id).groupId).toBe(other?.groupId);
    expect(movie(put, FIRST).groupId).toBe(movie(two.p, FIRST).groupId);

    const at = { x: 40, y: 50, scale: 1, rotationDeg: 0 };
    const moved = moveTo(two.p, FIRST, movie(two.p, FIRST).groupId, at);
    expect(movie(another(moved, FIRST).p, FIRST).transform).toBe(movie(moved, FIRST).transform);

    // Each by itself: the first one out, the second one in, and the other way round.
    for (const [out, stays] of [
      [FIRST, two.id],
      [two.id, FIRST],
    ] as const) {
      const left = add(leaveOut(two.p, out), photos('c', 3, [2010, 2011]));
      expect(stopsAt(left)).toContain(stays);
      expect(stopsAt(left)).not.toContain(out);
      const back = putBack(left, out);
      assertProject(back);
      expect(movie(back, out).groupId).toBe(movie(back, stays).groupId);
    }
  });

  it('waits beside the first when nobody knows when the movie is from', () => {
    const { capturedAt: _c, ...undated } = { ...tape, dateSource: 'unknown' as const, bundle: 1 };
    const p = another(box([...photos('a', 60, [2008, 2015]), undated]), FIRST);
    const next = add(p.p, photos('b', 5, [2009, 2010]));
    expect([FIRST, p.id].map((id) => movie(next, id).groupId)).toEqual([UNSURE, UNSURE]);
  });
});
