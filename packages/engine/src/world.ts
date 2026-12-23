import type { Asset, Group, Node, Project, Transform } from '@recherish/schema';

/** Long edge of a print at scale 1, in world units (1 unit = 1 CSS px at zoom 1). */
export const PRINT_LONG_EDGE = 360;
export const CARD_SIZE = { width: 440, height: 280 } as const;
export const NOTE_SIZE = { width: 300, height: 300 } as const;

export interface Size {
  width: number;
  height: number;
}

/** Where a node sits in the world after its groups are applied. */
export interface Placement {
  id: string;
  /** Center, in world units. */
  x: number;
  y: number;
  /** The node's size before scaling (CSS px of its element). */
  base: Size;
  /** World scale (group scales times the node's own). */
  scale: number;
  rotationDeg: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const IDENTITY: Transform = { x: 0, y: 0, scale: 1, rotationDeg: 0 };

/** A child transform seen from the parent's space. */
export function compose(parent: Transform, child: Transform): Transform {
  const r = (parent.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return {
    x: parent.x + parent.scale * (cos * child.x - sin * child.y),
    y: parent.y + parent.scale * (sin * child.x + cos * child.y),
    scale: parent.scale * child.scale,
    rotationDeg: parent.rotationDeg + child.rotationDeg,
  };
}

/** The size of a print's element, from its photo's shape and any quarter turns. */
export function baseSize(node: Node, asset: Asset | undefined): Size {
  if (node.kind === 'note') return node.style === 'chapter_card' ? CARD_SIZE : NOTE_SIZE;
  let w = asset?.width ?? 4;
  let h = asset?.height ?? 3;
  if (node.quarterTurns % 2 === 1) [w, h] = [h, w];
  const k = PRINT_LONG_EDGE / Math.max(w, h);
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

/** Each group's transform in world space, following parents up to the root. */
export function groupTransforms(groups: readonly Group[]): Map<string, Transform> {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const out = new Map<string, Transform>();
  const resolve = (id: string, depth: number): Transform => {
    const done = out.get(id);
    if (done) return done;
    const g = byId.get(id);
    if (!g || depth > 64) return IDENTITY;
    const t =
      g.parentId === null ? g.transform : compose(resolve(g.parentId, depth + 1), g.transform);
    out.set(id, t);
    return t;
  };
  for (const g of groups) resolve(g.id, 0);
  return out;
}

/** Whether a print lies under another one, in a stack. */
export function isUnder(n: Node): boolean {
  return n.kind !== 'note' && typeof n.under === 'string';
}

/**
 * The part of the table that Watch and the TV video show: the chapters and everything in them.
 * Piles outside every chapter (photos with no date yet, photos left out) stay on the table but out
 * of the story, and so does a chapter with nothing left in it but its card. With no chapters yet,
 * the whole table is the story.
 */
export function storyOnly(project: Project): Project {
  if (project.chapters.length === 0) return project;
  const inStory = new Set(project.chapters.map((c) => c.groupId));
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of project.groups) {
      if (g.parentId !== null && inStory.has(g.parentId) && !inStory.has(g.id)) {
        inStory.add(g.id);
        grew = true;
      }
    }
  }
  // A stack of near-identical photos is one photo in the story: the one on top.
  const nodes = project.nodes.filter((n) => inStory.has(n.groupId) && !isUnder(n));
  const bare = emptyChapters(project, nodes);
  if (bare.size) {
    const told = (n: Node) =>
      n.kind !== 'note' || n.chapterId === undefined || !bare.has(n.chapterId);
    return {
      ...project,
      chapters: project.chapters.filter((c) => !bare.has(c.id)),
      nodes: nodes.filter(told),
    };
  }
  return nodes.length === project.nodes.length ? project : { ...project, nodes };
}

/** Chapters with nothing in them but their card: everything else was put in other piles. */
function emptyChapters(project: Project, nodes: readonly Node[]): ReadonlySet<string> {
  const groups = new Map(project.groups.map((g) => [g.id, g.parentId]));
  const byGroup = new Map(project.chapters.map((c) => [c.groupId, c.id]));
  const bare = new Set(project.chapters.map((c) => c.id));
  const seen = new Set<string>();
  for (const n of nodes) {
    if ((n.kind === 'note' && n.style === 'chapter_card') || seen.has(n.groupId)) continue;
    seen.add(n.groupId);
    let at: string | null | undefined = n.groupId;
    for (let depth = 0; at && depth < 64; depth++) {
      const chapter = byGroup.get(at);
      if (chapter) {
        bare.delete(chapter);
        break;
      }
      at = groups.get(at);
    }
  }
  return bare;
}

/** Every node's world placement. Pure: same project, same answer. */
export function placements(project: Project): Map<string, Placement> {
  const groups = groupTransforms(project.groups);
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const out = new Map<string, Placement>();
  for (const node of project.nodes) {
    const parent = groups.get(node.groupId) ?? IDENTITY;
    const t = compose(parent, node.transform);
    const asset = node.kind === 'note' ? undefined : assets.get(node.assetId);
    out.set(node.id, {
      id: node.id,
      x: t.x,
      y: t.y,
      base: baseSize(node, asset),
      scale: t.scale,
      rotationDeg: t.rotationDeg,
    });
  }
  return out;
}

/** The axis-aligned box around a rotated, scaled print. */
export function placementBounds(p: Placement): Bounds {
  const r = (p.rotationDeg * Math.PI) / 180;
  const hw = (p.base.width * p.scale) / 2;
  const hh = (p.base.height * p.scale) / 2;
  const ex = Math.abs(Math.cos(r)) * hw + Math.abs(Math.sin(r)) * hh;
  const ey = Math.abs(Math.sin(r)) * hw + Math.abs(Math.cos(r)) * hh;
  return { minX: p.x - ex, minY: p.y - ey, maxX: p.x + ex, maxY: p.y + ey };
}

export function unionBounds(items: Iterable<Bounds>): Bounds | null {
  let b: Bounds | null = null;
  for (const it of items) {
    if (!b) b = { ...it };
    else {
      b.minX = Math.min(b.minX, it.minX);
      b.minY = Math.min(b.minY, it.minY);
      b.maxX = Math.max(b.maxX, it.maxX);
      b.maxY = Math.max(b.maxY, it.maxY);
    }
  }
  return b;
}
