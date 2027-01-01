/**
 * The world of a keepsake drawn as one line: the ground for each part of the life, the line and who
 * draws it, the drawings, the words and the finish. Built once from the plan; `draw` then sets every
 * moving thing from `t` alone (invariant 1), so any moment can be shown at any time.
 *
 * Each kind of thing is a module of its own, and what they share is `stage.ts`. The order they are
 * built in is the order they lie in, one over the other.
 */
import { clamp, rng, seekTo, smoothstep, type Timeline, toPicture } from '@recherish/engine';
import type { ActPlan, Keepsake } from '@recherish/themes';
import { Air, type AirPlan, beamColors } from './air.ts';
import { buildBirds } from './birds.ts';
import { curtain } from './curtain.ts';
import { buildDips } from './dips.ts';
import { box, style } from './draw.ts';
import { buildBeside, buildDrawings, buildOpeningPerson, buildOpeningPicture } from './drawings.ts';
import { finale, litAtTheEnd } from './finale.ts';
import { buildFinish } from './finish.ts';
import { drawAll, spared } from './goesOn.ts';
import { buildGrounds } from './ground.ts';
import { buildKeys } from './keys.ts';
import { buildLine } from './line.ts';
import { AIRS, ENDINGS, FALLS, LIGHTS, OPENINGS, TURNS } from './looks.ts';
import { leftOver, theBits } from './made/bits.ts';
import { dresses, washes } from './made/dress.ts';
import { flecks, theDrops } from './made/drops.ts';
import { forAStory } from './made/tiles.ts';
import { buildNests } from './nests.ts';
import { Passes } from './passes.ts';
import { letPicturesGo } from './pictures.ts';
import { buildPlays } from './plays.ts';
import { buildPuffs, type RaisedPlan } from './raised.ts';
import { readied } from './readied.ts';
import { buildRunners, inSteps } from './runners.ts';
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
import { PLAYS } from './strings.ts';
import { buildTitles } from './titles.ts';
import {
  buildRipples,
  buildTraces,
  buildTracks,
  type Landing,
  type Landings,
  landingsOf,
} from './traces.ts';

export class Scene {
  private readonly stage: Stage;
  private drawn: readonly Drawn[];
  private readonly passes: Passes;
  private readonly lights: { e: HTMLElement; act: number }[] = [];
  private readonly air: Air;
  private begun = false;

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

    forAStory();
    const grounds = buildGrounds(stage);
    const madeOf = new Set(plan.acts.map((a) => stage.madeOf(stage.fav(a))));
    const painted = madeOf.has('watercolor');
    const wet = all(
      () => dresses(stage, placed),
      () => painted && washes(stage, placed),
      () => painted && flecks(stage, placed),
      () => leftOver(stage, placed),
    );
    const nests = buildNests(stage);
    // Where the photos write the name there is no line, and nobody to draw one.
    const written = plan.curves.length > 0;
    if (written) {
      spared(() => buildBeside(stage));
      spared(() => buildOpeningPicture(stage, 'picture'));
    }
    const opens = written ? buildOpeningPerson(stage) : null;
    const below = new Set(stage.under.children);
    const tracks = written ? [buildTracks(stage), buildRipples(stage, stage.under)] : [];
    const cuts = box('show-prints', stage.under);
    const line = written ? [buildLine(stage, placed)] : [];
    // Who draws it is made last, and says where their feet come down: that lies on the line.
    const prints = box('show-prints', stage.under);
    const name = [...stage.under.children].filter((e) => !below.has(e)) as SVGElement[];
    const plays: Drawn[] = [];
    if (written) {
      plays.push(
        ...all(
          () => buildPlays(stage, true),
          () => buildDips(stage),
          () => {
            buildOpeningPicture(stage, 'cover');
            return null;
          },
          () => buildPlays(stage, false),
        ),
      );
    }
    const birds = all(() => written && buildBirds(stage));
    const finish = buildFinish(stage);
    const drawings = buildDrawings(stage);
    const titles = buildTitles(stage);
    const runners = written ? [buildRunners(stage)] : [];
    const landings = runners[0] && landingsOf(stage, runners[0].all);
    const raised = landings && !plan.quiet ? raisedPlan(stage, landings) : undefined;
    const chance = rng(stage.seed, 'your-name:puffs');
    const keys = all(() => landings && buildKeys(stage, landings, prints));
    const traces = landings
      ? [
          ...tracks,
          ...keys,
          ...all(
            () => buildTraces(stage, landings, { on: prints, under: cuts }),
            () => raised && buildPuffs(prints, raised, () => chance.next()),
          ),
        ]
      : [];
    for (const e of finish.fore) stage.over.append(e);
    const drawn = [
      ...(opens ? [opens] : []),
      ...birds,
      ...plays,
      grounds,
      ...wet,
      nests,
      ...line,
      ...all(() => readied(stage)),
      ...traces,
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
    drawn.push(curtain(stage), {
      draw: () => {
        for (const e of name) style(e, 'z-index', stage.behind ? '5' : 'auto');
        for (const e of before) style(e, 'z-index', stage.behind ? '6' : 'auto');
      },
    });

    // What the look adds, whoever draws the line.
    const add = (make: () => Drawn | undefined) => drawn.push(...all(make));
    add(() => LIGHTS[world.light]?.(stage));
    timeline.chapterTimes.forEach((at, chapter) => {
      if (Number.isFinite(at)) add(() => TURNS[motion.chapterTurn]?.(stage, { at, chapter }));
    });
    const { opening } = stage.fav(plan.acts[0] as ActPlan);
    const first = keepsake.project.camera.stops[0]?.id;
    add(() => OPENINGS[opening.kind]?.(stage, { until: first ? stage.leaving(first) : 0 }));
    add(() => ENDINGS[motion.ending]?.(stage));
    if (litAtTheEnd(motion.ending)) add(() => finale(stage));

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
    if (wanted) add(() => (own ?? FALLS[falls])?.(stage));
    if (!plan.quiet) add(() => AIRS[fills]?.(stage));
    this.drawn = drawn;
    this.air = new Air(
      layers.air,
      airPlan(stage, { paper: wanted && !own && !FALLS[falls], fills, raised }),
    );
  }

  dispose(): void {
    this.stage.ahead.dispose();
    for (const d of this.drawn) d.dispose?.();
    this.stage.under.textContent = '';
    this.stage.over.textContent = '';
    letPicturesGo();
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
    this.drawn = drawAll(this.drawn, frame);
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
    if (!this.begun && t < 1) stage.ahead.begin();
    this.begun = true;
  }
}

/** All there is of these. What only adorns the show and can't be made is left out. */
const all = (...makes: (() => Drawn | false | null | undefined)[]): Drawn[] =>
  makes.flatMap((make) => spared(make) || []);

/** What flies up under whoever draws the line, if anything does. */
/** Seconds from one little cloud of rosin to the next, while a bow is drawn in place. */
const RUBS = 0.2;

function raisedPlan(stage: Stage, landings: Landings): RaisedPlan | undefined {
  const { plan, legs, weight } = stage;
  const { course } = stage.track;
  const acts = plan.acts.map((act) => {
    const fav = stage.fav(act);
    const flies = fav.runner.leaves?.flies;
    return flies?.length ? { flies, made: stage.madeOf(fav) } : null;
  });
  if (!acts.some(Boolean)) return undefined;
  // Whoever bows in place before setting out leaves some there, too.
  const { opening, line } = stage.fav(plan.acts[0] as ActPlan);
  const [begins, , ends] = PLAYS;
  const s = plan.ready * opening.waitsAt;
  const waits: Landing[] =
    acts[0] && line.sounds?.bowed && opening.waits === 'strums'
      ? Array.from({ length: Math.floor((ends - begins) / RUBS) }, (_, n) => {
          const at = begins + (n + 1) * RUBS;
          return { s, leaves: s, at, to: at, side: 0, hands: false, hard: 1 };
        })
      : [];
  return {
    acts,
    size: weight,
    steps: inSteps,
    spot: (s) => {
      const [p, h] = [course.at(s), course.heading(s)];
      return { x: p.x, y: p.y, hx: h.x, hy: h.y };
    },
    now: (t, back) => [
      ...waits.flatMap((landing, n) =>
        landing.at <= t && landing.at > t - back ? [{ landing, act: 0, n: 7 + n }] : [],
      ),
      ...legs.flatMap((leg, i) => {
        if (!acts[leg.act] || t < leg.start || t > leg.start + leg.dur + back) return [];
        return landings(i).flatMap((landing, n) =>
          landing.at <= t && landing.at > t - back
            ? [{ landing, act: leg.act, n: i * 41 + n }]
            : [],
        );
      }),
    ],
  };
}

/** The lights of a stage come on while the camera pulls back, and the last of them before it stands still. */
function lampsPlan({ lastFav, revealFrom, revealAt }: Stage): AirPlan['beams'] {
  const long = revealAt - revealFrom;
  return {
    colors: beamColors(lastFav.colors),
    from: revealFrom + long * 0.3,
    apart: Math.min(0.55, (long * 0.62) / 5),
  };
}

/** `paper` is whether confetti falls at the end, and `fills` what is in the air then. */
function airPlan(
  stage: Stage,
  { paper, fills, raised }: { paper: boolean; fills: string; raised: RaisedPlan | undefined },
): AirPlan {
  const { plan, timeline, lastFav } = stage;
  // Whoever draws a part of the life says what happens as it begins.
  const begins = timeline.chapterTimes.map((at) => {
    const act = Number.isFinite(at) ? (seekTo(timeline, at).runner?.act ?? 0) : 0;
    return { at, fav: stage.fav(plan.acts[act] as ActPlan) };
  });
  const { quiet } = plan;
  const { course } = stage.track;
  const lastMade = stage.madeOf(lastFav);
  // Past the sheet or the clay lies the table: nobody takes a picture from there.
  const watched =
    lastFav.ground.around === 'stands' || !(lastMade === 'clay' || lastMade === 'watercolor');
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
          shines: lastMade === 'real',
        }
      : null,
    raised,
    throws: {
      at: begins.map((b) => (b.fav.chapterTurn === 'confetti' && !quiet ? b.at : Number.NaN)),
      colors: begins.map((b) => (b.fav.chapterTurn === 'confetti' ? [...b.fav.colors] : [])),
      made: begins.map((b) => stage.madeOf(b.fav)),
    },
    flashes:
      fills === 'flashes' && !quiet && watched
        ? { ...plan.field, deep: lastMade === 'watercolor' ? 0.58 : 1 }
        : null,
    beams: fills === 'beams' && !quiet ? lampsPlan(stage) : null,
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
