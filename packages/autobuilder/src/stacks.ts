/**
 * Photos that are nearly the same lie as one stack: a burst, or the same picture saved twice. The best one
 * is on top, and a stack is one photo in the story. What was stacked, taken out or put on top by hand
 * stays so: only a photo that has just come in can start a stack or join one.
 */
import { rng } from '@recherish/engine';
import { type Asset, type Node, type Project, type Transform, takenAt } from '@recherish/schema';
import { byName, isLeftOut, nodeId } from './piles.ts';
import { talkedAt } from './voices.ts';

type Print = Exclude<Node, { kind: 'note' }>;

/** How many of a mark's 64 answers may differ, for two photos of a burst and for two copies of one. */
const BURST_DIFFERS = 10;
const COPY_DIFFERS = 3;
/** In a burst, a photo is taken at most this long after one before it. */
const BURST_MS = 10_000;
/** Copies have the same shape, but for a pixel lost in making one smaller. */
const SHAPE = 0.015;

/** The print this one lies under, if it is in a stack and not on top of it. */
export function under(node: Node | undefined): string | undefined {
  return node && node.kind !== 'note' && typeof node.under === 'string' ? node.under : undefined;
}

/** The prints lying under this one. */
export function othersOf(project: Project, id: string): Print[] {
  return project.nodes.filter((n): n is Print => under(n) === id);
}

// ---- Finding them ----------------------------------------------------------------------------------

interface Photo {
  id: string;
  asset: Asset;
  mark: readonly [number, number];
  /** The camera's own moment, when it says one: for bursts. */
  at: number | undefined;
  node: Print | undefined;
}

/**
 * The stacks that photos new to the box make: for each print that goes under another, the one it goes
 * under. `assets` are all of the box's photos; those without a print yet are the new ones.
 */
export function newStacks(project: Project, assets: readonly Asset[]): Map<string, string> {
  const nodes = new Map(project.nodes.map((n) => [n.id, n]));
  const onOthers = new Set(project.nodes.map(under));
  const over = talkedAt(project);
  const photos = assets.flatMap((asset): Photo[] => {
    const id = nodeId(asset);
    const node = nodes.get(id);
    const mark = asset.type === 'image' ? asset.look?.mark : undefined;
    if (!mark || node?.kind === 'note' || isLeftOut(node)) return [];
    // Taken out of a stack by hand: on its own for good, with nothing going under it either.
    if (node?.under === null && !onOthers.has(id)) return [];
    // A screenshot starts among the photos left out.
    if (!node && asset.look?.screenshot) return [];
    const halves = [mark.slice(0, 8), mark.slice(8)].map((h) => Number.parseInt(h, 16) | 0);
    return [{ id, asset, mark: halves as [number, number], at: momentOf(asset), node }];
  });
  if (!photos.some((p) => !p.node)) return new Map();

  // Which belong together: the copies, and the copies and bursts.
  const copies = new Together(photos.map((p) => p.id));
  const stacks = new Together(photos.map((p) => p.id));
  for (const p of photos) {
    const top = under(p.node);
    if (top !== undefined) stacks.join(top, p.id);
  }
  for (const [i, p] of photos.entries()) {
    for (let j = i + 1; j < photos.length; j++) {
      const q = photos[j] as Photo;
      if ((p.node && q.node) || differs(p, q) > COPY_DIFFERS || !sameShape(p, q)) continue;
      if (twoMoments(p.asset, q.asset)) continue;
      copies.join(p.id, q.id);
      stacks.join(p.id, q.id);
    }
  }
  const inTime = photos
    .filter((p): p is Photo & { at: number } => p.at !== undefined)
    .sort((a, b) => a.at - b.at || byName(a.asset, b.asset));
  for (const [i, p] of inTime.entries()) {
    // Not only the one just before it: two people may have been taking photos at once.
    for (let j = i - 1; j >= 0; j--) {
      const q = inTime[j] as Photo & { at: number };
      if (p.at - q.at > BURST_MS) break;
      if ((p.node && q.node) || differs(p, q) > BURST_DIFFERS) continue;
      stacks.join(q.id, p.id);
    }
  }

  const found = new Map<string, string>();
  for (const all of stacks.groups(photos)) {
    const loose = all.filter((p) => under(p.node) === undefined);
    if (!loose.some((p) => !p.node) || loose.length < 2) continue;
    const taken = new Set(all.flatMap((p) => under(p.node) ?? []));
    const stay = loose.filter((p) => taken.has(p.id) || over.has(p.id) || touched(p.node));
    const tops = stay.length ? stay : [best(notPassed(loose, copies), copies)];
    for (const p of loose) {
      if (tops.includes(p)) continue;
      // Under one with no date, a photo with one would be lost to the story.
      const over = nearest(
        p,
        tops.filter((t) => !takenAt(p.asset) || takenAt(t.asset)),
      );
      if (over) found.set(p.id, over.id);
    }
  }
  return found;
}

/** Written on, picked, kept, or put somewhere by hand: it never goes under another by itself. */
function touched(node: Print | undefined): boolean {
  if (!node) return false;
  const { back, picked, pinned, seen } = node;
  return Boolean(
    back?.note?.trim() ||
      back?.voiceAssetId ||
      picked ||
      pinned ||
      seen === 'kept' ||
      node.under === null,
  );
}

/**
 * Those that nobody has passed over for another. The same picture once more is passed over as well, however large it
 * is: with nothing else in the stack, the one they have seen stays on top.
 */
function notPassed(loose: readonly Photo[], copies: Together): readonly Photo[] {
  const passed = (p: Photo) => p.node?.seen === 'passed';
  const others = copies.groups(loose).filter((same) => !same.some(passed));
  return others.length ? others.flat() : loose.filter(passed);
}

/** Of copies, the one that knows its date, then the largest. Of a burst, the sharpest. */
function best(all: readonly Photo[], copies: Together): Photo {
  const originals = copies.groups(all).map((same) => first(same, byWorth));
  return first(originals, (a, b) => sharp(b) - sharp(a) || byWorth(a, b));
}
const byWorth = (a: Photo, b: Photo) =>
  Number(Boolean(takenAt(b.asset))) - Number(Boolean(takenAt(a.asset))) ||
  pixels(b) - pixels(a) ||
  sharp(b) - sharp(a) ||
  byName(a.asset, b.asset);
const sharp = (p: Photo) => p.asset.look?.sharp ?? 0;
const pixels = ({ asset }: Photo) => (asset.width ?? 0) * (asset.height ?? 0);
const first = <T>(all: readonly T[], order: (a: T, b: T) => number) => [...all].sort(order)[0] as T;
const nearest = (p: Photo, tops: readonly Photo[]): Photo | undefined =>
  first(tops, (a, b) => differs(p, a) - differs(p, b) || byName(a.asset, b.asset));

/** The moment on the camera's clock. A name with only a day in it was given noon, which is no moment. */
function momentOf(asset: Asset): number | undefined {
  const at = asset.capturedAt;
  if (!at || takenAt(asset) !== at) return undefined;
  if (asset.dateSource === 'filename' && at.slice(11, 19) === '12:00:00') return undefined;
  return Date.parse(at);
}

/** Two cameras' own dates on two days: the same view twice, not the same photo. */
function twoMoments(a: Asset, b: Asset): boolean {
  const [p, q] = [takenAt(a), takenAt(b)];
  return Boolean(p && q && p.slice(0, 10) !== q.slice(0, 10));
}

function sameShape(p: Photo, q: Photo): boolean {
  const [a, b] = [p, q].map(({ asset }) => (asset.width ?? 0) / (asset.height || 1)) as [
    number,
    number,
  ];
  return Math.abs(a - b) <= SHAPE * Math.max(a, b);
}

function differs(p: Photo, q: Photo): number {
  return ones(p.mark[0] ^ q.mark[0]) + ones(p.mark[1] ^ q.mark[1]);
}

/** How many ones there are in 32 bits. */
function ones(bits: number): number {
  let n = bits - ((bits >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Things joined two by two, and the groups they come to. */
class Together {
  private readonly to: Map<string, string>;
  constructor(ids: readonly string[]) {
    this.to = new Map(ids.map((id) => [id, id]));
  }
  private end(id: string): string {
    let at = id;
    for (let next = this.to.get(at); next !== undefined && next !== at; next = this.to.get(at))
      at = next;
    if (at !== id) this.to.set(id, at);
    return at;
  }
  join(a: string, b: string): void {
    // The top of a stack may be a photo we know nothing about, such as one from before we looked.
    for (const id of [a, b]) if (!this.to.has(id)) this.to.set(id, id);
    this.to.set(this.end(b), this.end(a));
  }
  groups(all: readonly Photo[]): Photo[][] {
    const found = new Map<string, Photo[]>();
    for (const p of all) {
      const end = this.end(p.id);
      const group = found.get(end);
      if (group) group.push(p);
      else found.set(end, [p]);
    }
    return [...found.values()];
  }
}

// ---- Lying in one ----------------------------------------------------------------------------------

/** How the first two under the top stick out from it; any more lie straight under those. */
const PEEK = [
  { x: 9, y: 8, turn: 3.4 },
  { x: -9, y: 6, turn: -2.8 },
] as const;

/**
 * Every print that is under another lies where that one lies, in its pile, a little askew so its corners
 * show. Done after anything has moved: a stack always goes as one.
 */
export function tuck(project: Project): Project {
  const below = new Map<string, Print[]>();
  for (const n of project.nodes) {
    const top = under(n);
    if (top !== undefined) below.set(top, [...(below.get(top) ?? []), n as Print]);
  }
  if (!below.size) return project;
  return {
    ...project,
    nodes: project.nodes.flatMap((n) => {
      if (under(n) !== undefined) return [];
      const others = n.kind === 'note' ? undefined : below.get(n.id);
      if (!others) return [n];
      // Counted from the top down: the last two are drawn just under it, and are the ones seen.
      return [...others.map((o, i) => laid(project, o, others.length - 1 - i, n as Print)), n];
    }),
  };
}

function laid(project: Project, print: Print, k: number, top: Print): Print {
  const r = rng(project.seed, print.id);
  const { x, y, turn } = PEEK[k % 2] as (typeof PEEK)[number];
  const askew = k < 2 ? r.range(0.8, 1.2) : 0.6;
  const transform: Transform = {
    x: top.transform.x + x * askew,
    y: top.transform.y + y * askew,
    scale: top.transform.scale,
    rotationDeg: top.transform.rotationDeg + turn * askew,
  };
  const { chapterId: _was, pinned: _byHand, ...rest } = print;
  return {
    ...rest,
    groupId: top.groupId,
    ...(top.chapterId ? { chapterId: top.chapterId } : {}),
    transform,
  };
}

// ---- By hand ---------------------------------------------------------------------------------------

/** Another one of the stack on top. It takes the place of the one that was. */
export function onTop(project: Project, id: string): Project {
  const node = project.nodes.find((n) => n.id === id);
  const was = project.nodes.find((n) => n.id === under(node));
  if (!node || node.kind === 'note' || !was || was.kind === 'note') return project;
  return tuck({
    ...project,
    nodes: project.nodes.map((n): Node => {
      if (n.kind === 'note') return n;
      if (n.id === id) {
        const { under: _up, ...rest } = n;
        return {
          ...rest,
          groupId: was.groupId,
          transform: was.transform,
          ...(was.chapterId ? { chapterId: was.chapterId } : {}),
          ...(was.pinned ? { pinned: true } : {}),
        };
      }
      return n.id === was.id || n.under === was.id ? { ...n, under: id } : n;
    }),
  });
}
