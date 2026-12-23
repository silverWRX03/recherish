/**
 * What draws each choice a look or a favorite can make: one module for each, and nothing else to change
 * when there is a new one. One that is only a stand-in says so.
 */
import type { Favorite, Theme } from '@recherish/themes';
import { evening } from './evening.ts';
import { onMap } from './map.ts';
import { marker } from './marker.ts';
import {
  balloonsBeside,
  foilBalloon,
  goldNumbers,
  lightsDown,
  mirrorBall,
  onSheets,
  theDrop,
} from './party.ts';
import type { GroundBuild, Material, OpeningBuild, SceneBuild, TurnBuild } from './stage.ts';
import { lastStamp, partStamp } from './stamp.ts';
import { strokes } from './strokes.ts';
import { onBoards, onClay, onGrass, onPaper, onWater } from './surfaces.ts';
import { unfolds } from './unfold.ts';

export const GROUNDS: Record<Favorite['ground']['surface'], GroundBuild> = {
  grass: onGrass,
  boards: onBoards,
  clay: onClay,
  water: onWater,
  // In a color for each part of the life it is sheets of paper, one over the other.
  paper: (stage, spec) =>
    stage.fav(spec.act).ground.parts ? onSheets(stage, spec) : onPaper(stage, spec),
  plaster: onPaper, // a stand-in
  map: onMap,
};

/** Built stretch by stretch, or `{ whole: ... }` for one that is built in one go. */
export const MATERIALS: Record<Favorite['line']['material'], Material> = {
  strokes,
  foil: { whole: foilBalloon },
  strands: strokes, // a stand-in
  marker,
};

/** The look's own light, over everything. `clear` and `soft` have none of their own here. */
export const LIGHTS: Partial<Record<Theme['world']['light'], SceneBuild>> = {};

/** What the look does as a part of the life begins. Confetti is the air's work. */
export const TURNS: Partial<Record<Theme['motion']['chapterTurn'], TurnBuild>> = {
  stamp: partStamp,
  race: balloonsBeside,
};

/** What the look ends with, over the pull-back. */
export const ENDINGS: Partial<Record<Theme['motion']['ending'], SceneBuild>> = {
  whole: lastStamp,
  dusk: evening, // a stand-in
  'lights-down': lightsDown,
};

/** What a sheet opens with, besides its words. */
export const OPENINGS: Partial<Record<Favorite['opening']['kind'], OpeningBuild>> = {
  unfolds,
  numbers: goldNumbers,
};

/** What falls at the end instead of paper, and what fills the air instead of flashes. */
export const FALLS: Partial<Record<Favorite['finish']['falls'], SceneBuild>> = {
  balloons: theDrop,
};
export const AIRS: Partial<Record<Favorite['finish']['air'], SceneBuild>> = {
  mirror: mirrorBall,
};
