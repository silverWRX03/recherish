/**
 * What is on the back of a photo or a home movie: words, a message, and whether both are told in the
 * story. Each change is made to the box as it is by then, so a note kept late never takes away a message
 * that was laid there meanwhile.
 */
import { retell } from '@recherish/autobuilder';
import { type Asset, type Back, localDay, type Node, type Project } from '@recherish/schema';
import type { BackChange } from '@recherish/table';

/** Whether a back is told to everyone during Watch. */
export function tellsInWatch(back: Back | undefined): boolean {
  return Boolean(back?.inStory && (back.note?.trim() || back.voiceAssetId));
}

function printOf(p: Project, nodeId: string): Exclude<Node, { kind: 'note' }> | undefined {
  const node = p.nodes.find((n) => n.id === nodeId);
  return node && node.kind !== 'note' ? node : undefined;
}

/** The message on a print's back. */
export function messageOn(p: Project, nodeId: string): Asset | undefined {
  const id = printOf(p, nodeId)?.back?.voiceAssetId;
  return id === undefined ? undefined : p.assets.find((a) => a.id === id);
}

function change(p: Project, nodeId: string, to: Partial<Record<keyof Back, unknown>>): Project {
  const node = printOf(p, nodeId);
  if (!node) return p;
  const was = node.back;
  const all = { writtenAt: localDay(new Date()), inStory: true, ...was, ...to };
  const back = Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as Back;
  const same = (Object.keys(to) as (keyof Back)[]).every((k) => back[k] === was?.[k]);
  if (same) return p;
  const next = {
    ...p,
    nodes: p.nodes.map((n) => (n.id === nodeId && n.kind !== 'note' ? { ...n, back } : n)),
  };
  // A back that joins or leaves the story changes where Watch stops; re-plan the stops.
  return tellsInWatch(was) === tellsInWatch(back) ? next : retell(next);
}

/** Words written, or the tick set. The same box when nothing is different. */
export function writeBack(p: Project, nodeId: string, to: BackChange): Project {
  return change(p, nodeId, to);
}

/** A message laid on a print. One that lay there before goes out of the box with it: Undo brings it back. */
export function layMessage(p: Project, nodeId: string, message: Asset): Project {
  const before = printOf(p, nodeId)?.back?.voiceAssetId;
  if (!printOf(p, nodeId) || before === message.id) return p;
  // The same recording can lie on two photos: it is in the box once.
  const assets = p.assets.some((a) => a.id === message.id) ? p.assets : [...p.assets, message];
  return without(change({ ...p, assets }, nodeId, { voiceAssetId: message.id }), before);
}

export function removeMessage(p: Project, nodeId: string): Project {
  const before = printOf(p, nodeId)?.back?.voiceAssetId;
  return before === undefined ? p : without(change(p, nodeId, { voiceAssetId: undefined }), before);
}

/** Takes a recording out of the box, unless another back or the story's music still has it. */
function without(p: Project, assetId: string | undefined): Project {
  const used =
    p.theme.songs?.includes(assetId as string) ||
    p.nodes.some((n) => n.back?.voiceAssetId === assetId);
  if (assetId === undefined || used) return p;
  return { ...p, assets: p.assets.filter((a) => a.id !== assetId) };
}
