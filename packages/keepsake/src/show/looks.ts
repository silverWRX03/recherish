/**
 * What draws each choice a look or a favorite can make: one module for each, and nothing else to change
 * when there is a new one. One that is only a stand-in says so.
 */
import type { Favorite, Theme } from '@recherish/themes';
import { dusk } from './dusk.ts';
import { evening } from './evening.ts';
import { plaster } from './plaster.ts';
import type { GroundBuild, Material, OpeningBuild, SceneBuild, TurnBuild } from './stage.ts';
import { strands } from './strands.ts';
import { strokes } from './strokes.ts';
import { sun } from './sun.ts';
import { onBoards, onClay, onGrass, onPaper, onWater } from './surfaces.ts';
import { plainNumber } from './titles.ts';
import { window } from './window.ts';

export const GROUNDS: Record<Favorite['ground']['surface'], GroundBuild> = {
  grass: onGrass,
  boards: onBoards,
  clay: onClay,
  water: onWater,
  paper: onPaper,
  plaster,
  map: onPaper, // a stand-in
};

/** Built stretch by stretch, or `{ whole: ... }` for one that is built in one go. */
export const MATERIALS: Record<Favorite['line']['material'], Material> = {
  strokes,
  foil: strokes, // a stand-in
  strands,
  marker: strokes, // a stand-in
};

/** The look's own light, over everything. `clear` and `soft` have none of their own here. */
export const LIGHTS: Partial<Record<Theme['world']['light'], SceneBuild>> = { window };

/** What the look does as a part of the life begins. Confetti is the air's work. */
export const TURNS: Partial<Record<Theme['motion']['chapterTurn'], TurnBuild>> = { sun };

/** What the look ends with, over the pull-back. */
export const ENDINGS: Partial<Record<Theme['motion']['ending'], SceneBuild>> = {
  dusk,
  'lights-down': evening, // a stand-in
};

/** What a sheet opens with, besides its words. */
export const OPENINGS: Partial<Record<Favorite['opening']['kind'], OpeningBuild>> = {
  numbers: plainNumber, // a stand-in
};

/** What falls at the end instead of paper, and what fills the air instead of flashes. */
export const FALLS: Partial<Record<Favorite['finish']['falls'], SceneBuild>> = {};
export const AIRS: Partial<Record<Favorite['finish']['air'], SceneBuild>> = {};
