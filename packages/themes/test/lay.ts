import { lensFor, STAGE, toPicture } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import {
  favoritesOf,
  type Keepsake,
  type LinePlan,
  layoutKeepsake,
  themeFor,
} from '../src/index.ts';

export interface Laid {
  keepsake: Keepsake;
  line: LinePlan;
}

/** A box laid out as one line, as Celebration does it. */
export function lay(box: Project): Laid {
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, themeFor('celebration'), favoriteFor ? { favoriteFor } : {});
  if (!keepsake.line) throw new Error('not laid out as a line');
  return { keepsake, line: keepsake.line };
}

/** Where a place in the world is on the picture while the camera rests at a stop, from its middle. */
export function seenAt({ keepsake, line }: Laid, stopId: string) {
  const target = keepsake.project.camera.stops.find((s) => s.id === stopId)?.target;
  if (target?.kind !== 'pose') throw new Error(`${stopId} is not a view`);
  const { pose } = target;
  const lens = lensFor(pose.zoom, STAGE.height, line.lean);
  return (x: number, y: number) => {
    const p = toPicture(pose, pose.zoom, lens, x, y);
    return { ...p, scale: p.scale * pose.zoom };
  };
}

/** Half the picture, for asking whether something is inside it. */
export const HALF = { x: STAGE.width / 2, y: STAGE.height / 2 };
