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
  /** How strong the unseen speckle is (`grain.ts`; 1 for the table). Bright paper wants less. */
  grain: number;
  /**
   * The light over it: the surface's own (`clear`, the default), or `soft`, low and gentle from
   * one side, with the edges in warm shade and an ending that goes down into evening.
   */
  light?: 'clear' | 'soft';
}

/** Little paper pockets holding each photo to the surface. */
export type Corners = 'none' | 'black' | 'white' | 'gold';

/** A page from an album, lying on the prints around it. Its middle and its size, in world units. */
export interface AlbumPage {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  /** The prints that lie on it. */
  photos: readonly string[];
}

/** A word lettered on the surface, in world units: the name, the years, a chapter's title. */
export interface Lettering {
  id: string;
  text: string;
  role: 'name' | 'years' | 'title' | 'subtitle';
  /** The middle of the word (align 'center') or the middle of its left edge (align 'left'). */
  x: number;
  y: number;
  /** Letter height. */
  size: number;
  align: 'center' | 'left';
  rotationDeg: number;
}

export const WORLDS: Record<World, WorldSpec> = {
  /** The family table: wood, window light, seen from a chair. */
  table: { surface: 'wood', maxTiltDeg: MAX_TILT_DEG, confetti: false, grain: 1 },
  /** One big hand-made page, seen from a little above: bright, light, confetti on the paper. */
  page: { surface: 'paper', maxTiltDeg: 18, confetti: true, grain: 0.45 },
};
