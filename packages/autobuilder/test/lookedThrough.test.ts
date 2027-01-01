/**
 * "Look through": somebody went through the photos of the story, kept one, and wanted another one instead of the next.
 * Then more photos come. What they said still holds: nobody has to say it twice.
 */
import { type Node, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { buildStory, keepShown, leaveOut, nodeId, putBack, showAnother } from '../src/index.ts';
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

it('a box from before anybody could look through is told as it always was', () => {
  for (const { p } of Object.values(BOXES)) {
    const now = moreCome(p);
    expect(now.nodes.filter((n) => 'seen' in n)).toEqual([]);
    expect(parseProject(JSON.parse(JSON.stringify(now))).ok).toBe(true);
  }
});
