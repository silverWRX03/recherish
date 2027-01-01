/**
 * A photo is left out, and put back again: what a family expects then is that it is in the story as it was before. One
 * that only lay on the table lies there again. And what somebody said over a photo isn't lost with it.
 */
import { type Node, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  isLeftOut,
  LEFT_OUT,
  leaveOut,
  nodeId,
  putAllIn,
  putBack,
  putIn,
  putOnTop,
  showLonger,
  under,
} from '../src/index.ts';
import { BOXES, box, photos, undated } from './lives.ts';
import { faultsIn, heldIn } from './told.ts';

type Print = Exclude<Node, { kind: 'note' }>;
const at = (p: Project, id: string) => p.nodes.find((n) => n.id === id) as Print;
/** The box closed, and opened again. */
function opened(p: Project): Project {
  const read = parseProject(JSON.parse(JSON.stringify(p)));
  if (!read.ok) throw new Error(read.problems.join('; '));
  return read.project;
}
/** What somebody saw as they watched: all the story stops at, or all but these. */
const watched = (p: Project, but: readonly string[] = []): Project => ({
  ...p,
  camera: {
    ...p.camera,
    told: {
      look: p.theme.themeId,
      moments: heldIn(p).filter((id) => !but.includes(id)),
      beside: [],
    },
  },
});
const some = (ids: readonly string[]) =>
  [0, 0.3, 0.7, 1].map((part) => ids[Math.round(part * (ids.length - 1))] as string);

describe.each(Object.entries(BOXES))('%s', (_, { p }) => {
  const held = heldIn(p);
  const beside = p.nodes.flatMap((n) =>
    n.kind !== 'note' && !isLeftOut(n) && !under(n) && n.chapterId && !held.includes(n.id)
      ? [n.id]
      : [],
  );

  it('what had a moment has it again, and all the others theirs', () => {
    for (const id of some(held)) {
      const out = opened(leaveOut(p, id));
      const came = heldIn(out).filter((other) => !held.includes(other));
      const back = putBack(out, id);
      // The one that had come in its place may stay.
      expect(heldIn(back).filter((other) => !came.includes(other))).toEqual(held);
      if (!came.length) expect(back.camera).toEqual(p.camera);
      // However often somebody changes their mind, the story grows no longer.
      const often = putBack(leaveOut(putBack(leaveOut(back, id), id), id), id);
      expect(heldIn(often)).toEqual(heldIn(back));
      expect(faultsIn(back, { byHand: true })).toEqual([]);
      expect(back.nodes.filter((n) => 'hadStop' in n)).toEqual([]);
    }
  });

  it('what had none gets none', () => {
    for (const id of beside.length ? some(beside) : []) {
      const back = putBack(opened(leaveOut(p, id)), id);
      expect(heldIn(back)).toEqual(held);
    }
  });
});

describe('a photo that is out for a while', () => {
  const { p } = BOXES['a small graduation, of someone who is 19 by then'] as { p: Project };
  const held = heldIn(p);
  const one = held[Math.floor(held.length / 2)] as string;
  const other = held[2] as string;

  it('has its moment again after another one went and photos came', () => {
    const out = leaveOut(leaveOut(p, one), other);
    const more = buildStory({
      ...out,
      assets: [...out.assets, ...photos('new', ['2010-01-01', '2024-01-01', 30])],
    });
    expect(heldIn(more)).not.toContain(one);
    const back = putBack(opened(more), one);
    expect(heldIn(back)).toContain(one);
    expect(heldIn(back)).not.toContain(other);
    expect(heldIn(putBack(back, other))).toContain(other);
  });

  it('has it again wherever it is put, by itself or with others', () => {
    const out = leaveOut(leaveOut(p, one), other);
    const home = at(p, one).groupId;
    const elsewhere = p.chapters.find((c) => c.groupId !== home)?.groupId as string;
    expect(heldIn(putIn(out, one, elsewhere))).toContain(one);
    const both = heldIn(putAllIn(out, [one, other], home));
    expect(both).toContain(one);
    expect(both).toContain(other);
  });

  it('is no longer in it when it is left out again', () => {
    const again = leaveOut(putBack(leaveOut(p, one), one), one);
    expect(heldIn(again)).toEqual(held.filter((id) => id !== one));
    expect(heldIn(putBack(again, one))).toEqual(held);
  });

  it('comes back to what somebody had seen, and only if it was there', () => {
    const saw = (q: Project) => q.camera.told?.moments ?? [];
    const all = watched(p);
    expect(saw(leaveOut(all, one))).not.toContain(one);
    expect(new Set(saw(putBack(opened(leaveOut(all, one)), one)))).toEqual(new Set(held));
    // The story had no time for it in this look: it has none now.
    const without = watched(p, [one]);
    expect(saw(putBack(leaveOut(without, one), one))).not.toContain(one);
  });

  it('what "Show longer" gave it comes back with it, and goes with it', () => {
    const quiet = p.nodes.find(
      (n) => n.kind === 'photo' && n.chapterId && !under(n) && !held.includes(n.id),
    ) as Node;
    const longer = showLonger(p, quiet.id);
    expect(heldIn(longer)).toContain(quiet.id);
    const back = putBack(leaveOut(longer, quiet.id), quiet.id);
    expect(back.camera).toEqual(longer.camera);
    expect(heldIn(showLonger(back, quiet.id))).toEqual(held);
  });

  it('another one of its stack, put on top meanwhile, comes back in its place', () => {
    const below = p.nodes.find(
      (n) => n.kind === 'photo' && n.groupId === at(p, one).groupId && !held.includes(n.id),
    ) as Node;
    const nodes = p.nodes.map((n) => (n.id === below.id ? { ...n, under: one } : n)) as Node[];
    const out = putOnTop(leaveOut({ ...p, nodes }, one), below.id);
    expect(isLeftOut(at(out, below.id))).toBe(true);
    const back = heldIn(putBack(opened(out), below.id));
    expect(back).toContain(below.id);
    expect(back).not.toContain(one);
  });

  it('with no date it waits with the others like it, and has it again once it is in a part', () => {
    const scans = undated('old', 6);
    const few = box({}, [...photos('few', ['2010-01-01', '2024-01-01', 8]), ...scans]);
    const part = few.chapters[0]?.groupId as string;
    const sorted = buildStory(putAllIn(few, scans.map(nodeId), part));
    const scan = scans.map(nodeId).find((id) => heldIn(sorted).includes(id)) as string;
    const waits = putBack(leaveOut(sorted, scan), scan);
    expect(heldIn(waits)).not.toContain(scan);
    const more = buildStory({ ...waits, assets: [...waits.assets, ...undated('later', 3)] });
    expect(heldIn(putIn(opened(more), scan, part))).toContain(scan);
  });

  it('a pile lies with the others left out, and says nothing of itself in the story', () => {
    const out = leaveOut(p, one);
    expect(at(out, one).groupId).toBe(LEFT_OUT);
    expect(at(out, one).hadStop).toBe(true);
    expect(faultsIn(out, { byHand: true })).toEqual([]);
  });
});

describe('what somebody said over a photo that is left out', () => {
  const { p } = BOXES['a small graduation, of someone who is 19 by then'] as { p: Project };
  const [first, second] = heldIn(p) as [string, string];
  const talk = {
    id: 'talk',
    type: 'audio' as const,
    path: 'media/originals/talk.wav',
    durationSec: 6,
    dateSource: 'unknown' as const,
  };
  const spokenAt = (nodeId: string): Project => ({
    ...p,
    assets: [...p.assets, talk],
    voiceOvers: [{ id: 'o1', voiceAssetId: 'talk', nodeId, afterSec: 1.5 }],
  });

  it('goes to the photo before it', () => {
    expect(leaveOut(spokenAt(second), second).voiceOvers?.[0]?.nodeId).toBe(first);
  });

  it('goes from the very first one to the one that is first now, and never to the opening', () => {
    const one = leaveOut(spokenAt(first), first);
    expect(one.voiceOvers).toEqual([
      { id: 'o1', voiceAssetId: 'talk', nodeId: second, afterSec: 0 },
    ]);
    const two = leaveOut(one, second);
    expect(two.voiceOvers?.[0]?.nodeId).toBe(heldIn(two)[0]);
  });

  it('is kept even with no photo left to say it over', () => {
    const none = heldIn(spokenAt(first)).length
      ? putAllIn(
          spokenAt(first),
          p.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.id])),
          LEFT_OUT,
        )
      : p;
    expect(heldIn(none)).toEqual([]);
    expect(none.voiceOvers).toEqual([{ id: 'o1', voiceAssetId: 'talk', afterSec: 0 }]);
  });
});
