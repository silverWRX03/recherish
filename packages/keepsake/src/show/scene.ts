/**
 * The world of a keepsake drawn as one line: the ground for each part of the life, the line and who
 * draws it, the drawings, the words and the finish. Built once from the plan; `draw` then sets every
 * moving thing from `t` alone (invariant 1), so any moment can be shown at any time.
 *
 * Each kind of thing is a module of its own, and what they share is `stage.ts`. The order they are
 * built in is the order they lie in, one over the other.
 */
import { clamp, seekTo, smoothstep, type Timeline, toPicture } from '@recherish/engine';
import type { ActPlan, Keepsake } from '@recherish/themes';
import { Air, type AirPlan, beamColors } from './air.ts';
import { curtain } from './curtain.ts';
import { box, style } from './draw.ts';
import { buildDrawings, buildOpeningPerson, buildOpeningPicture } from './drawings.ts';
import { finale, litAtTheEnd } from './finale.ts';
import { buildFinish } from './finish.ts';
import { buildGrounds } from './ground.ts';
import { buildLine } from './line.ts';
import { AIRS, ENDINGS, FALLS, LIGHTS, OPENINGS, TURNS } from './looks.ts';
import { leftOver, theBits } from './made/bits.ts';
import { dresses, washes } from './made/dress.ts';
import { flecks, theDrops } from './made/drops.ts';
import { buildNests } from './nests.ts';
import { Passes } from './passes.ts';
import { buildRunners } from './runners.ts';
import {
  type Drawn,
  type Frame,
  type Layers,
  type Placed,
  pulledBack,
  type SceneFrame,
  type Sight,
  Stage,
} from './stage.ts';
import { buildTitles } from './titles.ts';

export class Scene {
  private readonly stage: Stage;
  private readonly drawn: Drawn[];
  private readonly passes: Passes;
  private readonly lights: { e: HTMLElement; act: number }[] = [];
  private readonly air: Air;

  constructor(
    layers: Layers & { air: SVGSVGElement },
    keepsake: Keepsake,
    timeline: Timeline,
    placed: readonly Placed[],
    sight: Sight,
  ) {
    const stage = new Stage(layers, keepsake, timeline, sight);
    this.stage = stage;
    const { plan } = stage;
    const { motion, world } = keepsake.theme;

    const grounds = buildGrounds(stage);
    const madeOf = new Set(plan.acts.map((a) => stage.madeOf(stage.fav(a))));
    const [painted, modelled] = [madeOf.has('watercolor'), madeOf.has('clay')];
    const wet = [
      ...(painted || modelled ? [dresses(stage, placed)] : []),
      ...(painted ? [washes(stage, placed), flecks(stage, placed)] : []),
      ...(modelled ? [leftOver(stage, placed)] : []),
    ];
    const nests = buildNests(stage);
    // Where the photos write the name there is no line, and nobody to draw one.
    const written = plan.curves.length > 0;
    if (written) buildOpeningPicture(stage, 'picture');
    const opens = written ? buildOpeningPerson(stage) : null;
    const below = new Set(stage.under.children);
    const line = written ? [buildLine(stage, placed)] : [];
    const name = [...stage.under.children].filter((e) => !below.has(e)) as SVGElement[];
    if (written) buildOpeningPicture(stage, 'cover');
    const finish = buildFinish(stage);
    const drawings = buildDrawings(stage);
    const titles = buildTitles(stage);
    const runners = written ? [buildRunners(stage)] : [];
    if (finish.fore) stage.over.append(finish.fore);
    this.drawn = [
      ...(opens ? [opens] : []),
      grounds,
      ...wet,
      nests,
      ...line,
      ...runners,
      finish,
      drawings,
      titles,
    ];

    for (const [act, a] of plan.acts.entries()) {
      const e = box(`show-light show-light--${stage.fav(a).ground.light}`, stage.light);
      this.lights.push({ e, act });
    }
    this.passes = new Passes(stage.close, plan, timeline, stage.ahead);
    // A curtain that closes is over the photos, but the name and whoever wrote it stand before it.
    const before = [...stage.over.children] as HTMLElement[];
    this.drawn.push(curtain(stage), {
      draw: () => {
        for (const e of name) style(e, 'z-index', stage.behind ? '5' : 'auto');
        for (const e of before) style(e, 'z-index', stage.behind ? '6' : 'auto');
      },
    });

    // What the look adds, whoever draws the line.
    const add = (one: Drawn | undefined) => one && this.drawn.push(one);
    add(LIGHTS[world.light]?.(stage));
    timeline.chapterTimes.forEach((at, chapter) => {
      if (Number.isFinite(at)) add(TURNS[motion.chapterTurn]?.(stage, { at, chapter }));
    });
    const { opening } = stage.fav(plan.acts[0] as ActPlan);
    const first = keepsake.project.camera.stops[0]?.id;
    add(OPENINGS[opening.kind]?.(stage, { until: first ? stage.leaving(first) : 0 }));
    add(ENDINGS[motion.ending]?.(stage));
    if (litAtTheEnd(motion.ending)) add(finale(stage));

    // With the lights going down, the look says what falls and what fills the air.
    const down = motion.ending === 'lights-down';
    const falls = down ? 'balloons' : stage.lastFav.finish.falls;
    const fills = down ? 'mirror' : stage.lastFav.finish.air;
    const wanted = (down || stage.lastFav.finish.confetti) && !plan.quiet;
    // In watercolor it is paint that falls, in clay bits of it, and no paper.
    const last = stage.madeOf(stage.lastFav);
    const petals = last === 'clay' && falls === 'petals';
    const own =
      last === 'watercolor' && falls === 'paper'
        ? theDrops(placed)
        : last === 'clay' && (falls === 'paper' || petals)
          ? theBits(placed, petals)
          : undefined;
    if (wanted) add((own ?? FALLS[falls])?.(stage));
    if (!plan.quiet) add(AIRS[fills]?.(stage));
    this.air = new Air(
      layers.air,
      airPlan(stage, { paper: wanted && !own && !FALLS[falls], fills }),
    );
  }

  dispose(): void {
    this.stage.ahead.dispose();
    for (const d of this.drawn) d.dispose?.();
    this.stage.under.textContent = '';
    this.stage.over.textContent = '';
  }

  draw(now: SceneFrame): void {
    const { t, camera, lens } = now;
    const { stage } = this;
    const { plan } = stage;
    const span = 1100 * plan.scale;
    const frame: Frame = {
      ...now,
      reveal: pulledBack(t, stage.revealFrom, stage.revealAt),
      weights: plan.acts.map((a) => {
        const l = a.left === null ? 1 : smoothstep(a.left - span, a.left + span, camera.x);
        const r = a.right === null ? 1 : 1 - smoothstep(a.right - span, a.right + span, camera.x);
        return l * r;
      }),
    };
    const { reveal, weights } = frame;
    // Off the photo that is held: it is seen in its own colors, and the shade behind it is enough.
    // And when the sun goes, the light of the day goes too.
    const day = this.stage.keepsake.theme.motion.ending === 'dusk' ? 1 - reveal : 1;
    const over = (1 - frame.resting * 0.85) * day;
    for (const { e, act } of this.lights) {
      style(e, 'opacity', ((weights[act] as number) * over).toFixed(3));
    }
    stage.ahead.now(t);
    stage.sharpen(frame.size);
    this.passes.draw(t);
    for (const d of this.drawn) d.draw(frame);
    const onStage = plan.acts.reduce(
      (sum, a, i) => sum + (stage.fav(a).ground.light === 'stage' ? (weights[i] as number) : 0),
      0,
    );
    this.air.stage = clamp(onStage, 0, 1);
    this.air.draw({
      t,
      reveal,
      resting: frame.resting,
      camera,
      across: now.across,
      down: now.down,
      at: (x, y) => {
        const p = toPicture(camera, camera.zoom, lens, x, y);
        return { x: 960 + p.x, y: 540 + p.y, scale: p.scale };
      },
    });
  }
}

/** `paper` is whether confetti falls at the end, and `fills` what is in the air then. */
function airPlan(stage: Stage, { paper, fills }: { paper: boolean; fills: string }): AirPlan {
  const { plan, timeline, lastFav } = stage;
  // Whoever draws a part of the life says what happens as it begins.
  const begins = timeline.chapterTimes.map((at) => {
    const act = Number.isFinite(at) ? (seekTo(timeline, at).runner?.act ?? 0) : 0;
    return { at, fav: stage.fav(plan.acts[act] as ActPlan) };
  });
  const { quiet } = plan;
  const { course } = stage.track;
  return {
    seed: stage.seed,
    confetti: paper
      ? {
          colors: [...lastFav.colors],
          at: stage.lastArrival() - 0.1,
          x: plan.finish.x - 120,
          y: plan.finish.y,
          fallsFrom: stage.revealFrom + 1.2,
          petals: lastFav.finish.falls === 'petals',
        }
      : null,
    throws: {
      at: begins.map((b) => (b.fav.chapterTurn === 'confetti' && !quiet ? b.at : Number.NaN)),
      colors: begins.map((b) => (b.fav.chapterTurn === 'confetti' ? [...b.fav.colors] : [])),
      made: begins.map((b) => stage.madeOf(b.fav)),
    },
    flashes: fills === 'flashes' && !quiet ? plan.field : null,
    beams: fills === 'beams' && !quiet ? beamColors(lastFav.colors) : null,
    dust: plan.acts.some((a) => stage.fav(a).ground.light === 'stage'),
    scuffs: stage.legs.flatMap((leg) => {
      const fav = stage.fav(plan.acts[leg.act] as ActPlan);
      if (!fav.runner.scuff.length) return [];
      const p = course.at(leg.from);
      const h = course.heading(leg.from + 40);
      return [
        {
          at: leg.start,
          x: p.x,
          y: p.y,
          dir: Math.atan2(h.y, h.x),
          colors: [...fav.runner.scuff],
          size: stage.weight,
        },
      ];
    }),
  };
}
