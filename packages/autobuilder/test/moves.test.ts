import { placements, rng, storyOnly } from '@recherish/engine';
import {
  type Asset,
  assertProject,
  createProject,
  type Node,
  type Project,
} from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  changeLid,
  isLeftOut,
  LEFT_OUT,
  leaveOut,
  moveTo,
  putBack,
  putIn,
  renamePart,
  showLonger,
  turnPrint,
  UNSURE,
} from '../src/index.ts';
import { box as lifeOf, undated as noDates, photos as some } from './lives.ts';

function box(
  count: number,
  opts: { birthday?: string; undated?: number; seed?: string } = {},
): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...(opts.birthday ? { birthday: opts.birthday } : {}),
    now: '2026-12-21T21:00:00.000Z',
  });
  return buildStory({ ...p, assets: photos(count, opts.undated ?? 0, opts.seed) });
}

function photos(count: number, undated: number, label = 'a'): Asset[] {
  const r = rng(5, label);
  const start = Date.UTC(2007, 0, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  return Array.from({ length: count }, (_, i) => ({
    id: `${label}${i.toString(16).padStart(4, '0')}`,
    type: 'image',
    path: `media/originals/${label}${i}.jpg`,
    originalName: `IMG_${label}_${i}.jpg`,
    width: 4032,
    height: 3024,
    ...(i < count - undated
      ? { capturedAt: new Date(start + r.next() * span).toISOString(), dateSource: 'exif' as const }
      : { dateSource: 'unknown' as const }),
  }));
}

const node = (p: Project, id: string) => p.nodes.find((n) => n.id === id) as Node;
const prints = (p: Project) => p.nodes.filter((n) => n.kind !== 'note');
const inChapters = (p: Project) => prints(p).filter((n) => n.chapterId);
const others = (p: Project, id: string) =>
  prints(p)
    .filter((n) => n.id !== id)
    .map((n) => [n.id, n.groupId, n.transform]);
const stopsAt = (p: Project, id: string) =>
  p.camera.stops.some((s) => s.target.kind === 'node' && s.target.nodeId === id);

const birthday = '2008-05-12';

describe('another name on a part', () => {
  const before = box(120, { birthday });
  const part = before.chapters[1]?.id as string;
  const titleOf = (p: Project) => p.chapters.find((c) => c.id === part)?.title;

  it('changes the name and nothing else', () => {
    const p = renamePart(before, part, '  The   lake house ');
    assertProject(p);
    expect(titleOf(p)).toBe('The lake house');
    expect({ ...p, chapters: [] }).toEqual({ ...before, chapters: [] });
    expect(p.chapters.filter((c) => c.named).map((c) => c.id)).toEqual([part]);
  });

  it('keeps the one it had when nothing is written, or nothing new', () => {
    for (const words of ['', '   ', titleOf(before) as string]) {
      expect(renamePart(before, part, words)).toBe(before);
    }
    expect(renamePart(before, 'c-nowhere', 'The lake')).toBe(before);
  });

  it('is never too long for its card, and never cuts a letter in two', () => {
    const p = renamePart(before, part, '👵🏽'.repeat(80));
    assertProject(p);
    expect(titleOf(p)).not.toMatch(/\p{Surrogate}/u);
  });

  it('stays when the name on the lid or the birthday changes', () => {
    const [first] = before.chapters;
    if (first?.id !== 'c-before') throw new Error('photos from before they were born wanted');
    const named = renamePart(renamePart(before, part, 'The lake'), first.id, 'Before our Emma');
    const lid = { subjects: ['Ema'], occasion: 'graduation' as const };
    expect(changeLid(named, { ...lid, birthday }).chapters[0]?.title).toBe('Before our Emma');
    expect(changeLid(before, { ...lid, birthday }).chapters[0]?.title).toBe('Before Ema');
    const moved = changeLid(named, { ...lid, birthday: '2008-06-30' });
    expect(titleOf(moved)).toBe('The lake');
  });
});

describe('other words in the middle', () => {
  const before = box(120, { birthday });
  const lid = { subjects: before.meta.subjects, occasion: before.meta.occasion, birthday };

  it('change nothing on the table, and go when the lid no longer says them', () => {
    const p = changeLid(before, { ...lid, words: 'Class of 2026' });
    assertProject(p);
    expect(p.reveal).toEqual({ ...before.reveal, word: 'Class of 2026' });
    expect({ ...p, reveal: before.reveal }).toEqual(before);
    expect(changeLid(p, lid)).toEqual(before);
  });

  it('stay out of the name of any part', () => {
    const p = changeLid(before, { ...lid, subjects: ['Ema'], words: 'Class of 2026' });
    expect(p.chapters[0]?.title).toBe('Before Ema');
  });
});

describe('words of their own at the start', () => {
  it('are kept on the lid, stay when it did not ask, and go when they are taken away', () => {
    const p = box(24, { birthday });
    const lid = { subjects: p.meta.subjects, occasion: p.meta.occasion, birthday };
    const said = changeLid(p, { ...lid, opening: '{Years} years of holes in one' });
    expect(said.meta.opening).toBe('{Years} years of holes in one');
    expect(changeLid(said, lid).meta.opening).toBe('{Years} years of holes in one');
    expect('opening' in changeLid(said, { ...lid, opening: '' }).meta).toBe(false);
  });
});

describe('leaving a print out', () => {
  const before = box(60, { birthday, undated: 4 });
  const id = inChapters(before)[20]?.id as string;
  const after = leaveOut(before, id);

  it('takes it out of every chapter and every stop, and out of the story', () => {
    assertProject(after);
    expect(isLeftOut(node(after, id))).toBe(true);
    expect(node(after, id).chapterId).toBeUndefined();
    expect(stopsAt(after, id)).toBe(false);
    expect(storyOnly(after).nodes.some((n) => n.id === id)).toBe(false);
    expect(after.assets).toEqual(before.assets);
  });

  it('moves nothing else on the table', () => {
    expect(others(after, id)).toEqual(others(before, id));
    expect(after.chapters.map((c) => c.id)).toEqual(before.chapters.map((c) => c.id));
  });

  it('lays it in a pile of its own beside the photos nobody is sure about, on nothing', () => {
    const at = placements(after);
    const mine = at.get(id) as { x: number; y: number };
    for (const n of after.nodes) {
      if (n.id === id) continue;
      const p = at.get(n.id) as { x: number; y: number };
      expect(Math.hypot(p.x - mine.x, p.y - mine.y)).toBeGreaterThan(300);
    }
    const said = after.nodes.find((n) => n.kind === 'note' && n.groupId === LEFT_OUT);
    expect(said?.kind === 'note' && said.text).toBe('Left out');
  });

  it('keeps it out, where it lies, when more photos are added', () => {
    const more = buildStory({ ...after, assets: [...after.assets, ...photos(30, 0, 'b')] });
    assertProject(more);
    expect(isLeftOut(node(more, id))).toBe(true);
    expect(node(more, id).transform).toEqual(node(after, id).transform);
    expect(stopsAt(more, id)).toBe(false);
    expect(prints(more)).toHaveLength(90);
  });

  it('comes back to its own chapter, into the gap it left', () => {
    const back = putBack(after, id);
    assertProject(back);
    expect(node(back, id).chapterId).toBe(node(before, id).chapterId);
    expect(others(back, id)).toEqual(others(before, id));
    // The pile it lay in is gone with it, and the chapters are as they were.
    expect(back.groups.some((g) => g.id === LEFT_OUT)).toBe(false);
    expect(back.chapters).toEqual(before.chapters);
    const a = node(back, id).transform;
    for (const n of prints(back)) {
      if (n.id === id || n.groupId !== node(back, id).groupId) continue;
      expect(Math.hypot(n.transform.x - a.x, n.transform.y - a.y)).toBeGreaterThan(150);
    }
  });

  it('keeps its words and its turn, out and back', () => {
    const back = { note: 'The kite.', inStory: true };
    const written = {
      ...turnPrint(before, id),
      nodes: turnPrint(before, id).nodes.map((n) => (n.id === id ? { ...n, back } : n)),
    } as Project;
    const round = putBack(leaveOut(written, id), id);
    expect(node(round, id).back).toEqual(back);
    expect(node(round, id).quarterTurns).toBe(1);
    expect(stopsAt(round, id)).toBe(true);
  });

  it('puts a photo with no date back with the ones nobody is sure about', () => {
    const lost = prints(before).filter((n) => n.groupId === UNSURE);
    const out = lost.reduce((p, n) => leaveOut(p, n.id), before);
    expect(out.groups.some((g) => g.id === UNSURE)).toBe(false);
    const back = putBack(out, lost[1]?.id as string);
    assertProject(back);
    expect(node(back, lost[1]?.id as string).groupId).toBe(UNSURE);
  });

  it('lays the left-out prints beside each other, not on each other', () => {
    const gone = inChapters(before).slice(0, 14);
    const out = gone.reduce((p, n) => leaveOut(p, n.id), before);
    const at = gone.map((n) => node(out, n.id).transform);
    at.forEach((a, i) => {
      for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(95);
    });
  });
});

describe('leaving out the edges of a story', () => {
  it('stops telling a chapter with nothing left in it, and tells it again', () => {
    const before = box(40, { birthday });
    const first = [...before.chapters].sort((a, b) => a.order - b.order)[0];
    const mine = prints(before).filter((n) => n.chapterId === first?.id);
    const out = mine.reduce((p, n) => leaveOut(p, n.id), before);
    assertProject(out);
    expect(storyOnly(out).chapters.some((c) => c.id === first?.id)).toBe(false);
    expect(out.camera.stops.some((s) => s.id === `s-${first?.id.slice(2)}`)).toBe(false);
    // The next chapter opens the story now.
    expect(out.chapters.find((c) => c.order === 1)?.mood).toBe('playful');
    const back = putBack(out, mine[0]?.id as string);
    expect(storyOnly(back).chapters.some((c) => c.id === first?.id)).toBe(true);
  });

  it('finds the chapter again even when the builder has since cleared it away', () => {
    const before = box(40, { birthday });
    const first = [...before.chapters].sort((a, b) => a.order - b.order)[0];
    const mine = prints(before).filter((n) => n.chapterId === first?.id);
    const out = buildStory(mine.reduce((p, n) => leaveOut(p, n.id), before));
    expect(out.chapters.some((c) => c.id === first?.id)).toBe(false);
    // One photo alone makes no chapter: it opens the one after it. With them all back there are two again.
    const back = putBack(out, mine[0]?.id as string);
    assertProject(back);
    const [opens] = [...back.chapters].sort((a, b) => a.order - b.order);
    expect(node(back, mine[0]?.id as string).chapterId).toBe(opens?.id);
    expect(opens?.title).toBe('The early years');
    const all = buildStory(mine.slice(1).reduce((p, n) => putBack(p, n.id), back));
    for (const n of mine) expect(node(all, n.id).chapterId).toBe(first?.id);
  });

  it('has nothing to watch once everything is left out, and no print is lost', () => {
    const before = box(14, { birthday });
    const out = prints(before).reduce((p, n) => leaveOut(p, n.id), before);
    assertProject(out);
    expect(out.camera.stops).toHaveLength(1);
    const again = buildStory(out);
    assertProject(again);
    expect(prints(again)).toHaveLength(14);
    expect(prints(again).every(isLeftOut)).toBe(true);
    const back = putBack(again, prints(again)[3]?.id as string);
    assertProject(back);
    expect(inChapters(back)).toHaveLength(1);
  });

  it('lets a chapter’s years and ages follow what is left in it', () => {
    const before = box(60, { birthday });
    const last = before.chapters.find((c) => c.id === 'c-age-14');
    const taken = new Map(before.assets.map((a) => [`n-${a.id}`, a.capturedAt ?? '']));
    const late = prints(before)
      .filter((n) => n.chapterId === 'c-age-14')
      .sort((a, b) => (taken.get(a.id) ?? '').localeCompare(taken.get(b.id) ?? ''));
    const keep = late.slice(0, 2);
    const out = late.slice(2).reduce((p, n) => leaveOut(p, n.id), before);
    const now = out.chapters.find((c) => c.id === 'c-age-14');
    expect(now?.endDate).toBe(taken.get(keep[1]?.id as string)?.slice(0, 10));
    expect(now?.subtitle).not.toBe(last?.subtitle);
    const back = late.slice(2).reduce((p, n) => putBack(p, n.id), out);
    expect(back.chapters).toEqual(before.chapters);
  });

  it('sorts by years and by nothing at all just as well', () => {
    for (const p of [box(90), box(40, { undated: 40 })]) {
      const id = inChapters(p)[17]?.id as string;
      const round = putBack(leaveOut(p, id), id);
      assertProject(round);
      expect(node(round, id).chapterId).toBe(node(p, id).chapterId);
      expect(others(round, id)).toEqual(others(p, id));
    }
  });
});

describe('putting a print in another pile by hand', () => {
  const before = box(60, { birthday });
  const from = inChapters(before)[2] as Node;
  const to = before.chapters.find((c) => c.id === 'c-age-14') as Project['chapters'][number];
  const at = { x: 1234, y: -567, scale: 0.9, rotationDeg: 3 };

  it('lies exactly where it was put, in that chapter, and is watched there', () => {
    const after = moveTo(before, from.id, to.groupId, at);
    assertProject(after);
    expect(node(after, from.id).chapterId).toBe(to.id);
    const placed = placements(after).get(from.id);
    expect(placed?.x).toBeCloseTo(at.x);
    expect(placed?.y).toBeCloseTo(at.y);
    expect(placed?.scale).toBeCloseTo(at.scale);
    expect(others(after, from.id)).toEqual(others(before, from.id));
  });

  it('does not stretch that chapter’s years', () => {
    const after = moveTo(before, from.id, to.groupId, at);
    expect(after.chapters.find((c) => c.id === to.id)?.startDate).toBe(to.startDate);
    expect(after.chapters.find((c) => c.id === to.id)?.subtitle).toBe(to.subtitle);
  });

  it('leaves it out, or brings it back, by where it is dropped', () => {
    const second = inChapters(before)[9]?.id as string;
    const piled = leaveOut(before, second);
    const out = moveTo(piled, from.id, LEFT_OUT, at);
    expect(isLeftOut(node(out, from.id))).toBe(true);
    const back = moveTo(out, from.id, to.groupId, at);
    expect(node(back, from.id).chapterId).toBe(to.id);
    assertProject(back);
  });
});

describe('dropping a print on a pile’s card', () => {
  const before = box(60, { birthday });
  const from = inChapters(before)[2] as Node;

  it('puts it where there is room, never under the card or on another print', () => {
    for (const c of before.chapters) {
      const after = putIn(before, from.id, c.groupId);
      assertProject(after);
      expect(node(after, from.id).chapterId).toBe(c.id);
      expect(others(after, from.id)).toEqual(others(before, from.id));
      const at = node(after, from.id).transform;
      for (const n of after.nodes) {
        if (n.groupId !== c.groupId || n.id === from.id) continue;
        expect(Math.hypot(n.transform.x - at.x, n.transform.y - at.y)).toBeGreaterThan(150);
      }
    }
  });

  it('keeps it there when photos are added, as anything put somewhere by hand', () => {
    const after = putIn(before, from.id, 'g-age-14');
    const more = buildStory({ ...after, assets: [...after.assets, ...photos(9, 0, 'b')] });
    expect(node(more, from.id).chapterId).toBe('c-age-14');
  });
});

describe('showing a photo longer', () => {
  const p = box(120, { birthday: '2008-05-12' });
  const holdsOn = (q: Project, id: string) =>
    q.camera.stops.filter((s) => s.target.kind === 'node' && s.target.nodeId === id);
  const quiet = prints(p).find((n) => n.chapterId && !holdsOn(p, n.id).length) as Node;

  it('stops at it, longer than at the others of its part, and moves nothing', () => {
    const next = showLonger(p, quiet.id);
    expect(node(next, quiet.id)).toMatchObject({ picked: true });
    const [stop] = holdsOn(next, quiet.id);
    const beside = next.camera.stops.filter(
      (s) =>
        s.target.kind === 'node' &&
        s.target.nodeId !== quiet.id &&
        node(next, s.target.nodeId).chapterId === quiet.chapterId &&
        !node(next, s.target.nodeId).back,
    );
    expect(stop?.holdSec).toBeGreaterThan(Math.max(...beside.map((s) => s.holdSec)));
    expect(next.nodes.map((n) => n.transform)).toEqual(p.nodes.map((n) => n.transform));
    expect(() => assertProject(next)).not.toThrow();
    // The others the camera stopped at are still among its stops.
    const kept = p.camera.stops.filter((s) => s.target.kind === 'node');
    const gone = kept.filter(
      (s) => s.target.kind === 'node' && !holdsOn(next, s.target.nodeId).length,
    );
    expect(gone.length).toBeLessThanOrEqual(1);
  });

  it('is chosen like the others when it is pressed once more', () => {
    const back = showLonger(showLonger(p, quiet.id), quiet.id);
    expect(node(back, quiet.id)).not.toHaveProperty('picked');
  });

  it('stays so when more photos are added', () => {
    const next = showLonger(p, quiet.id);
    const more = buildStory({ ...next, assets: [...next.assets, ...photos(60, 0, 'b')] });
    expect(node(more, quiet.id)).toMatchObject({ picked: true });
    expect(holdsOn(more, quiet.id)).toHaveLength(1);
  });
});

describe('turning a picture', () => {
  it('goes round in quarters and stays turned when photos are added', () => {
    const p = box(20, { birthday });
    const id = prints(p)[4]?.id as string;
    const once = turnPrint(p, id);
    expect(node(once, id).quarterTurns).toBe(1);
    expect(placements(once).get(id)?.base).toEqual({ width: 270, height: 360 });
    const more = buildStory({ ...once, assets: [...once.assets, ...photos(5, 0, 'b')] });
    expect(node(more, id).quarterTurns).toBe(1);
    expect(
      node(
        [1, 2, 3].reduce((q) => turnPrint(q, id), once),
        id,
      ).quarterTurns,
    ).toBe(0);
  });
});

describe('writing the lid again', () => {
  const start = box(80, { birthday });
  const noted = inChapters(start)[11]?.id as string;
  const out = inChapters(start)[30]?.id as string;
  const before = leaveOut(
    {
      ...start,
      nodes: start.nodes.map((n) =>
        n.id === noted ? ({ ...n, back: { note: 'Hers.', inStory: true } } as Node) : n,
      ),
    },
    out,
  );

  it('puts a misspelled name right everywhere, and moves nothing', () => {
    const p = changeLid(before, { subjects: ['Emmy'], occasion: 'graduation', birthday });
    assertProject(p);
    expect(p.meta.title).toBe('For Emmy');
    expect(p.meta.subjects).toEqual(['Emmy']);
    expect(p.chapters.map((c) => c.title)).toContain('Before Emmy');
    expect(p.nodes).toEqual(before.nodes);
  });

  it('sorts the chapters afresh for another birthday, and keeps every note', () => {
    const p = changeLid(before, {
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2005-05-12',
    });
    assertProject(p);
    expect(p.chapters.map((c) => c.id)).not.toContain('c-before');
    expect(node(p, noted).back?.note).toBe('Hers.');
    expect(isLeftOut(node(p, out))).toBe(true);
    // And the right birthday brings back just the chapters there were.
    const again = changeLid(p, { subjects: ['Emma'], occasion: 'graduation', birthday });
    expect(again.chapters.map((c) => [c.id, c.title, c.subtitle])).toEqual(
      before.chapters.map((c) => [c.id, c.title, c.subtitle]),
    );
  });

  it('sorts by years when the birthday is taken away', () => {
    const p = changeLid(before, { subjects: ['Emma'], occasion: 'graduation' });
    assertProject(p);
    expect(p.meta.birthday).toBeUndefined();
    expect(p.chapters.every((c) => c.id.startsWith('c-years-'))).toBe(true);
  });

  it('says no ages without a birthday, not even over a pile that stays', () => {
    const flat = { x: 0, y: 0, scale: 1, rotationDeg: 0 };
    const [early, late] = [
      start.chapters.find((c) => /^Ages /.test(c.subtitle ?? '')),
      start.chapters.at(-1),
    ].map((c) => c?.groupId as string) as [string, string];
    // Its own photos went to another part, and one from there to it: it stays for that one.
    const swapped = inChapters(start).find((n) => n.groupId === late)?.id as string;
    let mine = moveTo(start, swapped, early, flat);
    for (const n of inChapters(start).filter((n) => n.groupId === early))
      mine = moveTo(mine, n.id, late, flat);
    const p = changeLid(mine, { subjects: ['Emma'], occasion: 'graduation' });
    assertProject(p);
    const stayed = p.chapters.find((c) => c.groupId === early);
    expect(node(p, swapped).groupId).toBe(early);
    expect(stayed?.subtitle).toMatch(/^\d{4}(?: to \d{4})?$/);
    for (const c of p.chapters) expect(c.subtitle ?? '').not.toMatch(/^Ages? |old$|^Newborn$/);
    // It says the same when it is told once more.
    expect(buildStory(p).chapters.map((c) => c.subtitle)).toEqual(
      p.chapters.map((c) => c.subtitle),
    );
  });

  it('ends the story as the occasion asks', () => {
    const p = changeLid(before, { subjects: ['Emma'], occasion: 'memorial', birthday });
    expect(p.camera.ending).toBe('gentle_settle');
    expect(p.nodes).toEqual(before.nodes);
  });

  it('works on a box with nothing in it yet', () => {
    const empty = createProject({
      projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
      seed: 1,
      subjects: ['Ema'],
      occasion: 'birthday',
      now: '2026-12-21T21:00:00.000Z',
    });
    const p = changeLid(empty, { subjects: ['Emma'], occasion: 'birthday', birthday });
    assertProject(p);
    expect(p.nodes).toEqual([]);
  });
});

describe('a part somebody named', () => {
  const partOf = (p: Project, title: string) => p.chapters.find((c) => c.title === title);
  const inPart = (p: Project, title: string) =>
    p.nodes.filter((n) => n.kind !== 'note' && n.groupId === partOf(p, title)?.groupId).length;

  it('that went on from an age stays a part of its own, also without the latest photo in it', () => {
    const p = lifeOf({ birthday: '2004-10-27' }, [
      ...some('early', ['2008-08-22', '2011-10-23', 9]),
      ...some('ten', ['2014-12-15', '2017-09-24', 2]),
      ...some('late', ['2025-02-01', '2025-03-01', 1]),
    ]);
    const last = p.chapters.at(-1);
    if (!last) throw new Error('no parts');
    expect(last.id).toBe('c-age-10');
    const named = renamePart(p, last.id, 'The lake house');
    const without = leaveOut(named, 'n-late0-0');
    expect(inPart(without, 'The lake house')).toBe(2);
    const more = [...without.assets, ...some('new', ['2013-01-21', '2013-01-22', 1])];
    const after = buildStory({ ...without, assets: more });
    expect(inPart(after, 'The lake house')).toBe(2);
  });

  it('that is a season stays one when a few photos from long ago come in', () => {
    const p = lifeOf({}, some('year', ['2025-01-02', '2026-04-14', 200]));
    const [winter, spring] = p.chapters.map((c) => c.id) as [string, string];
    expect(winter).toMatch(/^c-days-/);
    const named = renamePart(renamePart(p, winter, 'The first house'), spring, 'The second house');
    const old = some('old', ['1994-12-30', '1994-12-31', 2], ['2012-07-15', '2012-07-16', 2]);
    const after = buildStory({ ...named, assets: [...named.assets, ...old] });
    assertProject(after);
    expect(inPart(after, 'The first house')).toBeGreaterThan(0);
    expect(inPart(after, 'The second house')).toBe(inPart(named, 'The second house'));
    // Nobody's own yet, or mostly from other years: then the years tell it better.
    const byYears = (q: Project) => q.chapters.every((c) => c.id.startsWith('c-years-'));
    expect(byYears(buildStory({ ...p, assets: [...p.assets, ...old] }))).toBe(true);
    const life = some('life', ['1994-12-30', '2024-07-16', 300]);
    expect(byYears(buildStory({ ...named, assets: [...named.assets, ...life] }))).toBe(true);
  });

  it('keeps its photos when the first one with a date comes in', () => {
    const p = lifeOf({}, noDates('old', 30));
    const [first] = p.chapters;
    if (!first) throw new Error('no parts');
    const named = renamePart(p, first.id, 'At the farm');
    const held = inPart(named, 'At the farm');
    expect(held).toBeGreaterThan(5);
    const more = [...named.assets, ...some('new', ['2019-06-01', '2019-06-02', 1])];
    expect(inPart(buildStory({ ...named, assets: more }), 'At the farm')).toBe(held);
  });
});
