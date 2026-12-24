/**
 * What the look Party brings to a keepsake: its painters are in files of their own, and this is where they
 * are told what goes where and when.
 */
import {
  fromPicture,
  lensFor,
  type Placement,
  placements,
  STAGE,
  toPicture,
} from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { ActPlan, Stretch, TitlePlan } from '@recherish/themes';
import { Bunch, Drop, LastOne, type Taken, type View } from './balloons.ts';
import { groundColors } from './colors.ts';
import { evening } from './evening.ts';
import { FoilLine } from './foilLine.ts';
import { FoilNumber } from './foilNumber.ts';
import { Mirror } from './mirror.ts';
import { hsl } from './shade.ts';
import { Sheets } from './sheets.ts';
import {
  type Area,
  type Drawn,
  type GroundBuild,
  type OpeningBuild,
  partOver,
  type SceneBuild,
  type Stage,
  stretchAt,
  type TurnBuild,
  type WholeLineBuild,
} from './stage.ts';
import { WIDE } from './titles.ts';

const NOTHING: Drawn = { draw: () => undefined };

/** Half as wide as the line is, all blown up. */
const girthOf = (stage: Stage, width: number) => (width / 2) * stage.weight;

// ---- The ground ------------------------------------------------------------------------------------

/** Sheets of paper lie over each other, so the first part of an act lays all of them. */
export const onSheets: GroundBuild = (stage, spec) => {
  const mine = stage.stretches.filter((s) => s.act === spec.act.act);
  if (spec.act !== mine[0]) return NOTHING;
  const { ground } = stage.fav(spec.act);
  const night = spec.into !== stage.under;
  const last = mine[mine.length - 1] as (typeof mine)[number];
  // `spec.whole` is only this part's: the others go on to the right of it.
  const all = groundSeen(stage);
  const x = spec.act.left ?? all.x;
  const whole = { ...all, x, w: (last.right ?? all.x + all.w) - x };
  const { course } = stage.track;
  const isOn = (s: (typeof mine)[number]) => (q: TitlePlan) =>
    q.kind === 'part' && q.act === s.act && q.part === s.part;
  const sheets = new Sheets(clipped(spec.into, spec.act.left, last.right, whole), {
    sheets: mine.map((s, i) => {
      const day = ground.parts?.[s.part % ground.parts.length] ?? ground.colors;
      return {
        left: s.left ?? whole.x,
        right: s.right ?? whole.x + whole.w,
        y: s.right === null ? 0 : course.at(s.to).y,
        words: wordsOnGround(stage, stage.plan.titles.filter(isOn(s))),
        // At night every other one is the other color, so that they still lie over each other.
        ...(night
          ? { colors: [spec.colors[i % 2] as string, deeper(spec.colors[i % 2] as string)], day }
          : { colors: day }),
      };
    }),
    whole,
    scale: stage.plan.scale,
    seed: stage.seed,
    night,
  });
  return { comesUp: night, draw: ({ camera, reveal }) => sheets.draw(camera, reveal) };
};

/** All of the ground that is ever seen, also in a window that is wider or higher than a TV. */
export function groundSeen(stage: Stage): Area {
  const { field } = stage.plan;
  const margin = Math.max(3300, (field.maxX - field.minX) * 0.3);
  const box = {
    x0: field.minX - margin,
    y0: field.minY - margin,
    x1: field.maxX + margin,
    y1: field.maxY + margin,
  };
  const pose = poseAt(stage, stage.plan.revealStop);
  if (pose) {
    const { ground } = seenFrom(stage, pose);
    for (const [px, py] of [
      [-960, -700],
      [2880, -700],
      [-960, 1780],
      [2880, 1780],
    ] as const) {
      const p = ground(px, py);
      box.x0 = Math.min(box.x0, p.x);
      box.y0 = Math.min(box.y0, p.y);
      box.x1 = Math.max(box.x1, p.x);
      box.y1 = Math.max(box.y1, p.y);
    }
  }
  return stage.covering({ x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 });
}

/** Where another favorite's ground begins, the sheets end. */
function clipped(
  into: HTMLElement,
  left: number | null,
  right: number | null,
  whole: { x: number; y: number; h: number },
): HTMLElement {
  if (left === null && right === null) return into;
  const [from, to] = [left ?? whole.x, right ?? whole.x + 1e5];
  const clip = document.createElement('div');
  clip.className = 'show-clip';
  Object.assign(clip.style, {
    left: `${from}px`,
    top: `${whole.y}px`,
    width: `${to - from}px`,
    height: `${whole.h}px`,
  });
  const home = document.createElement('div');
  home.className = 'show-sheet';
  home.style.transform = `translate(${-from}px,${-whole.y}px)`;
  clip.append(home);
  into.append(clip);
  return home;
}

function deeper(color: string): string {
  const [h, s, l] = hsl(color);
  const [r, g, b] = rgb(h, s, l * 0.5);
  return `#${[r, g, b]
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function rgb(h: number, s: number, l: number): [number, number, number] {
  const at = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [at(0), at(8), at(4)];
}

// ---- The line --------------------------------------------------------------------------------------

export const foilBalloon: WholeLineBuild = (stage, { runs, marks }) => {
  const { step } = stage.track.course;
  const first = runs[0];
  if (!first) return { draw: () => undefined };
  const { line } = stage.fav(first.act);
  const name = stage.plan.name;
  const lines = new FoilLine(stage.under, {
    course: stage.track.course,
    runs: runs.map((r) => ({ from: r.from * step, to: r.to * step, color: r.color })),
    girth: girthOf(stage, first.strokes[0]?.width ?? 230),
    marks: marks.map((m) => ({ course: m.course, at: m.at })),
    free:
      line.free && name && first.from * step < name[0]
        ? { from: name[0], after: stage.endAt }
        : null,
    ends: stage.lastArrival(),
    seed: stage.seed,
  });
  return {
    draw: ({ t, size, camera }, i) => lines.draw({ t, s: i * step, size, camera }),
    dispose: () => lines.dispose(),
  };
};

// ---- What comes as it opens, and beside each part ----------------------------------------------------

export const goldNumbers: OpeningBuild = (stage) => {
  const { number } = stage.plan.opening;
  const beat = stage.keepsake.theme.motion.beat ?? 0.5;
  if (!number) return besideWords(stage, beat);
  const act = stage.fav(stage.plan.acts[0] as ActPlan);
  const gold = act.line.parts?.find((c) => hsl(c)[0] > 35 && hsl(c)[0] < 60) ?? '#ffb820';
  const it = new FoilNumber(stage.under, {
    ...number,
    color: gold,
    at: beat,
    beat,
    seed: stage.seed,
  });
  // Gone by the time all is seen: there the name stands by itself.
  return { draw: ({ t }) => it.draw(t, stage.endAt) };
};

/** Nobody knows how old they are: then balloons come up beside the first words. */
function besideWords(stage: Stage, beat: number): Drawn {
  const first = stage.plan.titles.find((q) => q.kind === 'opening');
  const pose = first && poseAt(stage, first.stop);
  if (!first || !pose) return NOTHING;
  const it = new Bunch(
    stage.grounds,
    { ...seenFrom(stage, pose), at: 0, until: stage.leaving(first.stop) },
    colorsOn(stage, stage.stretches[0] as Stretch),
    [...takenOnGround(stage), ...wordsOnGround(stage, [first])],
    beat,
    stage.seed,
    'opening',
  );
  return { draw: ({ t }) => it.draw(t) };
}

/** The colors of balloons on this ground: one in the color of the paper behind it would be lost there. */
function colorsOn(stage: Stage, on: Stretch): readonly string[] {
  const own = hsl(groundColors(stage.fav(on).ground, on.part)[0])[0];
  const colors = stage.lastFav.colors.filter((c) => {
    const [h, , l] = hsl(c);
    return l > 0.9 || Math.abs(((h - own + 540) % 360) - 180) > 24;
  });
  return colors.length ? colors : stage.lastFav.colors;
}

/** The balloons of a part of the life, and the line racing on from it is the runner's own doing. */
export const balloonsBeside: TurnBuild = (stage, { at, chapter }) => {
  const { chapters } = stage.keepsake.project;
  const id = [...chapters].sort((a, b) => a.order - b.order)[chapter]?.id;
  const pose = poseAt(stage, `k-${id}`);
  if (!pose || stage.plan.quiet) return NOTHING;
  const beat = stage.keepsake.theme.motion.beat ?? 0.5;
  // On the ground, so that they never hang in front of the name.
  const it = new Bunch(
    stage.grounds,
    {
      ...seenFrom(stage, pose),
      at,
      until: partOver(stage, at),
    },
    colorsOn(stage, stretchAt(stage.stretches, pose.x)),
    takenOnGround(stage),
    beat,
    stage.seed,
    String(id),
  );
  return { draw: ({ t }) => it.draw(t) };
};

// ---- The lights go down ----------------------------------------------------------------------------

export const lightsDown: SceneBuild = (stage) => {
  const grounds = evening(stage);
  // Between two rounds a last balloon fills the picture, and the next begins out of its color.
  const first = stage.fav(stage.plan.acts[0] as ActPlan);
  const last = new LastOne(stage.close, groundColors(first.ground, 0)[0]);
  return {
    draw(frame) {
      grounds.draw(frame);
      last.draw(frame.dark, frame.t < stage.timeline.duration / 2, frame.down);
    },
  };
};

export const mirrorBall: SceneBuild = (stage) => {
  const pose = poseAt(stage, stage.plan.revealStop);
  if (!pose) return NOTHING;
  const lens = lensFor(pose.zoom, STAGE.height, stage.plan.lean);
  const top = fromPicture(pose, pose.zoom, lens, 0, -stage.sight.down);
  const it = new Mirror(stage.grounds, {
    ...pose,
    top: (pose.y - top.y) * pose.zoom,
    from: stage.revealFrom,
    colors: stage.lastFav.colors.map((c) => {
      const [h] = hsl(c);
      return `hsl(${h.toFixed(0)},100%,72%)`;
    }),
    seed: stage.seed,
  });
  return { draw: ({ t, reveal }) => it.draw({ t, reveal }) };
};

export const theDrop: SceneBuild = (stage) => {
  const pose = poseAt(stage, stage.plan.revealStop);
  if (!pose) return NOTHING;
  const view = seenFrom(stage, pose);
  const seen = (all: readonly Taken[]) =>
    all.flatMap((o): Taken[] => {
      const p = view.picture(o.x, o.y);
      return p.scale > 0 ? [{ x: p.x, y: p.y, w: o.w * p.scale, h: o.h * p.scale }] : [];
    });
  const under = stage.plan.titles.filter((q) => q.kind === 'name' || q.kind === 'years');
  const words = seen(wordsOnGround(stage, under));
  const taken = [...seen(photosOnGround(stage)), ...words];
  // The name counts too: a near one may only come down beside it.
  const { name } = stage.plan;
  const { course } = stage.track;
  const last = stage.fav(stage.plan.acts[stage.plan.acts.length - 1] as ActPlan);
  const girth = girthOf(stage, last.line.strokes[0]?.width ?? 230);
  for (let s = name?.[0] ?? 0; name && s < name[1]; s += 60) {
    const at = course.at(s);
    const p = view.picture(at.x, at.y);
    const r = girth * p.scale;
    if (p.scale > 0) taken.push({ x: p.x, y: p.y, w: r, h: r });
  }
  const it = new Drop(
    stage.grounds,
    stage.close,
    {
      ...view,
      taken,
      words,
      from: stage.revealAt - 0.9,
      until: stage.timeline.duration,
      across: stage.sight.across,
    },
    stage.lastFav.colors,
    stage.seed,
  );
  return { draw: ({ t, down }) => it.draw(t, down) };
};

// ---- Where things are ------------------------------------------------------------------------------

const poseAt = (stage: Stage, stop: string): Pose | undefined =>
  stage.plan.framing.find(([id]) => id === stop)?.[1];

function seenFrom(
  stage: Stage,
  pose: Pose,
): View & {
  picture(x: number, y: number): { x: number; y: number; scale: number };
} {
  const lens = lensFor(pose.zoom, STAGE.height, stage.plan.lean);
  const picture = (x: number, y: number) => {
    const p = toPicture(pose, pose.zoom, lens, x, y);
    return { x: 960 + p.x, y: 540 + p.y, scale: p.scale * pose.zoom };
  };
  // Ground that leans back ends in the distance: above that a very tall window sees none.
  const tilt = (lens.tiltDeg * Math.PI) / 180;
  const far = tilt ? (lens.distance * (Math.cos(tilt) - 0.05)) / Math.sin(tilt) : 1e9;
  return {
    rotationDeg: pose.rotationDeg,
    picture,
    ground(x, y) {
      const p = fromPicture(pose, pose.zoom, lens, x - 960, Math.max(y - 540, -far));
      return { ...p, size: picture(p.x, p.y).scale };
    },
  };
}

/** What nothing may cover: photos, movies and words, as upright boxes round each. */
const takenOnGround = (stage: Stage): Taken[] => [
  ...photosOnGround(stage),
  ...wordsOnGround(
    stage,
    stage.plan.titles.filter((q) => q.kind !== 'opening'),
  ),
];

const upright = (x: number, y: number, w: number, h: number, deg: number): Taken => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  return { x, y, w: (w * c + h * s) / 2, h: (w * s + h * c) / 2 };
};

const photosOnGround = (stage: Stage): Taken[] =>
  [...placements(stage.keepsake.project).values()].map((p: Placement) =>
    upright(p.x, p.y, p.base.width * p.scale, p.base.height * p.scale, p.rotationDeg),
  );

const wordsOnGround = (stage: Stage, titles: readonly TitlePlan[]): Taken[] =>
  titles.map((t) => {
    const { face } = stage.fav(stage.plan.acts[t.act] as ActPlan).titles;
    const long = Math.max(...t.lines.map((l) => l.length)) * WIDE[face] * t.size;
    const high = t.lines.length * t.size * 1.05 + (t.sub ? 100 : 0);
    return upright(t.x, t.y, long, high, t.rotationDeg);
  });
