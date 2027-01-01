/**
 * The scenes of a home movie (V1). A print shows one scene, and "Another scene" lays a second print of the
 * same movie beside it. The movie's file never changes: a scene is where it starts and ends, on the print.
 */
import { endInAPause, type MoviePart, moviePart } from '@recherish/engine';
import type { Asset, Node, Project } from '@recherish/schema';
import { retell } from './retell.ts';
import { nextTo } from './room.ts';

type MoviePrint = Extract<Node, { kind: 'video' }>;

/** The first dance may be the whole dance. */
export const LONGEST_SCENE_SEC = 600;
/** Shorter than this and nobody has seen what it was. */
export const SHORTEST_SCENE_SEC = 1;
/** With less than this left of a movie, there is no other scene in it. */
const WORTH_ANOTHER_SEC = 2;

/** This scene as it can be: inside a movie this long, not too short and not too long, in whole thousandths. */
export function sceneIn(durationSec: number, { startSec, endSec }: MoviePart): MoviePart {
  const least = Math.min(SHORTEST_SCENE_SEC, durationSec);
  const start = Math.min(Math.max(startSec, 0), durationSec - least);
  const end = Math.min(Math.max(endSec, start + least), start + LONGEST_SCENE_SEC, durationSec);
  // Never past its last moment, or it would be a scene that has to be cut again wherever it is shown.
  const thousandths = (sec: number) => Math.floor(sec * 1000 + 1e-6) / 1000;
  return { startSec: thousandths(start), endSec: thousandths(end) };
}

/**
 * The scene somebody chose for this print. From then on it always has its moment in the story. Without one, it plays
 * what the look would have it play, as if nobody had chosen.
 */
export function chooseScene(
  project: Project,
  nodeId: string,
  part: MoviePart | undefined,
): Project {
  const found = movieOn(project, nodeId);
  if (!found?.asset.durationSec) return project;
  const { node, asset } = found;
  if (!part) {
    const { videoPart: chosen, ...rest } = node;
    return chosen ? retell(inTheirOrder(withPrint(project, rest), asset)) : project;
  }
  const videoPart = sceneIn(asset.durationSec as number, part);
  const was = node.videoPart;
  if (was?.startSec === videoPart.startSec && was.endSec === videoPart.endSec) return project;
  return retell(inTheirOrder(withPrint(project, { ...node, videoPart }), asset));
}

/** "Sound off", for one print. Once more, and it is heard again. */
export function soundOff(project: Project, nodeId: string): Project {
  const node = movieOn(project, nodeId)?.node;
  if (!node) return project;
  const { silent, ...rest } = node;
  return withPrint(project, silent ? rest : { ...rest, silent: true });
}

/** Whether there is anything left of this print's movie for another scene. */
export function hasAnother(project: Project, nodeId: string, partSec?: number): boolean {
  const found = movieOn(project, nodeId);
  return found !== undefined && freeScene(project, found, partSec) !== undefined;
}

/**
 * A second print of the same movie beside this one, with a scene of its own: the one that comes next, until
 * somebody chooses another. Nothing when all of the movie is on the table already. `partSec` is how long a
 * movie plays in this look when nobody has chosen its scene.
 */
export function anotherScene(
  project: Project,
  nodeId: string,
  partSec?: number,
): { project: Project; nodeId: string } | undefined {
  const found = movieOn(project, nodeId);
  const videoPart = found && freeScene(project, found, partSec);
  if (!found || !videoPart) return undefined;
  const { node, asset } = found;
  const taken = new Set(project.nodes.map((n) => n.id));
  let k = 2;
  while (taken.has(`n-${asset.id}-${k}`)) k++;
  const id = `n-${asset.id}-${k}`;
  // What was written on the back, and "Show longer", were said about the scene before.
  const { chapterId, pinned, silent } = node;
  const print: MoviePrint = {
    id,
    kind: 'video',
    assetId: asset.id,
    groupId: node.groupId,
    ...(chapterId ? { chapterId } : {}),
    transform: nextTo(project, node, id),
    quarterTurns: node.quarterTurns,
    // Put somewhere by hand, the first one stays there. This one stays with it.
    ...(pinned ? { pinned } : {}),
    videoPart,
    // Whatever nobody is to hear may go on in this scene.
    ...(silent ? { silent } : {}),
  };
  const nodes = project.nodes.flatMap((n) => (n.id === node.id ? [n, print] : [n]));
  return { project: retell(inTheirOrder({ ...project, nodes }, asset)), nodeId: id };
}

// ---- Within one movie ------------------------------------------------------------------------------

function movieOn(project: Project, nodeId: string): { node: MoviePrint; asset: Asset } | undefined {
  const node = project.nodes.find((n) => n.id === nodeId);
  const asset =
    node?.kind === 'video' ? project.assets.find((a) => a.id === node.assetId) : undefined;
  return node?.kind === 'video' && asset ? { node, asset } : undefined;
}

const withPrint = (project: Project, print: MoviePrint): Project => ({
  ...project,
  nodes: project.nodes.map((n) => (n.id === print.id ? print : n)),
});

const isOf = (n: Node, asset: Asset): n is MoviePrint =>
  n.kind === 'video' && n.assetId === asset.id;

/** The first stretch no print shows yet, after this scene, or else before it. */
function freeScene(
  project: Project,
  { node, asset }: { node: MoviePrint; asset: Asset },
  partSec?: number,
): MoviePart | undefined {
  const long = asset.durationSec;
  if (!long) return undefined;
  const shown = project.nodes
    .filter((n) => isOf(n, asset))
    .map((n) => moviePart(n, asset, partSec))
    .sort((a, b) => a.startSec - b.startSec);
  const free: MoviePart[] = [];
  let from = 0;
  for (const s of [...shown, { startSec: long, endSec: long }]) {
    if (s.startSec - from >= WORTH_ANOTHER_SEC) free.push({ startSec: from, endSec: s.startSec });
    from = Math.max(from, s.endSec);
  }
  const { endSec } = moviePart(node, asset, partSec);
  const next = free.find((f) => f.startSec >= endSec - 0.001) ?? free.at(-1);
  if (!next) return undefined;
  const usual = moviePart({ ...node, videoPart: undefined } as Node, undefined, partSec);
  const lasts = Math.min(usual.endSec - usual.startSec, next.endSec - next.startSec);
  const ends = endInAPause(next.startSec + lasts, lasts, next.endSec, asset.loud?.pauses ?? []);
  return sceneIn(long, { startSec: next.startSec, endSec: ends });
}

/**
 * The scenes of a movie are told as they happened: among themselves its prints lie in that order. The other
 * prints stay where they are.
 */
function inTheirOrder(project: Project, asset: Asset): Project {
  const scenes = project.nodes.filter((n) => isOf(n, asset));
  const startOf = (n: Node) => moviePart(n, asset).startSec;
  const sorted = [...scenes].sort((a, b) => startOf(a) - startOf(b));
  if (sorted.every((n, i) => n === scenes[i])) return project;
  let k = 0;
  return {
    ...project,
    nodes: project.nodes.map((n) => (isOf(n, asset) ? (sorted[k++] as Node) : n)),
  };
}
