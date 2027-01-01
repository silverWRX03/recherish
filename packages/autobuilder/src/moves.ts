/**
 * What a person can change about the piles: put a print in another one, leave it out, bring it back,
 * turn it. Everything else on the table stays where it lies, and the story is told again from it.
 */
import {
  groupTransforms,
  type Placement,
  PRINT_LONG_EDGE,
  placementBounds,
  placements,
  unionBounds,
} from '@recherish/engine';
import {
  type Asset,
  type Group,
  LONGEST_NAME,
  type Node,
  type Occasion,
  type Project,
  type Stop,
  type Transform,
  takenAt,
  titleFor,
} from '@recherish/schema';
import { buildStory, partsByDate } from './build.ts';
import { anotherFor, asked } from './choose.ts';
import { belongs } from './parts.ts';
import {
  ASIDE_GAP,
  ASIDE_INSET,
  type Aside,
  asideCard,
  byName,
  isAside,
  isLeftOut,
  LEFT_OUT,
  ROW_GAP,
  UNSURE,
} from './piles.ts';
import { retell } from './retell.ts';
import { roomIn } from './room.ts';
import { keyOf } from './same.ts';
import { onTop, othersOf, tuck, under } from './stacks.ts';
import { changedOver } from './voices.ts';
import { withoutParts } from './whole.ts';
import { beforeTitle, isOurs } from './words.ts';

/** Puts a print into a pile, at a place on the table. */
export function moveTo(project: Project, nodeId: string, groupId: string, at: Transform): Project {
  const node = alone(printOf(project, nodeId));
  if (!node || !project.groups.some((g) => g.id === groupId)) return project;
  const pile = groupTransforms(project.groups).get(groupId) as Transform;
  return settled(
    withPrint(project, { ...into(project, node, groupId, seenFrom(pile, at)), pinned: true }),
  );
}

/**
 * Another photo of a stack on top of it. The story stops at it wherever it stopped at the one before, and
 * what was said about that one is said about this one: a pick, and the words on the back, unless it has
 * words of its own.
 */
export function putOnTop(project: Project, nodeId: string): Project {
  const now = printOf(project, nodeId);
  const was = printOf(project, under(now) ?? '');
  if (!now || !was) return project;
  const p = staying(insteadOf(onTop(project, nodeId), was.id, nodeId), nodeId);
  const words = hasWords(was) && !hasWords(now);
  return retell({
    ...p,
    nodes: p.nodes.map((n): Node => {
      if (n.kind === 'note' || (n.id !== nodeId && n.id !== was.id)) return n;
      const { picked: _picked, back, ...rest } = n;
      const said = words ? (n.id === nodeId ? was.back : now.back) : back;
      const picked = n.id === nodeId && (was.picked || now.picked);
      const kept = n.id === nodeId && was.seen === 'kept';
      return {
        ...rest,
        ...(said ? { back: said } : {}),
        ...(picked ? { picked: true } : {}),
        ...(kept ? { seen: 'kept' } : {}),
      };
    }),
  });
}
const hasWords = ({ back }: Print) => Boolean(back?.note?.trim() || back?.voiceAssetId);

/**
 * One photo of a stack taken out, to lie where it was put, and a print of its own from then on, with its
 * own moment in the story. When it was the one on top, the next one is.
 */
export function takeOut(project: Project, nodeId: string, groupId: string, at: Transform): Project {
  const next = othersOf(project, nodeId).at(-1)?.id;
  const rest = next ? insteadOf(onTop(project, next), nodeId, next) : project;
  const stop: Stop = {
    id: `s-${nodeId}`,
    target: { kind: 'node', nodeId },
    holdSec: 3,
    transitionSec: 1.5,
    easing: 'gentle',
  };
  // How long, and between which others, is for `retell` to say.
  const { told } = rest.camera;
  const camera = {
    ...rest.camera,
    stops: [...rest.camera.stops, stop],
    ...(told ? { told: { ...told, moments: [...told.moments, nodeId] } } : {}),
  };
  const left = next ? staying({ ...rest, camera }, next) : { ...rest, camera };
  return moveTo(left, nodeId, groupId, at);
}

/**
 * A print that comes on top was in its part because of the one it lay under. With no date of its own the
 * whole stack would wait with those nobody is sure about, the next time photos come in: it stays here.
 */
function staying(project: Project, next: string): Project {
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const stays = (n: Node) => {
    const asset = n.id === next && n.kind !== 'note' ? assets.get(n.assetId) : undefined;
    return asset !== undefined && !takenAt(asset);
  };
  return { ...project, nodes: project.nodes.map((n) => (stays(n) ? { ...n, pinned: true } : n)) };
}

const insteadOf = (project: Project, was: string, now: string): Project => ({
  ...changedOver(project, was, now),
  nodes: handedOver(project.nodes, was, now),
  camera: {
    ...project.camera,
    stops: project.camera.stops.map((s) =>
      s.target.kind === 'node' && s.target.nodeId === was
        ? { ...s, target: { ...s.target, nodeId: now } }
        : s,
    ),
    ...(project.camera.told
      ? {
          told: { ...project.camera.told, moments: changed(project.camera.told.moments, was, now) },
        }
      : {}),
  },
});
/** Left out as well, what it had in the story goes over to the other one too. */
function handedOver(nodes: Node[], was: string, now: string): Node[] {
  const one = nodes.find((n) => n.id === was);
  if (!one || one.kind === 'note' || one.hadStop === undefined) return nodes;
  const { hadStop, ...rest } = one;
  return nodes.map((n) =>
    n.id === was ? rest : n.id === now && n.kind !== 'note' ? { ...n, hadStop } : n,
  );
}
const changed = (ids: readonly string[], was: string, now: string): string[] =>
  ids.flatMap((id) => (id === now ? [] : id === was ? [now] : [id]));

/** As long as somebody wants it, about. Which photos have a moment of their own is chosen again for it. */
export function setLength(project: Project, minutes: number): Project {
  return retell({ ...project, camera: { ...project.camera, minutes } }, { afresh: true });
}

/** Out of the story, into its own pile beside it. Nothing is deleted. */
export function leaveOut(project: Project, nodeId: string): Project {
  const node = printOf(project, nodeId);
  if (!node || isLeftOut(node)) return project;
  return putIn(withAside(project, LEFT_OUT), nodeId, LEFT_OUT);
}

/**
 * Back into the story, where its date puts it. With no date it waits with the others nobody is sure
 * about; if its part of the story is gone, the story is laid out afresh with it in.
 */
export function putBack(project: Project, nodeId: string): Project {
  const node = printOf(project, nodeId);
  return node && isLeftOut(node) ? sendHome(project, node) : project;
}

/** To the pile its date puts it in, wherever it was. */
export function sendHome(project: Project, node: Print): Project {
  const home = homeFor(project, node);
  if (home === node.groupId) return project;
  if (!home) {
    // Anywhere outside the pile will do: the builder puts it where it belongs.
    const { pinned: _was, ...loose } = node;
    return buildStory({
      ...project,
      nodes: project.nodes.map((n) => (n.id === node.id ? { ...loose, groupId: 'root' } : n)),
    });
  }
  return putIn(home === UNSURE ? withAside(project, UNSURE) : project, node.id, home);
}

/** Into a pile, wherever there is room for it: what dropping a print on the pile's card does. */
export function putIn(project: Project, nodeId: string, groupId: string): Project {
  if (!printOf(project, nodeId) || !project.groups.some((g) => g.id === groupId)) return project;
  return settled(put(project, [nodeId], groupId));
}

/**
 * Many into a pile at once: just as if they were put there one after the other, with the story told
 * again only at the end. Those that lie there already stay as they are.
 */
export function putAllIn(project: Project, nodeIds: readonly string[], groupId: string): Project {
  const laid = putMany(project, nodeIds, groupId);
  return laid === project ? project : settled(laid);
}

/** A whole pile into another. A part that is emptied this way is gone, and its card with it. */
export function putPileIn(project: Project, from: string, to: string): Project {
  const laid = putMany(project, printsIn(project, from), to);
  // What lies under a print goes first, or it would be taken off the table with the card.
  return laid === project ? project : settled(withoutParts(tuck(laid), (c) => c.groupId === from));
}

function putMany(project: Project, nodeIds: readonly string[], groupId: string): Project {
  const coming = nodeIds.filter((id) => {
    const node = printOf(project, id);
    // What lies under another goes where that one goes.
    return node && under(node) === undefined && node.groupId !== groupId;
  });
  const onTable = groupId === LEFT_OUT ? withAside(project, LEFT_OUT) : project;
  if (!coming.length || !onTable.groups.some((g) => g.id === groupId)) return project;
  return put(onTable, coming, groupId);
}

/** The prints in a pile, in the order they were laid there; of a stack, the one on top. */
export function printsIn(project: Project, groupId: string): string[] {
  return project.nodes.flatMap((n) =>
    n.kind !== 'note' && n.groupId === groupId && under(n) === undefined ? [n.id] : [],
  );
}

/** Moved about together on the table, each in the pile it was in. The story stays the same. */
export function moveAbout(
  project: Project,
  nodeIds: readonly string[],
  by: { x: number; y: number },
): Project {
  const moving = new Set(nodeIds);
  const groups = groupTransforms(project.groups);
  return tuck({
    ...project,
    nodes: project.nodes.map((n) => {
      const g = moving.has(n.id) ? groups.get(n.groupId) : undefined;
      if (!g) return n;
      const { x, y } = seenFrom({ ...g, x: 0, y: 0 }, { ...n.transform, ...by });
      const { transform: t } = n;
      return { ...n, transform: { ...t, x: t.x + x, y: t.y + y }, pinned: true };
    }),
  });
}

/** A quarter turn, for a picture that lies on its side. The file itself is never changed. */
export function turnPrint(project: Project, nodeId: string): Project {
  return {
    ...project,
    nodes: project.nodes.map((n) =>
      n.id === nodeId && n.kind !== 'note'
        ? { ...n, quarterTurns: ((n.quarterTurns + 1) % 4) as Node['quarterTurns'] }
        : n,
    ),
  };
}

/** Picked, so that it is always shown, and a little longer. Once more, and it is chosen like the others. */
export function showLonger(project: Project, nodeId: string): Project {
  if (!printOf(project, nodeId)) return project;
  return retell({
    ...project,
    nodes: project.nodes.map((n) => {
      if (n.id !== nodeId || n.kind === 'note') return n;
      const { picked, ...rest } = n;
      return (picked ? rest : { ...rest, picked: true }) as Node;
    }),
  });
}

/** They looked at it among those with a moment of their own, and kept it. */
export function keepShown(project: Project, nodeId: string): Project {
  if (printOf(project, nodeId)?.seen === 'kept') return project;
  return looked(project, new Map([[nodeId, 'kept']]));
}

/** The other one of its time there would be. None for a print somebody wrote on or picked: that one always stays. */
export function otherOf(project: Project, nodeId: string): Node | undefined {
  const node = printOf(project, nodeId);
  if (!node || asked(node)) return undefined;
  const now = new Set(
    project.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
  );
  const pile = project.nodes.filter((n) => n.groupId === node.groupId && under(n) === undefined);
  return anotherFor(nodeId, pile, {
    seed: project.seed,
    birthday: project.meta.birthday,
    assets: new Map(project.assets.map((a) => [a.id, a])),
    now,
  });
}

/**
 * They looked at it, and wanted another one of that time. The other one has its moment instead, for as long, and this
 * one stays where it lies. Nothing at all where there is no other.
 */
export function showAnother(
  project: Project,
  nodeId: string,
): { project: Project; nodeId: string } | undefined {
  const other = otherOf(project, nodeId);
  if (!other) return undefined;
  const next = looked(insteadOf(project, nodeId, other.id), new Map([[nodeId, 'passed']]));
  return { project: retell(next), nodeId: other.id };
}

const looked = (project: Project, said: ReadonlyMap<string, 'kept' | 'passed'>): Project => ({
  ...project,
  nodes: project.nodes.map((n) => {
    const seen = said.get(n.id);
    return seen && n.kind !== 'note' ? { ...n, seen } : n;
  }),
});

/** Another name on a part's card. With nothing written, it keeps the one it had. */
export function renamePart(project: Project, chapterId: string, words: string): Project {
  const title = [...words.replace(/\s+/g, ' ').trim()].slice(0, LONGEST_NAME).join('').trim();
  const part = project.chapters.find((c) => c.id === chapterId);
  if (!part || !title || part.title === title) return project;
  return {
    ...project,
    chapters: project.chapters.map((c) => (c === part ? { ...c, title, named: true } : c)),
  };
}

/** What is written on a box's lid. */
export interface Lid {
  subjects: string[];
  occasion: Occasion;
  birthday?: string;
  /** Their wedding day, or their first day at work. */
  since?: string;
  /** On a memorial, the day they died. */
  until?: string;
  /** What stands in the middle of the keepsake, when it isn't the name. */
  words?: string;
  /** What it opens with; empty, what the favorite says. Not given where the lid didn't ask, and it stays as it was. */
  opening?: string;
}

/**
 * The lid written again. Where another day or another occasion makes other parts, the table is sorted afresh;
 * every note, turn and print put somewhere by hand is kept. Otherwise it stays exactly as it is, and only the
 * words on the cards change.
 */
export function changeLid(project: Project, lid: Lid): Project {
  const { birthday, since, until, opening, ...meta } = project.meta;
  const [oldName = '', newName = ''] = [meta.subjects[0], lid.subjects[0]];
  const { word: _was, ...reveal } = project.reveal;
  const said = lid.opening ?? opening;
  const next: Project = {
    ...project,
    meta: {
      ...meta,
      title: titleFor(lid.subjects),
      subjects: lid.subjects,
      occasion: lid.occasion,
      ...(lid.birthday ? { birthday: lid.birthday } : {}),
      ...(lid.since ? { since: lid.since } : {}),
      ...(lid.until ? { until: lid.until } : {}),
      ...(said ? { opening: said } : {}),
    },
    reveal: { ...reveal, ...(lid.words ? { word: lid.words } : {}) },
    // The chapter before they were born has the name in it.
    chapters: project.chapters.map((c) =>
      !c.named && c.title === beforeTitle(oldName) ? { ...c, title: beforeTitle(newName) } : c,
    ),
  };
  const sameDays = birthday === lid.birthday && since === lid.since && until === lid.until;
  if (sameDays && meta.occasion === lid.occasion) return retell(next);

  const parts = new Map(partsByDate(next, project.meta).map((b) => [b.key, b]));
  const inOrder = (all: Iterable<{ key: string; assets: Asset[] }>) =>
    [...all].map((b) => [b.key, ...b.assets.map((a) => a.id)].join(' ')).join('\n');
  const alike = inOrder(parts.values()) === inOrder(partsByDate(project));
  const here = new Set(project.chapters.map(keyOf));
  if (!alike || [...parts.keys()].some((key) => !here.has(key))) {
    return buildStory(next, { was: project.meta });
  }
  // The same parts, told of another occasion: "These last years" isn't said at a memorial.
  const chapters = next.chapters.map((c) => {
    const part = parts.get(keyOf(c));
    if (!part) return c;
    const { subtitle: under, ...rest } = c;
    const subtitle = under && !isOurs(under) ? under : part.subtitle;
    return { ...rest, title: c.named ? c.title : part.title, ...(subtitle ? { subtitle } : {}) };
  });
  return retell({ ...next, chapters });
}

// ---- Where things go -------------------------------------------------------------------------------

type Print = Exclude<Node, { kind: 'note' }>;

function printOf(project: Project, nodeId: string): Print | undefined {
  const n = project.nodes.find((q) => q.id === nodeId);
  return n && n.kind !== 'note' ? n : undefined;
}

/** One moved out from under another is a print of its own from then on. */
function alone(node: Print | undefined): Print | undefined {
  return under(node) === undefined ? node : ({ ...node, under: null } as Print);
}

/** The print, in this pile and its chapter (if the pile has one). */
function into(project: Project, node: Print, groupId: string, transform: Transform): Print {
  const { chapterId: _was, pinned: _byHand, ...rest } = node;
  const chapterId = project.chapters.find((c) => c.groupId === groupId)?.id;
  return { ...rest, groupId, transform, ...(chapterId ? { chapterId } : {}) };
}

const withPrint = (project: Project, print: Print): Project => ({
  ...project,
  nodes: project.nodes.map((n) => (n.id === print.id ? print : n)),
});

/** A place on the table, seen from a pile. */
function seenFrom(pile: Transform, at: Transform): Transform {
  const r = (pile.rotationDeg * Math.PI) / 180;
  const wx = (at.x - pile.x) / pile.scale;
  const wy = (at.y - pile.y) / pile.scale;
  return {
    x: Math.cos(r) * wx + Math.sin(r) * wy,
    y: -Math.sin(r) * wx + Math.cos(r) * wy,
    scale: at.scale / pile.scale,
    rotationDeg: at.rotationDeg - pile.rotationDeg,
  };
}

/** These prints laid down in a pile, one after the other. The story isn't told again yet. */
function put(project: Project, nodeIds: readonly string[], groupId: string): Project {
  const room = roomIn(project, groupId);
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  // With no dates in the whole box the piles are only the order of the files' names, so going from one
  // to another is always someone's own choice.
  const undated = !project.chapters.some((c) => c.startDate);
  return nodeIds.reduce((now, id) => {
    const node = alone(printOf(now, id)) as Print;
    const print = into(now, node, groupId, room(id));
    const chosen = undated && !isAside(node.groupId) && node.groupId !== groupId;
    // Put in another pile than its date would have, it stays there.
    const strayed = chosen || homeFor(now, node, assets) !== groupId;
    return withPrint(now, groupId !== LEFT_OUT && strayed ? { ...print, pinned: true } : print);
  }, project);
}

/** The empty piles beside the story cleared away, and the story told again. */
function settled(moved: Project): Project {
  // What lies under a print goes along with it.
  const project = tuck(moved);
  const used = new Set(project.nodes.filter((n) => n.kind !== 'note').map((n) => n.groupId));
  const stays = (groupId: string) => !isAside(groupId) || used.has(groupId);
  return retell({
    ...project,
    groups: project.groups.filter((g) => stays(g.id)),
    nodes: project.nodes.filter((n) => stays(n.groupId)),
  });
}

/** The project with this pile on the table, set down below the story when it is new. */
function withAside(project: Project, pile: Aside): Project {
  if (project.groups.some((g) => g.id === pile)) return project;
  const other = pile === LEFT_OUT ? UNSURE : LEFT_OUT;
  const placed = placements(project);
  const boundsOf = (keep: (n: Node) => boolean) =>
    unionBounds(
      project.nodes.filter(keep).map((n) => placementBounds(placed.get(n.id) as Placement)),
    );
  const beside = project.groups.find((g) => g.id === other);
  const prints = beside && boundsOf((n) => n.groupId === other && n.kind !== 'note');
  const story = boundsOf((n) => !isAside(n.groupId));
  const group: Group = {
    id: pile,
    parentId: project.groups.find((g) => g.parentId === null)?.id ?? null,
    transform:
      beside && prints
        ? {
            x: prints.maxX - PRINT_LONG_EDGE / 2 + ASIDE_GAP,
            y: beside.transform.y,
            scale: 1,
            rotationDeg: 0,
          }
        : {
            x: (story?.minX ?? 0) + ASIDE_INSET,
            y: (story?.maxY ?? 0) + ROW_GAP,
            scale: 1,
            rotationDeg: 0,
          },
  };
  return {
    ...project,
    groups: [...project.groups, group],
    nodes: [...project.nodes, asideCard(pile)],
  };
}

/** The pile its date puts it in; nothing when there is no such pile any more. */
function homeFor(
  project: Project,
  node: Print,
  assets = new Map(project.assets.map((a) => [a.id, a])),
): string | undefined {
  const asset = assets.get(node.assetId) as Asset;
  const when = takenAt(asset);
  const sorted = project.chapters.some((c) => c.startDate);
  if (when) return project.chapters.find((c) => belongs(c, when, project.meta))?.groupId;
  if (sorted) return UNSURE;
  // No dates anywhere: the chapters are in the order of the files' names.
  const before = project.nodes
    .flatMap((n) => {
      const a = n.kind === 'note' || isAside(n.groupId) ? undefined : assets.get(n.assetId);
      return a && byName(a, asset) < 0 ? [{ a, groupId: n.groupId }] : [];
    })
    .sort((p, q) => byName(p.a, q.a));
  const first = [...project.chapters].sort((a, b) => a.order - b.order)[0];
  return before[before.length - 1]?.groupId ?? first?.groupId;
}
