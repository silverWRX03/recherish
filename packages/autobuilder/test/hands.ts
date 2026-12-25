/** What a person might do to a box in an evening, at random and in any order, and what must be left of it. */
import type { Rng } from '@recherish/engine';
import type { Node, Occasion, Project } from '@recherish/schema';
import {
  anotherScene,
  changeLid,
  chooseScene,
  isLeftOut,
  leaveOut,
  moveAbout,
  moveTo,
  othersOf,
  putAllIn,
  putBack,
  putIn,
  putOnTop,
  putPileIn,
  readAgain,
  renamePart,
  showLonger,
  soundOff,
  takeOut,
  toItsPlace,
  turnPrint,
  under,
  writeWhen,
} from '../src/index.ts';
import { TODAY } from './families.ts';

type Print = Exclude<Node, { kind: 'note' }>;
const READING = { today: TODAY, dayFirst: false };

const prints = (p: Project) => p.nodes.filter((n): n is Print => n.kind !== 'note' && !under(n));
const movies = (p: Project) => prints(p).filter((n) => n.kind === 'video');
const any = <T>(r: Rng, all: readonly T[]): T | undefined => all[r.int(0, all.length - 1)];

type Move = (p: Project, r: Rng) => Project;

/** Each of these is one press or one drag. */
const MOVES: Record<string, Move> = {
  'puts one in a part': (p, r) => {
    const [n, c] = [any(r, prints(p)), any(r, p.chapters)];
    return n && c ? putIn(p, n.id, c.groupId) : p;
  },
  'drags one somewhere': (p, r) => {
    const [n, g] = [
      any(r, prints(p)),
      any(
        r,
        p.groups.filter((q) => q.id !== 'root'),
      ),
    ];
    const at = { x: r.range(-900, 900), y: r.range(-900, 900), scale: 1, rotationDeg: 0 };
    return n && g ? moveTo(p, n.id, g.id, at) : p;
  },
  'moves a few about': (p, r) => {
    const some = Array.from({ length: 3 }, () => any(r, prints(p))?.id ?? '');
    return moveAbout(p, some, { x: r.range(-200, 200), y: r.range(-200, 200) });
  },
  'puts many in a part': (p, r) => {
    const some = Array.from({ length: r.int(1, 9) }, () => any(r, prints(p))?.id ?? '');
    const c = any(r, p.chapters);
    return c ? putAllIn(p, [...new Set(some)], c.groupId) : p;
  },
  'puts a pile in another': (p, r) => {
    const [a, b] = [
      any(
        r,
        p.groups.filter((g) => g.id !== 'root'),
      ),
      any(r, p.chapters),
    ];
    return a && b && a.id !== b.groupId && r.next() < 0.3 ? putPileIn(p, a.id, b.groupId) : p;
  },
  'leaves one out': (p, r) => leaveOut(p, any(r, prints(p))?.id ?? ''),
  'puts one back': (p, r) => putBack(p, any(r, prints(p).filter(isLeftOut))?.id ?? ''),
  'turns one': (p, r) => turnPrint(p, any(r, prints(p))?.id ?? ''),
  'shows one longer': (p, r) => showLonger(p, any(r, prints(p))?.id ?? ''),
  'chooses a scene': (p, r) => {
    const startSec = r.range(-5, 60);
    return chooseScene(p, any(r, movies(p))?.id ?? '', {
      startSec,
      endSec: startSec + r.next() * 40,
    });
  },
  'lays another scene beside it': (p, r) =>
    anotherScene(p, any(r, movies(p))?.id ?? '')?.project ?? p,
  'turns its sound off': (p, r) => soundOff(p, any(r, movies(p))?.id ?? ''),
  'gives a part a name': (p, r) =>
    renamePart(p, any(r, p.chapters)?.id ?? '', `The ${r.int(1, 9999)} house`),
  'gives a part a favorite': (p, r) => {
    const c = any(r, p.chapters);
    return {
      ...p,
      chapters: p.chapters.map((q) => (q === c ? { ...q, favoriteId: 'soccer' } : q)),
    };
  },
  'puts another on top': (p, r) => {
    const below = p.nodes.filter((n) => under(n) !== undefined);
    return putOnTop(p, any(r, below)?.id ?? '');
  },
  'takes one out of a stack': (p, r) => {
    const n = any(
      r,
      p.nodes.filter((q) => under(q) !== undefined || othersOf(p, q.id).length > 0),
    );
    const at = { x: r.range(-900, 900), y: r.range(-900, 900), scale: 1, rotationDeg: 0 };
    return n ? takeOut(p, n.id, n.groupId, at) : p;
  },
  'writes on a back': (p, r) => {
    const n = any(r, prints(p));
    const back = { note: `Remember ${r.int(1, 999)}`, writtenAt: TODAY, inStory: r.next() < 0.7 };
    // Any later change tells the story again, as closing the back does in the app.
    const next = { ...p, nodes: p.nodes.map((q) => (q === n ? { ...q, back } : q)) };
    return n ? turnPrint(showLonger(showLonger(next, n.id), n.id), n.id) : p;
  },
  'talks over the show': (p, r) => {
    const stop = any(
      r,
      p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
    );
    const id = `talk${p.voiceOvers?.length ?? 0}`;
    const voice = { id, type: 'audio', path: `media/originals/${id}.wav`, durationSec: 9 } as const;
    const over = { id, voiceAssetId: id, ...(stop ? { nodeId: stop } : {}), afterSec: 1 };
    return {
      ...p,
      assets: [...p.assets, { ...voice, dateSource: 'unknown' }],
      voiceOvers: [...(p.voiceOvers ?? []), over],
    };
  },
  'writes when it was': (p, r) => {
    const n = any(r, prints(p));
    const words = any(r, ['1994', 'summer 2012', 'age 5', '7/4/2019', 'who knows', '', 'the 90s']);
    return n ? toItsPlace(writeWhen(p, n.assetId, words as string, READING), n.id) : p;
  },
  'writes the lid again': (p, r) => {
    if (r.next() < 0.6) return p;
    const { title: _t, createdAt: _c, updatedAt: _u, ...lid } = p.meta;
    const birthday = any(r, [lid.birthday, undefined, '2008-05-12', '1951-10-10', '2024-06-01']);
    const occasion = any(r, [
      lid.occasion,
      'graduation',
      'memorial',
      'anniversary',
      'custom',
    ]) as Occasion;
    const { birthday: _b, ...rest } = lid;
    const next = { ...rest, occasion, ...(birthday ? { birthday } : {}) };
    return changeLid(readAgain(p, birthday, READING), next);
  },
};

/** So many moves, each with what it was. */
export function evening(p: Project, r: Rng, moves: number): { did: string; p: Project }[] {
  const out: { did: string; p: Project }[] = [];
  let now = p;
  for (let k = 0; k < moves; k++) {
    // Undo, now and then: the box as it was before.
    const back = r.next() < 0.1 ? out[out.length - 2]?.p : undefined;
    const did = any(r, Object.keys(MOVES)) as string;
    now = back ?? (MOVES[did] as Move)(now, r);
    out.push({ did: back ? 'undoes it' : did, p: now });
  }
  return out;
}

/** What someone did by hand to a box and isn't there any more, once other photos have come in. */
export function lostFrom(was: Project, now: Project): string[] {
  const out: string[] = [];
  const at = new Map(now.nodes.map((n) => [n.id, n]));
  const story = new Set(now.chapters.map((c) => c.groupId));
  const partOf = (p: Project, n: Node) => p.chapters.find((c) => c.groupId === n.groupId);
  for (const n of was.nodes) {
    if (n.kind === 'note') continue;
    const m = at.get(n.id);
    if (!m || m.kind === 'note') {
      out.push(`${n.id} is gone`);
      continue;
    }
    const scene = (q: Print) => JSON.stringify(q.kind === 'video' && [q.videoPart, q.silent]);
    if (scene(n) !== scene(m)) out.push(`${n.id} has lost its scene`);
    if (n.picked !== m.picked) out.push(`${n.id} was to be shown longer`);
    if (n.quarterTurns !== m.quarterTurns) out.push(`${n.id} was turned`);
    if (JSON.stringify(n.back) !== JSON.stringify(m.back)) out.push(`${n.id} had words on it`);
    if (n.under !== m.under) out.push(`${n.id} lay under ${n.under}, and now ${m.under}`);
    if (isLeftOut(n) !== isLeftOut(m))
      out.push(`${n.id} was ${isLeftOut(n) ? '' : 'not '}left out`);
    const part = partOf(was, n);
    if (!under(n) && part) {
      if (!story.has(m.groupId)) out.push(`${n.id} was in ${part.title}, and is in no part`);
      else if (n.pinned && now.groups.some((g) => g.id === n.groupId) && m.groupId !== n.groupId)
        out.push(`${n.id} was put in ${part.id}, and is in ${m.groupId}`);
    }
  }
  const names = new Set(now.chapters.map((c) => c.title));
  const kept = new Set(now.nodes.filter((n) => n.kind !== 'note').map((n) => n.groupId));
  for (const c of was.chapters) {
    const held = was.nodes.some((n) => n.kind !== 'note' && n.groupId === c.groupId);
    if (c.named && held && kept.size && !names.has(c.title))
      out.push(`“${c.title}” has lost its name`);
    if (c.favoriteId && held && !now.chapters.some((d) => d.favoriteId === c.favoriteId))
      out.push(`${c.title} has lost its favorite`);
  }
  return out;
}
