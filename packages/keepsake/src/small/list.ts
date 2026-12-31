/**
 * Which small sounds a story has, and when: worked out from the story alone, like its pictures, and so the same in
 * Watch, in the keepsake folder and in the TV video. A ball is heard at the very moment it comes down, a pencil or a
 * brush while it draws, and a sheet as a photo is turned over. None of them while somebody is heard.
 */
import {
  type Leg,
  type LineTrack,
  type LoudPoint,
  outOfTheWay,
  runnerAt,
  type Small,
  seekTo,
  type Timeline,
  turnsIn,
  whenAt,
} from '@recherish/engine';
import { type Keepsake, type LinePlan, smallSoundsFit } from '@recherish/themes';
import { ballLands, THROWN } from '../show/landings.ts';
import { type SmallName, WAYS } from './make.ts';

/** How long the longest that doesn't last is, in seconds. */
const SHORT_SEC = 0.35;
/** Balls that go on and on are heard no closer together than this, in seconds. */
const APART_SEC = 0.27;
/** Fainter than this nobody hears one any more. */
const LEAST = 0.06;
/** So often a second it is said how fast a pencil goes. */
const SAID = 8;

/** Everything of it that is heard, in order of time. */
export function smallOf(keepsake: Keepsake, timeline: Timeline): Small[] {
  const { theme, project, line } = keepsake;
  // Somebody would rather be without them, or the day is a quiet one.
  if (project.theme.smallSounds === false || !smallSoundsFit(project, theme)) return [];
  const all = [...turned(timeline)];
  if (line && timeline.line) all.push(...ofTheLine(timeline, line, timeline.line));
  const voices = timeline.sounds.filter((s) => s.kind !== 'song');
  return outOfTheWay(
    all.sort((a, b) => a.start - b.start),
    voices,
  );
}

/** One that is short, at that moment. Those of a kind take turns. */
const short = (name: SmallName, at: number, loud: number, n: number): Small => ({
  source: `${name}-${n % WAYS}`,
  start: at,
  end: at + SHORT_SEC,
  loud: [[at, loud]],
});

/** A photo turned over for its words, and back: a hand takes it up, and it comes down flat. */
function* turned({ segments }: Timeline): Generator<Small> {
  let n = 0;
  for (const seg of segments) {
    if (seg.kind !== 'hold' || !seg.flip) continue;
    const begins = seg.start + (seg.turns ?? 0);
    for (const [up, down] of turnsIn(seg.dur - (seg.turns ?? 0))) {
      yield short('page-lift', begins + up, 1, n);
      // It claps down in the last bit of its turn, and that is a third of the sound in.
      yield short('page-lay', Math.max(begins + down - 0.22, begins + up + 0.2), 1, n);
      n++;
    }
  }
}

/** What draws the line, on every stretch it goes. */
function* ofTheLine(
  timeline: Timeline,
  plan: LinePlan,
  { track, legs, home }: NonNullable<Timeline['line']>,
): Generator<Small> {
  const last = legs.length - 1;
  let n = 0;
  for (const [i, leg] of legs.entries()) {
    const fav = plan.favorites[plan.acts[leg.act]?.favorite ?? 0];
    if (!fav?.heard) continue;
    const { lands, draws } = fav.heard;
    // How far away it is seen from is how loud it is.
    const near = (at: number) =>
      Math.min(1, (seekTo(timeline, at).camera.zoom * track.follow) / timeline.stage.width) ** 0.7;
    // Over the last stretch some are thrown, and touch nothing.
    const throws = i === last && fav.finish.thrown ? THROWN * plan.scale ** 0.6 : 0;
    const way = Math.min(leg.to, track.course.length - throws) - leg.from;
    if (lands && way > 0) {
      const all = ballLands(fav.move, way).map(({ s, hard }) => ({
        at: whenAt(leg, fav.move, leg.from + s),
        hard,
      }));
      // One that skips along as fast as a pencil on a fence would rattle: then only every second or third is heard.
      const apart = ((all.at(-1)?.at ?? 0) - (all[0]?.at ?? 0)) / Math.max(all.length - 1, 1);
      const every =
        fav.move.hop.fade > 0 ? 1 : Math.max(1, Math.ceil(APART_SEC / Math.max(apart, 0.01)));
      for (let k = 0; k < all.length; k += every) {
        const { at, hard } = all[k] as (typeof all)[number];
        // And on a long way it is heard less and less, as anything is that goes on.
        const loud = (hard ** 1.5 * near(at)) / (1 + (0.12 * k) / every);
        if (loud > LEAST) yield short(`ball-${lands}`, at, loud, n++);
      }
    }
    if (draws) yield drawn(`draws-${draws}`, leg, track, legs, home, near, n++);
  }
}

/** A stretch of the line, as loud as the hand is fast. */
function drawn(
  name: SmallName,
  leg: Leg,
  track: LineTrack,
  legs: readonly Leg[],
  home: number,
  near: (at: number) => number,
  n: number,
): Small {
  const many = Math.max(4, Math.ceil(leg.dur * SAID));
  const loud = Array.from({ length: many + 1 }, (_, k): LoudPoint => {
    const at = leg.start + (leg.dur * k) / many;
    if (k === 0 || k === many) return [at, 0];
    const { speed } = runnerAt(legs, track.acts, at, home);
    return [at, Math.min(1, Math.max(speed, 0) ** 0.6) * near(at)];
  });
  return {
    source: `${name}-${n % 2}`,
    start: leg.start,
    end: leg.start + leg.dur,
    loud,
    round: true,
  };
}
