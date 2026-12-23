/** Stand-in until ground's own is merged. */
import type { ActPlan, Favorite, LinePlan } from '@recherish/themes';
import type { SceneFrame } from './scene.ts';

export interface Stage {
  plan: LinePlan;
  seed: number;
  weight: number;
  under: HTMLElement;
  over: HTMLElement;
  arrival(stop: string): number;
  leaving(stop: string): number;
  fav(act: ActPlan): Favorite;
}
export interface Frame extends SceneFrame {
  reveal: number;
  weights: readonly number[];
}
export interface Drawn {
  draw(frame: Frame): void;
}
export interface GroundAsk {
  act: ActPlan;
  index: number;
  whole: { x: number; y: number; w: number; h: number };
  k: number;
  colors: readonly [string, string];
}
