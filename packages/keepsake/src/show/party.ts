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
import type { ActPlan, TitlePlan } from '@recherish/themes';
import { Bunch, Drop, type Taken, type View } from './balloons.ts';
import { big, show, style } from './draw.ts';
import { FoilLine } from './foilLine.ts';
import { FoilNumber } from './foilNumber.ts';
import { Mirror } from './mirror.ts';
import { hsl } from './shade.ts';
import { Sheets } from './sheets.ts';
import type {
  Drawn,
  GroundBuild,
  OpeningBuild,
  SceneBuild,
  Stage,
  TurnBuild,
  WholeLineBuild,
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
  // `whole` is only this part's: the others go on to the right of it.
  const { field } = stage.plan;
  const margin = Math.max(3300, (field.maxX - field.minX) * 0.3);
  const w = (last.right ?? field.maxX + margin) - spec.whole.x;
  const { course } = stage.track;
  const sheets = new Sheets(clipped(spec.into, spec.act.left, last.right, spec.whole), {
    sheets: mine.map((s, i) => ({
      left: s.left ?? spec.whole.x,
      right: s.right ?? spec.whole.x + w,
      y: s.right === null ? 0 : course.at(s.to).y,
      // At night every other one is the other color, so that they still lie over each other.
      colors: night
        ? [spec.colors[i % 2] as string, deeper(spec.colors[i % 2] as string)]
        : (ground.parts?.[s.part % ground.parts.length] ?? spec.colors),
    })),
    whole: { ...spec.whole, w },
    scale: stage.plan.scale,
    seed: stage.seed,
    night,
  });
  return { draw: ({ camera }) => sheets.draw(camera) };
};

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
        ? { from: name[0], after: letsGo(stage) }
        : null,
    ends: stage.lastArrival(),
    seed: stage.seed,
  });
  return {
    draw: ({ t, size, camera }, i) => lines.draw({ t, s: i * step, size, camera }),
    dispose: () => lines.dispose(),
  };
};

/**
 * When the way in lets go of the name: at the last cut before the end, so that nobody sees it go. With no
 * cut there it is as the camera rests on the last photo.
 */
function letsGo(stage: Stage): number {
  let at = 0;
  for (const s of stage.timeline.segments) {
    if (s.start >= stage.endAt - 0.01) break;
    if (s.kind === 'hold') at = s.start;
  }
  return at;
}

// ---- What comes as it opens, and beside each part ----------------------------------------------------

export const goldNumbers: OpeningBuild = (stage) => {
  const { number } = stage.plan.opening;
  if (!number) return NOTHING;
  const beat = stage.keepsake.theme.motion.beat ?? 0.5;
  const act = stage.fav(stage.plan.acts[0] as ActPlan);
  const gold = act.line.parts?.find((c) => hsl(c)[0] > 35 && hsl(c)[0] < 60) ?? '#ffb820';
  const it = new FoilNumber(stage.under, {
    ...number,
    color: gold,
    at: beat,
    beat,
    seed: stage.seed,
  });
  return { draw: ({ t }) => it.draw(t) };
};

/** The balloons of a part of the life, and the line racing on from it is the runner's own doing. */
export const balloonsBeside: TurnBuild = (stage, { at, chapter }) => {
  const { chapters } = stage.keepsake.project;
  const id = [...chapters].sort((a, b) => a.order - b.order)[chapter]?.id;
  const pose = poseAt(stage, `k-${id}`);
  if (!pose || stage.plan.quiet) return NOTHING;
  const next = stage.timeline.chapterTimes
    .filter((v) => Number.isFinite(v) && v > at + 0.01)
    .sort((a, b) => a - b)[0];
  const { colors } = stage.lastFav;
  const beat = stage.keepsake.theme.motion.beat ?? 0.5;
  const it = new Bunch(
    stage.under,
    {
      ...seenFrom(stage, pose),
      at,
      until: leaves(stage, Math.min(next ?? stage.endAt, stage.endAt)),
    },
    colors,
    takenOnGround(stage),
    beat,
    stage.seed,
    String(id),
  );
  return { draw: ({ t }) => it.draw(t) };
};

/** When the camera sets off on the flight that gets there at `at`. */
function leaves(stage: Stage, at: number): number {
  const move = stage.timeline.segments.find(
    (s) => s.kind !== 'hold' && Math.abs(s.start + s.dur - at) < 0.01,
  );
  return move ? move.start : at;
}

// ---- The lights go down ----------------------------------------------------------------------------

/** How dark a ground that has no evening of its own gets: a favorite's line must still be seen on it. */
const NIGHT = { dark: 0.66, light: 0.24 };

export const lightsDown: SceneBuild = (stage) => {
  const { field, acts } = stage.plan;
  const margin = Math.max(3300, (field.maxX - field.minX) * 0.3);
  const [y, h] = [field.minY - margin * 0.9, field.maxY - field.minY + margin * 1.8];
  const shades = acts.flatMap((act) => {
    const { ground, line } = stage.fav(act);
    if (ground.dusk) return [];
    const x = act.left ?? field.minX - margin;
    const w = (act.right ?? field.maxX + margin) - x;
    const onDark = hsl((line.afar ?? line.strokes)[0]?.color ?? '#ffffff')[2] > 0.45;
    const e = big(stage.grounds, '', { x, y, w, h }, Math.max(w, h) / 300, {
      background: 'linear-gradient(120deg,#3a0a34,#0a0c40)',
      opacity: '0',
    });
    return [{ e, most: onDark ? NIGHT.dark : NIGHT.light }];
  });
  return {
    draw({ reveal }) {
      for (const { e, most } of shades) {
        show(e, reveal > 0);
        style(e, 'opacity', (reveal * most).toFixed(3));
      }
    },
  };
};

export const mirrorBall: SceneBuild = (stage) => {
  const pose = poseAt(stage, stage.plan.revealStop);
  if (!pose) return NOTHING;
  const it = new Mirror(stage.grounds, {
    ...pose,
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
  const taken = takenOnGround(stage).flatMap((o): Taken[] => {
    const p = view.picture(o.x, o.y);
    return p.scale > 0 ? [{ x: p.x, y: p.y, w: o.w * p.scale, h: o.h * p.scale }] : [];
  });
  const it = new Drop(
    stage.grounds,
    stage.close,
    { ...view, taken, from: stage.revealAt - 0.9, until: stage.timeline.duration },
    stage.lastFav.colors,
    stage.seed,
  );
  return { draw: ({ t }) => it.draw(t) };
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
  return {
    rotationDeg: pose.rotationDeg,
    picture,
    ground(x, y) {
      const p = fromPicture(pose, pose.zoom, lens, x - 960, y - 540);
      return { ...p, size: picture(p.x, p.y).scale };
    },
  };
}

/** Photos, movies and words, upright boxes round each: nothing may cover them. */
function takenOnGround(stage: Stage): Taken[] {
  const upright = (x: number, y: number, w: number, h: number, deg: number): Taken => {
    const a = (deg * Math.PI) / 180;
    const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
    return { x, y, w: (w * c + h * s) / 2, h: (w * s + h * c) / 2 };
  };
  const photo = (p: Placement) =>
    upright(p.x, p.y, p.base.width * p.scale, p.base.height * p.scale, p.rotationDeg);
  const words = (t: TitlePlan) => {
    const { face } = stage.fav(stage.plan.acts[t.act] as ActPlan).titles;
    const long = Math.max(...t.lines.map((l) => l.length)) * WIDE[face] * t.size;
    return upright(
      t.x,
      t.y,
      long,
      t.lines.length * t.size * 1.05 + (t.sub ? 100 : 0),
      t.rotationDeg,
    );
  };
  return [
    ...[...placements(stage.keepsake.project).values()].map(photo),
    ...stage.plan.titles.filter((t) => t.kind !== 'opening').map(words),
  ];
}
