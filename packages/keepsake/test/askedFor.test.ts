/**
 * A box with more in it than its keepsake shows, and somebody asks for one that isn't there: that one comes, and
 * all the others stay. Taken back, everything is as it was.
 */
import { leaveOut, retell, showLonger, UNSURE } from '@recherish/autobuilder';
import { storyOnly } from '@recherish/engine';
import type { Node, Project } from '@recherish/schema';
import { notShown, THEMES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { box, movies, photos, undated } from '../../autobuilder/test/lives.ts';
import { shownIn } from '../../themes/src/shown.ts';
import { prepare } from '../src/keepsake.ts';

const life = (all: number) => {
  const films = Math.round(all / 31);
  return box({ birthday: '2008-05-12' }, [
    ...photos('p', ['2008-05-12', '2026-06-10', all - films, 1.6]),
    ...movies('m', ['2008-05-12', '2026-06-10', films]),
  ]);
};
const prints = (p: Project) => p.nodes.filter((n) => n.kind !== 'note').map((n) => n.id);
const shown = (p: Project) => prints(shownIn(storyOnly(p), 'party'));
const missing = (p: Project) => {
  const there = new Set(shown(p));
  return storyOnly(p).nodes.filter((n) => n.kind !== 'note' && !there.has(n.id));
};
const stops = (p: Project) => p.camera.stops.map((s) => s.id);
const having = (p: Project, id: string, more: object): Project =>
  retell({ ...p, nodes: p.nodes.map((n) => (n.id === id ? ({ ...n, ...more } as Node) : n)) });
const back = { note: 'The red boat.', writtenAt: '2026-12-23', inStory: true };

/** Every way to ask for one, and to take it back. */
const WAYS: Record<string, [(p: Project, n: Node) => Project, (p: Project, n: Node) => Project]> = {
  'show longer': [(p, n) => showLonger(p, n.id), (p, n) => showLonger(p, n.id)],
  'a note': [(p, n) => having(p, n.id, { back }), (p, n) => having(p, n.id, { back: undefined })],
  'a note that is not in the story': [
    (p, n) => having(p, n.id, { back: { ...back, inStory: false } }),
    (p, n) => having(p, n.id, { back: undefined }),
  ],
  'a message': [
    (p, n) => having(p, n.id, { back: { ...back, note: '', voiceAssetId: 'v1' } }),
    (p, n) => having(p, n.id, { back: undefined }),
  ],
};

describe.each([310, 620, 2067])('%i photos and movies', (all) => {
  const p = life(all);
  const were = shown(p);
  const gone = missing(p);

  it('shows 240 of them', () => {
    expect(were).toHaveLength(240);
    expect(gone).toHaveLength(all - 240);
  });

  it.each(Object.keys(WAYS))('%s brings one in and moves nobody else', (way) => {
    const [ask, take] = WAYS[way] as (typeof WAYS)[string];
    for (let k = 0; k < 12; k++) {
      const n = gone[Math.floor(((k + 0.5) * gone.length) / 12)] as Node;
      const asked = ask(p, n);
      expect(new Set(shown(asked))).toEqual(new Set([...were, n.id]));
      expect(stops(asked).filter((id) => id !== `s-${n.id}`)).toEqual(stops(p));
      const again = take(asked, n);
      expect(shown(again)).toEqual(were);
      expect(again.camera).toEqual(p.camera);
    }
  });

  it('one that is shown already stays, and so does everybody else', () => {
    for (const id of were.filter((_, i) => i % 24 === 0)) {
      const asked = showLonger(p, id);
      expect(shown(asked)).toEqual(were);
      expect(shown(showLonger(asked, id))).toEqual(were);
    }
  });

  it('several asked for, and taken back in another order', () => {
    const some = [gone[3], gone[40], gone[8], gone[61]] as Node[];
    let q = some.reduce((r, n) => showLonger(r, n.id), p);
    expect(new Set(shown(q))).toEqual(new Set([...were, ...some.map((n) => n.id)]));
    for (const n of [...some].sort((a, b) => (a.id < b.id ? -1 : 1))) q = showLonger(q, n.id);
    expect(shown(q)).toEqual(were);
    expect(q.camera).toEqual(p.camera);
  });
});

it('a chosen scene brings a movie in, and nobody else goes', () => {
  // More movies than a keepsake shows at all.
  const p = box({ birthday: '2008-05-12' }, [
    ...photos('p', ['2008-05-12', '2026-06-10', 100]),
    ...movies('m', ['2008-05-12', '2026-06-10', 400]),
  ]);
  const n = missing(p).find((m) => m.kind === 'video') as Node;
  const asked = having(p, n.id, { videoPart: { startSec: 4, endSec: 12 } });
  expect(new Set(shown(asked))).toEqual(new Set([...shown(p), n.id]));
  expect(having(asked, n.id, { videoPart: undefined }).camera).toEqual(p.camera);
});

it.each(THEMES.map((t) => [t.name, t] as const))(
  '%s: a hundred more have a moment each, and nobody else loses theirs',
  (_, theme) => {
    const p = life(620);
    const more = missing(p)
      .filter((_, i) => i % 3 === 0)
      .slice(0, 100)
      .reduce((q, n) => showLonger(q, n.id), p);
    expect(shown(more)).toHaveLength(340);
    const told = (q: Project) =>
      new Set(
        prepare(
          { ...q, theme: { ...q.theme, themeId: theme.id } },
          theme,
        ).timeline.segments.flatMap((s) => (s.kind === 'hold' && s.nodeId ? [s.nodeId] : [])),
      );
    const [was, now] = [told(p), told(more)];
    expect(now.size).toBe(was.size + 100);
    expect([...was].filter((id) => !now.has(id))).toEqual([]);
  },
);

describe('which ones say that they are not in the story yet', () => {
  it('those the keepsake leaves out, until one is asked for', () => {
    const p = life(620);
    const out = notShown(p);
    expect(out).toEqual(new Set(missing(p).map((n) => n.id)));
    for (const theme of THEMES) {
      const { nodes } = prepare({ ...p, theme: { ...p.theme, themeId: theme.id } }, theme).keepsake
        .project;
      expect(nodes.filter((n) => out.has(n.id))).toEqual([]);
    }
    const [id] = [...out];
    const asked = showLonger(p, id as string);
    expect(notShown(asked)).toEqual(new Set([...out].filter((n) => n !== id)));
  });

  it('none in a box that is shown whole', () => {
    expect(notShown(life(240)).size).toBe(0);
    expect(notShown(life(60)).size).toBe(0);
  });

  it('none that lies under another, waits for its date or was left out: asking alone would not help', () => {
    let p = box({ birthday: '2008-05-12' }, [
      ...photos('p', ['2008-05-12', '2026-06-10', 500]),
      ...undated('u', 30),
    ]);
    const [top, below, away] = missing(p) as [Node, Node, Node];
    p = {
      ...p,
      nodes: p.nodes.map((n) => (n.id === below.id ? ({ ...n, under: top.id } as Node) : n)),
    };
    p = leaveOut(p, away.id);
    const out = notShown(p);
    expect(out.has(below.id)).toBe(false);
    expect(out.has(away.id)).toBe(false);
    const unsure = p.nodes.filter((n) => n.groupId === UNSURE);
    expect(unsure.length).toBeGreaterThan(20);
    expect(unsure.filter((n) => out.has(n.id))).toEqual([]);
    // The one on top is a photo like any other: asked for, it comes, and the one under it stays there.
    if (out.has(top.id)) expect(notShown(showLonger(p, top.id)).has(top.id)).toBe(false);
  });
});
