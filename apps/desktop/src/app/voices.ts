/**
 * Voices over the show (docs/phases/phase-3.md, 3g), as the box holds them. Each change is made to the box as it is by
 * then, like those to the backs (`backs.ts`).
 */
import { retell } from '@recherish/autobuilder';
import type { Asset, Project, VoiceOver } from '@recherish/schema';

/** Where in the show somebody begins to talk: `placeOf` in the engine says it. */
export type Place = Pick<VoiceOver, 'nodeId' | 'afterSec'>;

/** Whether anything in the box still has this recording: a back, the show, or the music. */
export function isUsed(p: Project, assetId: string): boolean {
  return p.theme.songs?.includes(assetId) === true || isSaid(p, assetId);
}

/** Whether this is somebody talking, on a back or over the show, and not a song. */
export function isSaid(p: Project, assetId: string): boolean {
  return (
    p.nodes.some((n) => n.back?.voiceAssetId === assetId) ||
    p.voiceOvers?.some((v) => v.voiceAssetId === assetId) === true
  );
}

/** Takes a recording out of the box, unless something still has it. */
export function without(p: Project, assetId: string | undefined): Project {
  if (assetId === undefined || isUsed(p, assetId)) return p;
  return { ...p, assets: p.assets.filter((a) => a.id !== assetId) };
}

/** What somebody said over the show, from this place on. `instead`: the voice it takes the place of. */
export function layVoice(p: Project, place: Place, said: Asset, instead?: string): Project {
  const was = p.voiceOvers?.find((v) => v.id === instead);
  const { nodeId, afterSec } = place;
  const voice: VoiceOver = {
    id: was?.id ?? freeId(p),
    voiceAssetId: said.id,
    ...(nodeId ? { nodeId } : {}),
    afterSec,
  };
  const others = (p.voiceOvers ?? []).filter((v) => v !== was);
  const assets = p.assets.some((a) => a.id === said.id) ? p.assets : [...p.assets, said];
  // Its photo always has its moment from now on.
  return without(retell({ ...p, assets, voiceOvers: [...others, voice] }), was?.voiceAssetId);
}

export function removeVoice(p: Project, id: string): Project {
  const was = p.voiceOvers?.find((v) => v.id === id);
  if (!was) return p;
  const { voiceOvers = [], ...rest } = p;
  const left = voiceOvers.filter((v) => v !== was);
  return without(retell(left.length ? { ...rest, voiceOvers: left } : rest), was.voiceAssetId);
}

function freeId({ voiceOvers = [] }: Project): string {
  const taken = new Set(voiceOvers.map((v) => v.id));
  let n = voiceOvers.length + 1;
  while (taken.has(`over-${n}`)) n++;
  return `over-${n}`;
}
