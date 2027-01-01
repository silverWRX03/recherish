/** Whoever draws the line, one for each act: on their way, waiting for their turn, or done. */
import {
  clamp,
  type Leg,
  lerp,
  type RunnerState,
  seekTo,
  smoothstep,
  TALL,
} from '@recherish/engine';
import type { ActPlan, Favorite } from '@recherish/themes';
import { dipsOf } from './dips.ts';
import { THROWN } from './landings.ts';
import { laidLater } from './made/figure.ts';
import { Runner, type RunnerPlace } from './runner.ts';
import { type Drawn, nearly, type Stage } from './stage.ts';
import { PLAYS } from './strings.ts';

/**
 * So many seconds somebody in the blocks is quite still at "set" before they are off. No rule says how many: a starter
 * lets about two go by from the word to the shot, and half a second of it is the rising.
 */
export const HELD = 1.6;
/** How much somebody does what they do while they wait, 0..1: `since` they came to rest, with `left` until they go on. */
export function waitsNow({ runner: { shape } }: Favorite, since: number, left: number): number {
  const starter = shape.kind === 'thing' && shape.person?.starts !== undefined;
  const still = starter ? HELD : 0;
  return smoothstep(0, 0.5, since) * smoothstep(still, still + 0.5, left);
}

export function buildRunners(stage: Stage): Drawn & { all: readonly Runner[] } {
  const { plan, legs, weight } = stage;
  const { course } = stage.track;
  /** Whether one of them is in the picture while it waits for its turn, or once that is over. */
  const near = plan.acts.map((act) => {
    const size = stage.fav(act).runner.size * weight * 2.5;
    const [from, to] = [act.from, Math.min(act.to, course.length)].map((s) => {
      const { x, y } = course.at(s);
      return nearly({ x: x - size, y: y - size, w: size * 2, h: size * 2 }, stage.views);
    }) as [[number, number][], [number, number][]];
    return [...from, ...to];
  });
  const all = plan.acts.map((act, i) =>
    // What is not needed to begin with is painted as the show goes on.
    laidLater(
      stage.ahead,
      i ? Math.min(...(near[i] as [number, number][]).map(([from]) => from)) : 0,
      () =>
        new Runner(
          stage.over,
          stage.fav(act),
          course,
          weight,
          `runner${i}`,
          stage.madeOf(stage.fav(act)),
          weight,
          stage.ways,
        ),
      Math.max(...(near[i] as [number, number][]).map(([, to]) => to)),
    ),
  );
  const inClay = plan.acts.map((act) => stage.madeOf(stage.fav(act)) === 'clay');
  // Until it is let go, whoever stands at the start has it in their hand, as large as it is there.
  const first = stage.fav(plan.acts[0] as ActPlan);
  const { who } = first.opening;
  const hand = who?.lets === undefined ? undefined : first.people?.[who.name]?.with;
  const inHand = hand && first.pictures[hand.picture];
  const thrown =
    who && inHand
      ? {
          at: legs[0]?.start ?? 0,
          from:
            (inHand.box[2] * who.tall * plan.opening.scale) / (TALL * first.runner.size * weight),
        }
      : undefined;
  const dips = dipsOf(stage);
  /** Where each of them is at a moment, and what it is doing. */
  const placeOf = (
    i: number,
    act: ActPlan,
    t: number,
    runner: RunnerState | undefined,
  ): RunnerPlace => {
    const leg = runner && runner.leg >= 0 ? (legs[runner.leg] as Leg) : undefined;
    const fav = stage.fav(act);
    const size = fav.runner.size * weight;
    const mine = runner?.act === i;
    const later = runner ? i > runner.act : i > 0;
    let s = mine && runner ? runner.s : later ? act.from : Math.min(act.to, course.length);
    let aside = 0;
    if (later) aside = -(size * 0.62 + 130 * weight);
    else if (mine && leg?.takesOver && runner) {
      // It steps up to the line as it is handed over.
      const k = 1 - smoothstep(0, 0.5, runner.sinceOff);
      aside = -(size * 0.62 + 130 * weight) * k;
    }
    const done = mine && runner ? runner.s >= course.length - 1 : false;
    const final = i === plan.acts.length - 1;
    const kind = fav.finish.kind;
    const sinceEnd = t - stage.lastArrival();
    const throws = final && fav.finish.thrown ? THROWN * weight : 0;
    const shot = throws ? clamp((s - (course.length - throws)) / throws, 0, 1) : 0;
    if (final && kind === 'goal' && done) s = course.length;
    const firstWait = i === 0 && runner ? runner.leg < 0 : false;
    const strum =
      firstWait && fav.opening.waits === 'strums'
        ? smoothstep(PLAYS[0], PLAYS[1], t) * (1 - smoothstep(PLAYS[2], PLAYS[3], t))
        : 0;
    const next = legs.find((q) => q.act === i && q.start > t);
    const since = mine && runner && leg ? runner.sinceRest : Number.POSITIVE_INFINITY;
    return {
      s,
      aside,
      settled: waitsNow(fav, since, next ? next.start - t : Number.POSITIVE_INFINITY),
      state: mine ? (runner as RunnerState) : null,
      gone: mine && leg ? s - leg.from : 0,
      left: mine && leg ? Math.max(0, Math.min(leg.to, course.length - throws) - s) : 0,
      strum,
      dip: firstWait && dips ? dips(t) : undefined,
      bounce:
        firstWait && fav.opening.waits === 'hops'
          ? Math.abs(Math.sin(stage.swings(t, fav.move.beat / 2) * Math.PI)) *
            (1 - smoothstep(3, 3.4, t)) *
            // One that goes high on its way is only tapped here, or it would leave the picture.
            Math.min(1, 0.55 / Math.max(fav.move.hop.height, 0.01))
          : 0,
      // It is back in its first picture as it sets off.
      tread:
        firstWait && fav.opening.waits === 'steps' && t < 3
          ? Math.min(
              stage.swings(t, fav.move.beat),
              Math.floor(stage.swings(3, fav.move.beat) + 1e-9),
            )
          : 0,
      dropped: final && kind === 'hoop' ? smoothstep(-0.05, 0.3, sinceEnd) : 0,
      shot,
      last: mine && final && leg !== undefined && leg === legs.at(-1),
      seen: i > 0 || !thrown || t >= thrown.at,
      big: i > 0 || !thrown ? 1 : lerp(thrown.from, 1, smoothstep(0, 0.35, t - thrown.at)),
    };
  };
  const wasAt = plan.acts.map((act, i) => (t: number) => {
    const then = seekTo(stage.timeline, t);
    return { place: placeOf(i, act, t, then.runner), rotationDeg: then.camera.rotationDeg };
  });
  return {
    all,
    draw({ t, camera, lens, runner, held, resting }) {
      // Clay is moved by hand between one picture and the next, twelve of them a second. Only how it stands and
      // turns goes in steps: along the line it stays with the camera, which is smooth.
      const step = inClay.includes(true) ? inSteps(t) : t;
      const was = step === t ? runner : seekTo(stage.timeline, step).runner;
      plan.acts.forEach((act, i) => {
        const one = all[i] as Runner;
        const there = near[i] as [number, number][];
        if (runner?.act !== i && !there.some(([from, to]) => t >= from && t <= to)) {
          one.hide();
          return;
        }
        const now = placeOf(i, act, t, runner);
        const then = inClay[i] ? step : t;
        const look = {
          t: then,
          rotationDeg: camera.rotationDeg,
          tiltDeg: lens.tiltDeg,
          was: wasAt[i],
        };
        one.draw(now, look, then === t ? now : placeOf(i, act, then, was));
        one.stepBack(resting, held, camera.rotationDeg);
      });
    },
  };
}

/** The moment of the last picture taken, twelve a second. */
export const inSteps = (t: number): number => Math.floor(t * 12 + 1e-6) / 12;
