/**
 * "Look through": somebody went through the photos of the story, kept one, and wanted another one instead of the next.
 * Then more photos come. What they said still holds: nobody has to say it twice.
 */
import { type Asset, type Node, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  keepShown,
  leaveOut,
  nodeId,
  putBack,
  retell,
  showAnother,
  under,
} from '../src/index.ts';
import { BOXES, box, photos } from './lives.ts';
import { faultsIn, heldIn } from './told.ts';

type Print = Exclude<Node, { kind: 'note' }>;
const at = (p: Project, id: string) => p.nodes.find((n) => n.id === id) as Print | undefined;
const more = photos('new', ['2010-01-01', '2024-01-01', 3]);
const moreCome = (p: Project) => buildStory({ ...p, assets: [...p.assets, ...more] });
/** The box without a photo, as if it had never come. */
const without = (p: Project, gone: string): Project =>
  buildStory({ ...p, assets: p.assets.filter((a) => nodeId(a) !== gone) });
/** One they wanted another for, if there is any other of its time. */
function passedOver(p: Project) {
  for (const id of heldIn(p).slice(2)) {
    const next = showAnother(p, id);
    if (next) return { ...next, id };
  }
  return undefined;
}

describe.each(Object.entries(BOXES))('%s', (_, { p }) => {
  const over = passedOver(p);

  it.runIf(over)(
    'the photo they wanted another one for does not come back with the new ones',
    () => {
      const { project, id } = over as NonNullable<typeof over>;
      const now = moreCome(project);
      expect(heldIn(now)).not.toContain(id);
      expect(at(now, id)?.seen).toBe('passed');
      // And not with the next ones either.
      expect(heldIn(buildStory(now))).not.toContain(id);
      expect(faultsIn(now)).toEqual([]);
    },
  );

  it('the photos they kept stay in the story', () => {
    const kept = heldIn(p).filter((_id, i) => i % 3 === 0);
    const now = moreCome(kept.reduce(keepShown, p));
    expect(kept.filter((id) => !heldIn(now).includes(id))).toEqual([]);
    expect(faultsIn(now)).toEqual([]);
  });
});

describe('looked through, and then', () => {
  const { p } = BOXES['a small graduation, of someone who is 19 by then'] as { p: Project };
  const {
    project,
    id,
    nodeId: other,
  } = passedOver(p) as NonNullable<ReturnType<typeof passedOver>>;

  it('the photo that came instead goes from the box: the other still does not come back', () => {
    const now = without(project, other);
    expect(at(now, other)).toBeUndefined();
    expect(heldIn(now)).not.toContain(id);
    expect(faultsIn(now)).toEqual([]);
  });

  it('the photo they passed over goes from the box, and nothing is left of it', () => {
    const now = without(project, id);
    expect(JSON.stringify(now)).not.toContain(id);
    expect(faultsIn(now)).toEqual([]);
  });

  it('it is left out, more come, and it is put back: it lies there, with no moment', () => {
    const back = putBack(moreCome(leaveOut(project, id)), id);
    expect(at(back, id)?.chapterId).toBeDefined();
    expect(heldIn(back)).not.toContain(id);
  });

  it('the only other photo goes: what is left is still a story that can be watched', () => {
    const two = box({}, photos('two', ['2012-05-01', '2012-09-01', 2]));
    for (const one of heldIn(two)) {
      const next = showAnother(two, one);
      const now = without(next?.project ?? two, next?.nodeId ?? '');
      expect(faultsIn(now)).toEqual([]);
    }
  });
});

// ---- The same photos come once more, from somebody else's phone ------------------------------------

/** Gone through from beginning to end: every second photo passed over, where there is another, and the others kept. */
function lookedThrough(p: Project) {
  const passed: string[] = [];
  const kept: string[] = [];
  let project = p;
  heldIn(p).forEach((id, i) => {
    const next = i % 2 ? showAnother(project, id) : undefined;
    if (next) passed.push(id);
    else kept.push(id);
    project = next ? next.project : keepShown(project, id);
  });
  return { project, passed, kept };
}
const isImage = (a: Asset) => a.type === 'image';
/** Every photo looks like none of the others, and the app has looked at all of them. */
const lookedAt = (p: Project): Project => ({
  ...p,
  assets: p.assets.map((a, i) => {
    if (!isImage(a)) return a;
    const mark = BigInt.asUintN(64, BigInt(i + 1) * 0x9e37_79b9_7f4a_7c15n);
    const look = { sharp: 100, ...a.look, mark: mark.toString(16).padStart(16, '0') };
    return { ...a, width: 1600, height: 1200, look };
  }),
});
/** The same picture as it is on another phone: larger, and so the better one of the two. */
const larger = (a: Asset): Asset => ({
  ...a,
  id: `${a.id}-larger`,
  path: `${a.path}-larger.jpg`,
  width: 4000,
  height: 3000,
});

describe.each(Object.entries(BOXES))('%s, and the same photos once more', (_, { p }) => {
  const looked = lookedThrough(lookedAt(p));
  const images = looked.project.assets.filter(isImage);
  const now = buildStory({
    ...looked.project,
    assets: [...looked.project.assets, ...images.map(larger)],
  });
  /** In the story, whichever of the two it is that is shown. */
  const shown = (id: string) => heldIn(now).some((held) => held === id || held === `${id}-larger`);

  it('a photo they passed over does not come back as its own copy', () => {
    expect(looked.passed.filter(shown)).toEqual([]);
  });

  it('a photo they kept stays in the story', () => {
    expect(looked.kept.filter((id) => !shown(id))).toEqual([]);
    expect(faultsIn(now)).toEqual([]);
  });
});

it('another photo of the same few seconds still has its chance, where the one they passed over was no good', () => {
  const four = lookedAt(box({}, photos('few', ['2012-05-01', '2012-09-01', 12])));
  const { project, passed } = lookedThrough(four);
  const gone = at(four, passed[0] as string) as Print;
  const one = project.assets.find((a) => a.id === gone.assetId) as Asset;
  const mark = (BigInt(`0x${one.look?.mark}`) ^ 0x7fn).toString(16).padStart(16, '0');
  const capturedAt = new Date(Date.parse(one.capturedAt as string) + 3000).toISOString();
  const next: Asset = {
    ...one,
    id: 'a-moment-later',
    path: 'media/originals/a-moment-later.jpg',
    capturedAt,
    look: { sharp: 300, mark },
  };
  const now = buildStory({ ...project, assets: [...project.assets, next] });
  expect(under(at(now, gone.id))).toBe(nodeId(next));
  expect(heldIn(now)).not.toContain(gone.id);
});

describe('the photos of the birthdays', () => {
  const years = [2011, 2012, 2013, 2014, 2015, 2016, 2017];
  const shot = (id: string, day: string): Asset => ({
    ...(photos(id, [day, day, 1])[0] as Asset),
    id,
    look: { sharp: 100 },
  });
  /** On the day itself each year, and but for the last one another two days later. */
  const p = box({ occasion: 'birthday', birthday: '2010-06-10' }, [
    ...years.map((y) => shot(`day-${y}`, `${y}-06-10`)),
    ...years.slice(0, -1).map((y) => shot(`party-${y}`, `${y}-06-12`)),
  ]);
  const birthdays = (q: Project) =>
    q.nodes.flatMap((n) => (n.kind === 'photo' && n.seriesId ? [n.assetId] : [])).sort();
  const passOver = (q: Project, assetId: string): Project => ({
    ...q,
    nodes: q.nodes.map((n) =>
      n.kind === 'photo' && n.assetId === assetId ? { ...n, seen: 'passed' } : n,
    ),
  });

  it('take another one of that birthday for a photo they passed over', () => {
    expect(birthdays(p)).toEqual(years.map((y) => `day-${y}`));
    const over = passOver(p, 'day-2013');
    for (const q of [retell(over), buildStory(over), moreCome(over)]) {
      expect(birthdays(q)).toContain('party-2013');
      expect(birthdays(q)).not.toContain('day-2013');
      expect(birthdays(q)).toHaveLength(years.length);
    }
  });

  it('leave no year out because its only photo was passed over', () => {
    expect(birthdays(buildStory(passOver(p, 'day-2017')))).toContain('day-2017');
  });
});

it('a box from before anybody could look through is told as it always was', () => {
  for (const { p } of Object.values(BOXES)) {
    const now = moreCome(p);
    expect(now.nodes.filter((n) => 'seen' in n)).toEqual([]);
    expect(parseProject(JSON.parse(JSON.stringify(now))).ok).toBe(true);
  }
});
