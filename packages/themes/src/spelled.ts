/**
 * The name made of photos, in a look's own world: on the ground of its line (`line.json`), in that
 * light, with its frames and its ending. The photos write the name here, so the plan has no curves: no
 * line, and nobody to draw one. Pure, like every layout (invariant 1).
 */
import {
  type Bounds,
  fitPose,
  type Placement,
  placementBounds,
  placements,
  printPose,
  STAGE,
  unionBounds,
} from '@recherish/engine';
import type { Node, Pose, Project, Stop } from '@recherish/schema';
import { classYear } from './classYear.ts';
import type { Favorite } from './favorite.ts';
import type { Keepsake } from './layout.ts';
import {
  boxesTouch,
  feetOf,
  footOf,
  type LinePlan,
  leanOf,
  type Stretch,
  type TitlePlan,
} from './lineLayout.ts';
import type { NamePlan } from './name.ts';
import { type Part, yearsOf } from './parts.ts';
import { ontoMap } from './trip.ts';

/** As wide as everything is in a story the line writes at scale 1: what lies on the ground keeps its size. */
const WIDE = 19_000;

/** What a print covers, with the strip that hangs below it. */
function withFoot(p: Placement, node: Node, fav: Favorite): Placement {
  const foot = node.kind === 'note' ? 0 : footOf(fav, p.base);
  if (!foot) return p;
  const turn = (p.rotationDeg * Math.PI) / 180;
  const down = (foot * p.scale) / 2;
  return {
    ...p,
    x: p.x - Math.sin(turn) * down,
    y: p.y + Math.cos(turn) * down,
    base: { ...p.base, height: p.base.height + foot },
  };
}

/** The keepsake with the plan that shows it on the look's own ground. */
export function onOwnGround(
  keepsake: Keepsake,
  story: Project,
  parts: readonly Part[],
  name: NamePlan,
  fav: Favorite,
): Keepsake {
  const { theme, project, growing } = keepsake;
  const { motion } = theme;
  const lean = leanOf(fav);
  // A part's card is never buried: it lies over the photos round it.
  const isCard = (n: Node) => n.kind === 'note' && n.style === 'chapter_card';
  const nodes = [...project.nodes.filter((n) => !isCard(n)), ...project.nodes.filter(isCard)];
  const placed = placements(project);
  const prints = nodes.flatMap((node) => {
    const p = placed.get(node.id);
    return p ? [{ node, at: withFoot(p, node, fav) }] : [];
  });
  const boundsOf = (which: (n: Node) => boolean): Bounds | null =>
    unionBounds(prints.filter((p) => which(p.node)).map((p) => placementBounds(p.at)));

  const everything = boundsOf(() => true) as Bounds;

  // The years under all of it, large enough to read on a small picture of the whole. A dash between
  // them is a hair's breadth in thin letters, and is lost across a room.
  const when = motion.ending === 'lights-down' ? classYear(story) : yearsOf(story);
  const years = when?.replace('–', 'to');
  const wide = name.right - name.left;
  const size = Math.min(wide * 0.06, 520);
  const titles: TitlePlan[] = years
    ? [
        {
          id: 'years',
          act: 0,
          kind: 'years',
          lines: [years],
          x: (name.left + name.right) / 2,
          y: everything.maxY + size * 1.05,
          size,
          rotationDeg: 0,
          stop: 'k-all',
        },
      ]
    : [];
  const all = unionBounds([
    everything,
    ...titles.map((t) => ({
      minX: t.x - size * 3,
      maxX: t.x + size * 3,
      minY: t.y - size * 0.6,
      maxY: t.y + size * 0.6,
    })),
  ]) as Bounds;

  const whole = fitPose(all, STAGE, 0.86, 0, lean);
  const poseOf = ({ id, target }: Stop): Pose => {
    if (target.kind === 'pose') return target.pose;
    if (target.kind === 'node') {
      const p = prints.find((q) => q.node.id === target.nodeId);
      return p ? printPose(p.at, STAGE) : whole;
    }
    // It opens on the name alone: the birthdays and the years come later. A map is seen whole.
    if (id === 'k-open' && fav.ground.surface !== 'map') {
      const later = new Set(growing?.prints.map(([id]) => id));
      return fitPose(boundsOf((n) => !later.has(n.id)) as Bounds, STAGE, 0.86, 0, lean);
    }
    const those = target.kind === 'group' ? boundsOf((n) => n.groupId === target.groupId) : null;
    return those ? fitPose(those, STAGE, 0.8, 0, lean) : whole;
  };
  const stops: Stop[] = [
    ...project.camera.stops,
    {
      id: 'k-all',
      target: { kind: 'overview' },
      holdSec: 7.5 * motion.hold,
      transitionSec: 5 * motion.flight,
      easing: 'drift',
    },
  ];
  const scale = Math.max((all.maxX - all.minX) / WIDE, 0.4);
  const room = 420 * scale;
  const plan: LinePlan = {
    favorites: [fav],
    start: [0, 0],
    curves: [],
    marks: [],
    scale,
    ready: 0,
    home: 0,
    acts: [{ favorite: 0, from: 0, to: 0, left: null, right: null }],
    ...(fav.ground.parts ? { stretches: sheetsUnder(name.letters, parts, placed) } : {}),
    follow: 3060 * scale ** 0.8,
    lean,
    rests: stops.map((s) => [s.id, 0]),
    framing: stops.map((s) => [s.id, poseOf(s)]),
    // The name is there from the first moment.
    lands: nodes.map((n) => [n.id, { stop: 'k-open', after: -9 }]),
    feet: feetOf(story, nodes),
    titles,
    drawings: [],
    opening: { x: 0, y: 0, rotationDeg: 0, scale },
    finish: { x: 0, y: 0 },
    field: {
      minX: all.minX - room,
      maxX: all.maxX + room,
      minY: all.minY - room,
      maxY: all.maxY + room,
    },
    endStop: (project.camera.stops.at(-1) as Stop).id,
    revealStop: 'k-all',
    quiet: theme.world.light === 'soft',
  };
  if (fav.ground.surface === 'map') {
    const taken = prints.map(({ at: p }) => ({
      x: p.x,
      y: p.y,
      w: p.base.width * p.scale,
      h: p.base.height * p.scale,
      deg: p.rotationDeg,
    }));
    const { hold, flight, chapterTurn } = motion;
    ontoMap(story, plan, stops, { stamped: chapterTurn === 'stamp', hold, flight }, (box) =>
      taken.every((b) => !boxesTouch(box, b, 120 * scale)),
    );
  }
  return {
    ...keepsake,
    project: { ...project, nodes, camera: { stops, ending: 'gentle_settle', endingSec: 0 } },
    words: [],
    bounds: all,
    line: plan,
  };
}

/**
 * A color for each part of the life, as far as the letters allow it: a sheet can only end between two of
 * them, so each letter lies on the sheet of the part that most of its photos are from.
 */
function sheetsUnder(
  letters: NamePlan['letters'],
  parts: readonly Part[],
  places: ReadonlyMap<string, Placement>,
): Stretch[] {
  const runs: { part: number; left: number; right: number }[] = [];
  for (const { left, right } of [...letters].sort((a, b) => a.left - b.left)) {
    const count = parts.map(
      (q) =>
        q.prints.filter(({ id }) => {
          const x = places.get(id)?.x ?? Number.NaN;
          return x >= left && x <= right;
        }).length,
    );
    const part = count.indexOf(Math.max(...count));
    const last = runs.at(-1);
    if (last?.part === part) last.right = right;
    else runs.push({ part, left, right });
  }
  const between = (i: number) => {
    const [a, b] = [runs[i], runs[i + 1]];
    return a && b ? (a.right + b.left) / 2 : null;
  };
  const whole = { favorite: 0, from: 0, to: 0, act: 0 };
  return runs.map((_, i) => ({ ...whole, part: i, left: between(i - 1), right: between(i) }));
}
