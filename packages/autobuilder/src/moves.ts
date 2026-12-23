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
  rng,
  unionBounds,
} from '@recherish/engine';
import {
  type Asset,
  type Group,
  LONGEST_NAME,
  type Node,
  type Occasion,
  type Project,
  type Transform,
  takenAt,
  titleFor,
} from '@recherish/schema';
import { buildStory, partsByDate } from './build.ts';
import { belongs } from './parts.ts';
import {
  ASIDE_GAP,
  ASIDE_INSET,
  type Aside,
  asideCard,
  asideSlot,
  byName,
  CELL_H,
  CELL_W,
  isAside,
  isLeftOut,
  LEFT_OUT,
  ROW_GAP,
  UNSURE,
} from './piles.ts';
import { retell } from './retell.ts';
import { keyOf } from './same.ts';
import { beforeTitle, isOurs } from './words.ts';

/** Puts a print into a pile, at a place on the table. */
export function moveTo(project: Project, nodeId: string, groupId: string, at: Transform): Project {
  const node = printOf(project, nodeId);
  if (!node || !project.groups.some((g) => g.id === groupId)) return project;
  const g = groupTransforms(project.groups).get(groupId) as Transform;
  const r = (g.rotationDeg * Math.PI) / 180;
  const wx = (at.x - g.x) / g.scale;
  const wy = (at.y - g.y) / g.scale;
  const inPile: Transform = {
    x: Math.cos(r) * wx + Math.sin(r) * wy,
    y: -Math.sin(r) * wx + Math.cos(r) * wy,
    scale: at.scale / g.scale,
    rotationDeg: at.rotationDeg - g.rotationDeg,
  };
  return settled(project, { ...into(project, node, groupId, inPile), pinned: true });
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
  const node = printOf(project, nodeId);
  if (!node || !project.groups.some((g) => g.id === groupId)) return project;
  const spot = isAside(groupId)
    ? freeSlot(project, groupId, nodeId)
    : emptiest(project, groupId, nodeId);
  const print = into(project, node, groupId, spot);
  // Put in another pile than its date would have, it stays there. With no dates in the whole box the piles
  // are only the order of the files' names, so going from one to another is always someone's own choice.
  const undated = !project.chapters.some((c) => c.startDate);
  const chosen = undated && !isAside(node.groupId) && node.groupId !== groupId;
  const strayed = chosen || homeFor(project, node) !== groupId;
  return settled(project, groupId !== LEFT_OUT && strayed ? { ...print, pinned: true } : print);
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
}

/**
 * The lid written again. Where another day or another occasion makes other parts, the table is sorted afresh;
 * every note, turn and print put somewhere by hand is kept. Otherwise it stays exactly as it is, and only the
 * words on the cards change.
 */
export function changeLid(project: Project, lid: Lid): Project {
  const { birthday, since, until, ...meta } = project.meta;
  const [oldName = '', newName = ''] = [meta.subjects[0], lid.subjects[0]];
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
    },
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

/** The print, in this pile and its chapter (if the pile has one). */
function into(project: Project, node: Print, groupId: string, transform: Transform): Print {
  const { chapterId: _was, pinned: _byHand, ...rest } = node;
  const chapterId = project.chapters.find((c) => c.groupId === groupId)?.id;
  return { ...rest, groupId, transform, ...(chapterId ? { chapterId } : {}) };
}

/** The print put down, the empty piles beside the story cleared away, and the story told again. */
function settled(project: Project, print: Print): Project {
  const nodes = project.nodes.map((n) => (n.id === print.id ? print : n));
  const used = new Set(nodes.filter((n) => n.kind !== 'note').map((n) => n.groupId));
  const stays = (groupId: string) => !isAside(groupId) || used.has(groupId);
  return retell({
    ...project,
    groups: project.groups.filter((g) => stays(g.id)),
    nodes: nodes.filter((n) => stays(n.groupId)),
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

/** The first place in one of the piles beside the story with no print in it. */
function freeSlot(project: Project, pile: Aside, nodeId: string): Transform {
  const taken = project.nodes.filter(
    (n) => n.groupId === pile && n.kind !== 'note' && n.id !== nodeId,
  );
  const r = rng(project.seed, pile);
  for (let k = 0; ; k++) {
    const slot = asideSlot(k, r);
    const free = taken.every(
      (n) => Math.hypot(n.transform.x - slot.x, n.transform.y - slot.y) > PRINT_LONG_EDGE * 0.28,
    );
    if (free) return slot;
  }
}

/** The pile its date puts it in; nothing when there is no such pile any more. */
function homeFor(project: Project, node: Print): string | undefined {
  const assets = new Map(project.assets.map((a) => [a.id, a]));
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

/** The emptiest place in a chapter's pile: usually the gap the print left when it was taken out. */
function emptiest(project: Project, groupId: string, nodeId: string): Transform {
  const r = rng(project.seed, `back:${nodeId}`);
  const rotationDeg = r.range(-4, 4);
  const pile = project.nodes
    .filter((n) => n.groupId === groupId && n.kind !== 'note' && n.id !== nodeId)
    .map((n) => n.transform);
  if (!pile.length) return { x: 0, y: 0, scale: 1, rotationDeg };
  const xs = pile.map((t) => t.x);
  const ys = pile.map((t) => t.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  let best = { x: left, y: bottom + CELL_H, room: 0 };
  for (let y = top; y <= bottom + 1; y += CELL_H / 4) {
    for (let x = left; x <= right + 1; x += CELL_W / 4) {
      const room = Math.min(...pile.map((t) => Math.hypot(t.x - x, t.y - y)));
      if (room > best.room + 1e-6) best = { x, y, room };
    }
  }
  // No gap to speak of: it starts a new row.
  if (best.room < CELL_H * 0.7) return { x: left, y: bottom + CELL_H, scale: 1, rotationDeg };
  return { x: best.x, y: best.y, scale: 1, rotationDeg };
}
