/**
 * The worlds a keepsake can live in. Each is drawn by the same table, with its own surface, light
 * and lens. Themes choose one and tune it (Phase 1b); a theme never brings code of its own.
 */
import { MAX_TILT_DEG } from '@recherish/engine';
import type { SurfaceKind } from './surface.ts';

export type World = 'table' | 'page';

export interface WorldSpec {
  surface: SurfaceKind;
  /** How far the camera leans back from straight down when far away. */
  maxTiltDeg: number;
  /** Paper confetti scattered on the surface, under the photos. */
  confetti: boolean;
  /** How strong the picture's grain is (1 for the table). Bright paper wants less. */
  grain: number;
}

export const WORLDS: Record<World, WorldSpec> = {
  /** The family table: wood, window light, seen from a chair. */
  table: { surface: 'wood', maxTiltDeg: MAX_TILT_DEG, confetti: false, grain: 1 },
  /** One big hand-made page, seen from a little above: bright, light, confetti on the paper. */
  page: { surface: 'paper', maxTiltDeg: 18, confetti: true, grain: 0.45 },
};
