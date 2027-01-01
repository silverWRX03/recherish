import {
  atOnce,
  compiling,
  type InTurns,
  type LineTrack,
  layLine,
  type SongSheet,
  STAGE,
  type Timeline,
} from '@recherish/engine';
import type { Project, Stop } from '@recherish/schema';
import type { WorldSpec } from '@recherish/table';
import {
  favoritesOf,
  groundOf,
  type Keepsake,
  type Letters,
  type LinePlan,
  layingOut,
  type Theme,
} from '@recherish/themes';
import { inTime } from './inTime.ts';

export interface Played {
  keepsake: Keepsake;
  timeline: Timeline;
}

/**
 * The box laid out in its theme's world, and the timeline that plays it, to these songs. Pure: same in, same
 * out.
 */
export const prepare = (
  project: Project,
  theme: Theme,
  letters?: Letters,
  songs?: readonly SongSheet[],
): Played => atOnce(preparing(project, theme, letters, songs));

/** The same a little at a time, for whoever has time before somebody presses "Watch". */
export function* preparing(
  project: Project,
  theme: Theme,
  letters?: Letters,
  songs?: readonly SongSheet[],
): InTurns<Played> {
  const favoriteFor = favoritesOf(project);
  const keepsake = yield* layingOut(project, theme, {
    ...(letters ? { letters } : {}),
    ...(favoriteFor ? { favoriteFor } : {}),
    ground: groundOf(theme),
  });
  yield;
  return yield* playing(songs?.length ? { ...keepsake, songs } : keepsake);
}

/** The timeline of a keepsake already laid out: in the app, or read back from a keepsake folder. */
export const play = (keepsake: Keepsake): Played => atOnce(playing(keepsake));

function* playing(keepsake: Keepsake): InTurns<Played> {
  if (keepsake.line) {
    const timeline = yield* compileLine(keepsake, keepsake.line);
    if (keepsake.theme.motion.ending !== 'dusk') return { keepsake, timeline };
    yield;
    const lands = inTime(keepsake, keepsake.line, timeline);
    return { keepsake: { ...keepsake, line: { ...keepsake.line, lands } }, timeline };
  }
  const timeline = yield* compiling(keepsake.project, STAGE, {
    maxTiltDeg: keepsake.theme.world.lean,
    ...(keepsake.bounds ? { bounds: keepsake.bounds } : {}),
    stopChapters: keepsake.stopChapters,
    ...(keepsake.growing ? { growing: keepsake.growing } : {}),
    // In soft light the light goes down over the ending, whichever ending the story has.
    lightAtEveryEnding: keepsake.theme.world.light === 'soft',
    ...toSongs(keepsake),
  });
  return { keepsake, timeline };
}

/** What it is told to: photos come on its beat, and nothing else of the picture moves with it. */
const toSongs = ({ songs }: Keepsake) => (songs ? { songs } : {});

/** How long the last stretch takes at least, where whoever draws it needs that. */
function lastTakes({ favorites, acts }: LinePlan): Pick<LineTrack, 'lastTakes'> {
  const takes = favorites[acts.at(-1)?.favorite ?? 0]?.finish.takes;
  return takes ? { lastTakes: takes } : {};
}

/** The timeline of a keepsake drawn as one line: the camera goes with whatever draws it. */
function compileLine(keepsake: Keepsake, plan: LinePlan): InTurns<Timeline> {
  const { flight, between, beat, ending } = keepsake.theme.motion;
  const track: LineTrack = {
    course: layLine(plan.start, plan.curves, 12, 1260 * plan.scale),
    // Bigger writing is seen from further away, so it is drawn faster to look the same.
    acts: plan.acts.map((a) => {
      const move = (plan.favorites[a.favorite] as LinePlan['favorites'][number]).move;
      return {
        from: a.from,
        to: a.to,
        feel: { ...move, pace: (move.pace * plan.scale ** 0.8) / flight },
      };
    }),
    rests: new Map(plan.rests),
    follow: plan.follow,
    ...(plan.favorites[plan.acts[0]?.favorite ?? 0]?.opening.who?.lets === undefined
      ? {}
      : { thrownFrom: plan.home }),
    ...lastTakes(plan),
    ...(plan.alone === undefined ? {} : { alone: plan.alone }),
    ...(ending === 'dusk' ? { bridges: true } : {}),
    // From the open map to where the line begins: with a long name that is far to the left.
    ...(plan.sheet?.folded
      ? { keeps: plan.rests.find(([, s]) => s > plan.home + 1)?.[1] ?? 0 }
      : {}),
  };
  // From photo to photo inside a part; where the line has to be drawn the camera still flies.
  // Into a thing with photos inside the camera always goes itself: nobody would know where they are.
  const ways = new Set(plan.nests?.map((n) => `k-${n.photos[0]}`));
  const { stops } = keepsake.project.camera;
  const photos = stops.filter((s) => s.target.kind === 'node' && !ways.has(s.id));
  // Inside a thing it stays there and only goes across, or its edge would be in the picture each time.
  const inside = new Set(plan.nests?.flatMap((n) => n.photos.map((id) => `k-${id}`)));
  const beside = (s: Stop | undefined) => s?.target.kind === 'node' && !inside.has(s.id);
  const zooms = stops.filter((s, i) => beside(s) && beside(stops[i - 1]));
  return compiling(keepsake.project, STAGE, {
    maxTiltDeg: plan.lean,
    stopChapters: keepsake.stopChapters,
    framing: new Map(plan.framing),
    ...(keepsake.growing ? { growing: keepsake.growing } : {}),
    line: track,
    // With nobody to go along with, the last photo may lie far from the one before, across the line:
    // from this high one of the two is in sight all the way, however far it is.
    ...(plan.alone !== undefined && ending === 'lights-down'
      ? { rises: new Map([[plan.endStop, 1.9]]) }
      : {}),
    ...toSongs(keepsake),
    ...(between === 'cut' && beat ? { cuts: new Set(photos.map((s) => s.id)), beat } : {}),
    ...(between === 'zoom'
      ? { zooms: new Set(zooms.map((s) => s.id)), ...(beat ? { beat } : {}) }
      : {}),
  });
}

/** The table's drawing of a theme's world. */
export function worldOf(theme: Theme): WorldSpec {
  return {
    // A look with a ground of its own is drawn there (`LineShow`); the table has only wood and paper.
    surface: theme.world.surface === 'wood' ? 'wood' : 'paper',
    maxTiltDeg: theme.world.lean,
    confetti: theme.world.confetti,
    grain: theme.world.grain,
    light: theme.world.light === 'soft' ? 'soft' : 'clear',
  };
}
