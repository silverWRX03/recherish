/** What there is to see in a look with a line at any moment, worked out without a browser. */
import { lensFor, placements, type RunnerState, STAGE, seekTo, toPicture } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { Favorite } from '@recherish/themes';
import type { Played } from '../src/keepsake.ts';
import { partOver, pulledBack, type Stage, stopMoments } from '../src/show/stage.ts';
import { WIDE } from '../src/show/titles.ts';
import { openAt } from '../src/show/unfold.ts';

/** The picture in squares of 40 pixels: what lies on the middle of one fills it. */
const SQUARE = 40;
const ACROSS = STAGE.width / SQUARE;
const DOWN = STAGE.height / SQUARE;
/** A line counts as at least this wide, in pixels. */
const THIN = 120;
/** The end of the line this near the edge of the picture is as good as out of it. */
const EDGE = 100;
/** The share of the picture something fills before it is something to see: a sliver in a corner is not. */
const ENOUGH = 0.03;

type Corner = readonly [number, number];

/** Something lying in the world: its middle, its size and its turn. */
interface Lying {
  x: number;
  y: number;
  w: number;
  h: number;
  deg: number;
}

/**
 * Every stretch longer than `longest` seconds in which there is nothing to see: no photo, no words, no line
 * and no map being unfolded fills enough of the picture, and the end of the line isn't in it on its way
 * either.
 */
export function nothingToSee(played: Played, longest: number, fps = 20): string[] {
  const { timeline } = played;
  const isSeen = seenIn(played);
  const found: string[] = [];
  const last = Math.floor(timeline.duration * fps);
  // A longer stretch can't lie between two looks this far apart: only round an empty one is it worth
  // looking at every moment.
  const apart = Math.max(1, Math.floor(longest * fps));
  for (let i = 0; i <= last; i += apart) {
    if (isSeen(i / fps)) continue;
    let [from, to] = [i, i + 1];
    while (from > 0 && !isSeen((from - 1) / fps)) from--;
    while (to <= last && !isSeen(to / fps)) to++;
    if ((to - from) / fps > longest + 1e-6)
      found.push(`${((to - from) / fps).toFixed(2)} s from ${(from / fps).toFixed(2)} s`);
    i = to;
  }
  return found;
}

/** Tells whether there is something to see at `t`. */
function seenIn({ keepsake, timeline }: Played): (t: number) => boolean {
  const plan = keepsake.line as NonNullable<typeof keepsake.line>;
  const course = (timeline.line as NonNullable<typeof timeline.line>).track.course;
  const { arrives, leaves } = stopMoments(keepsake, timeline);
  const lands = new Map(plan.lands);
  const places = placements(keepsake.project);
  const endAt = arrives.get(plan.endStop) ?? timeline.duration;
  const away = leaves.get(plan.endStop) ?? timeline.duration;
  const revealAt = arrives.get(plan.revealStop) ?? timeline.duration;
  const lightsDown = keepsake.theme.motion.ending === 'lights-down';
  const photos = keepsake.project.nodes.flatMap((node) => {
    const p = places.get(node.id);
    const land = lands.get(node.id);
    // A fifth of a second after it starts to come down it is there.
    const from = land ? (arrives.get(land.stop) ?? 0) + land.after + 0.2 : 0;
    return p ? [{ id: node.id, p, from }] : [];
  });
  const words = plan.titles.map((q) => {
    const { face } = (
      plan.favorites[(plan.acts[q.act] as { favorite: number }).favorite] as Favorite
    ).titles;
    const at = arrives.get(q.stop) ?? 0;
    return {
      x: q.x,
      y: q.y,
      w: Math.max(...q.lines.map((l) => l.length)) * WIDE[face] * q.size,
      h: q.lines.length * q.size,
      deg: q.rotationDeg,
      from: q.kind === 'opening' ? 0 : q.kind === 'part' ? at - 0.5 : revealAt - 1.2,
      to:
        q.kind === 'opening'
          ? (leaves.get(q.stop) ?? 0) + 0.6
          : q.kind === 'part' && lightsDown
            ? partOver({ timeline, endAt } as Stage, at) + 0.6
            : Number.POSITIVE_INFINITY,
      makesWay: q.beside === true || (lightsDown && q.kind === 'part'),
    };
  });
  const { number } = plan.opening;
  if (number) {
    const { x, y, height, rotationDeg } = number;
    const w = number.text.length * height * 0.7;
    const to = (leaves.get('k-open') ?? 0) + 3;
    words.push({ x, y, w, h: height, deg: rotationDeg, from: 0, to, makesWay: false });
  }
  // A map being unfolded is a thing to look at, as far as it is open, until the camera is so near that it
  // fills the picture: from then on it is the ground.
  const { sheet } = plan;
  const opens = leaves.get('k-open') ?? 0;
  const spread = arrives.get('k-spread') ?? 0;
  const mapAt = (t: number): Corner[] => {
    if (!sheet) return [];
    const { lifted, dropped, pulled } = openAt(t, opens, spread - opens);
    const [w, h] = [sheet.w / sheet.cols, sheet.h / sheet.rows];
    const middle = Math.floor(sheet.rows / 2);
    const x0 = sheet.x + sheet.cover * w * (1 - pulled);
    const x1 = sheet.x + sheet.w - (sheet.cols - 1 - sheet.cover) * w * (1 - pulled);
    const y0 = sheet.y + middle * h * (1 - lifted);
    const y1 = sheet.y + sheet.h - (sheet.rows - middle - 1) * h * (1 - dropped);
    return corners({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, deg: 0 });
  };
  const strokeAt = (s: number) => {
    const act = plan.acts.find((a) => s < a.to) ?? plan.acts[plan.acts.length - 1];
    const { strokes } = (plan.favorites[(act as { favorite: number }).favorite] as Favorite).line;
    return Math.max(...strokes.map((q) => q.width)) * plan.scale ** 0.6;
  };

  return (t) => {
    const { camera, nodes, runner } = seekTo(timeline, t);
    const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
    const onto = (x: number, y: number): Corner => {
      const q = toPicture(camera, camera.zoom, lens, x, y);
      return [q.x + STAGE.width / 2, q.y + STAGE.height / 2];
    };
    const filled = (all: Iterable<readonly Corner[]>) => {
      const squares = new Set<number>();
      for (const shape of all) fill(shape, squares);
      return squares.size >= ACROSS * DOWN * ENOUGH;
    };
    // What the camera goes along with is looked at, wherever it is in the picture.
    if (runner?.moving) {
      const tip = course.at(runner.s);
      const [x, y] = onto(tip.x, tip.y);
      if (x > EDGE && x < STAGE.width - EDGE && y > EDGE && y < STAGE.height - EDGE) return true;
    }
    const resting = Math.max(0, ...Object.values(nodes).map((n) => n.lift));
    // Where only the name is seen at last, the photos go out as the camera pulls back.
    const gone = plan.nameOnly && pulledBack(t, away, revealAt) > 0.3;
    const there = photos.flatMap(({ id, p, from }) => {
      const { moved } = nodes[id] ?? {};
      if (gone || (moved ? moved.shown < 0.5 : t < from)) return [];
      const scale = p.scale * (moved?.scale ?? 1);
      return [
        corners({
          x: p.x + (moved?.x ?? 0),
          y: p.y + (moved?.y ?? 0),
          w: p.base.width * scale,
          h: p.base.height * scale,
          deg: p.rotationDeg + (moved?.turn ?? 0),
        }).map(([x, y]) => onto(x, y)),
      ];
    });
    const read = words
      .filter((q) => t >= q.from && t < q.to && !(q.makesWay && resting > 0.45))
      .map((q) => corners(q).map(([x, y]) => onto(x, y)));
    if (sheet?.folded && !(runner && runner.s > plan.home + 1)) {
      const squares = new Set<number>();
      fill(
        mapAt(t).map(([x, y]) => onto(x, y)),
        squares,
      );
      const all = ACROSS * DOWN;
      if (squares.size >= all * ENOUGH && (t < spread || squares.size < all)) return true;
    }
    return filled(there) || filled(read) || filled(lineAt(camera, runner, onto));
  };

  /** The line as far as it has come, in pieces as long as it is wide. */
  function* lineAt(
    camera: Pose,
    runner: RunnerState | undefined,
    onto: (x: number, y: number) => Corner,
  ): Generator<Corner[]> {
    const drawn = Math.max(runner?.s ?? 0, plan.ready);
    const far = STAGE.width / camera.zoom;
    for (let s = 0; s < drawn; s += 60) {
      const p = course.at(s);
      if (Math.abs(p.x - camera.x) > far || Math.abs(p.y - camera.y) > far) continue;
      const { x, y } = course.heading(s);
      // However thin it is, the eye goes to a line that is being drawn.
      const w = Math.max(strokeAt(s), THIN / camera.zoom);
      const deg = (Math.atan2(y, x) * 180) / Math.PI;
      yield corners({ ...p, w: 90, h: w, deg }).map(([a, b]) => onto(a, b));
    }
  }
}

function corners({ x, y, w, h, deg }: Lying): Corner[] {
  const r = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([a, b]) => [
    x + (a as number) * c - (b as number) * s,
    y + (a as number) * s + (b as number) * c,
  ]);
}

/** Adds the squares whose middle lies in a shape without dents. */
function fill(shape: readonly Corner[], into: Set<number>): void {
  const xs = shape.map((p) => p[0]);
  const ys = shape.map((p) => p[1]);
  const least = (v: number[]) => Math.max(0, Math.ceil(Math.min(...v) / SQUARE - 0.5));
  const most = (v: number[], n: number) =>
    Math.min(n - 1, Math.floor(Math.max(...v) / SQUARE - 0.5));
  for (let j = least(ys); j <= most(ys, DOWN); j++) {
    for (let i = least(xs); i <= most(xs, ACROSS); i++) {
      const [x, y] = [(i + 0.5) * SQUARE, (j + 0.5) * SQUARE];
      const sides = shape.map((a, k) => {
        const b = shape[(k + 1) % shape.length] as Corner;
        return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      });
      if (sides.every((v) => v >= 0) || sides.every((v) => v <= 0)) into.add(j * ACROSS + i);
    }
  }
}
