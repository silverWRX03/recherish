import type { Pose, Project, Stop } from '@recherish/schema';
import { type FlyPath, fitPose, flyPath, printPose, STAGE } from './camera.ts';
import { type Easing, easingFor } from './easing.ts';
import { clamp, smoothstep } from './math.ts';
import { type Placement, placementBounds, placements, type Size, unionBounds } from './world.ts';

/** How one print looks at a moment: lifted off the table, turned over to its back. Both 0..1. */
export interface NodeState {
  lift: number;
  flip: number;
}

/** Everything that changes over time, at one moment. Same timeline + same t ⇒ same frame. */
export interface Frame {
  t: number;
  camera: Pose;
  /** Only prints that differ from resting (lift 0, flip 0) are listed. */
  nodes: Readonly<Record<string, NodeState>>;
  /** Index into the project's chapters (by order) the story is in, or -1 before the first. */
  chapter: number;
  /** Warm light of the open horizon, 0..1. */
  light: number;
  ended: boolean;
}

type HoldSeg = {
  kind: 'hold';
  start: number;
  dur: number;
  pose: Pose;
  /** Pose at the end of the hold, after the slow push-in. */
  endPose: Pose;
  nodeId?: string;
  flip: boolean;
  chapter: number;
};
type MoveSeg = {
  kind: 'move' | 'ending';
  start: number;
  dur: number;
  path: FlyPath;
  ease: Easing;
  fromNode?: string;
  toNode?: string;
  chapter: number;
  light: boolean;
};
type Segment = HoldSeg | MoveSeg;

export interface Timeline {
  duration: number;
  stage: Size;
  segments: readonly Segment[];
  /** Arrival time of each stop, in order. Handy for chapter pills and tests. */
  stopTimes: readonly number[];
}

/** Sideways speed cap (T7): perceived motion per second. Faster moves judder on TVs at 30 fps. */
export const MAX_PATH_SPEED = 1.5;
/** Slow push-in while holding on a view: zoom grows by this much over a hold. */
const BREATHE = 0.035;
/** Opening hold on the whole table before the first move. */
const OPENING_SEC = 2.5;

/**
 * Turns a project's camera stops into a timeline with absolute times. Pure and deterministic:
 * it reads only the project and the stage size.
 */
export function compile(project: Project, stage: Size = STAGE): Timeline {
  const place = placements(project);
  const chapterOrder = new Map(
    [...project.chapters].sort((a, b) => a.order - b.order).map((c, i) => [c.id, i]),
  );
  const nodeChapter = new Map(project.nodes.map((n) => [n.id, n.chapterId]));
  const groupChapter = new Map(project.chapters.map((c) => [c.groupId, c.id]));
  const hasStoryBack = new Set(
    project.nodes
      .filter((n) => n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId))
      .map((n) => n.id),
  );

  const all = unionBounds([...place.values()].map(placementBounds)) ?? {
    minX: -960,
    minY: -540,
    maxX: 960,
    maxY: 540,
  };
  const overview = fitPose(all, stage, 0.86);

  const groupBounds = (groupId: string) => {
    const ids = project.nodes.filter((n) => n.groupId === groupId).map((n) => n.id);
    return unionBounds(
      ids
        .map((id) => place.get(id))
        .filter(isPlacement)
        .map(placementBounds),
    );
  };

  const poseFor = (s: Stop): Pose => {
    const t = s.target;
    if (t.kind === 'pose') return t.pose;
    if (t.kind === 'overview') return overview;
    if (t.kind === 'node') {
      const p = place.get(t.nodeId);
      return p ? printPose(p, stage) : overview;
    }
    const b = groupBounds(t.groupId);
    return b ? fitPose(b, stage, 0.8) : overview;
  };

  const chapterOf = (s: Stop, fallback: number): number => {
    const t = s.target;
    const cid =
      t.kind === 'node'
        ? nodeChapter.get(t.nodeId)
        : t.kind === 'group'
          ? groupChapter.get(t.groupId)
          : undefined;
    return cid !== undefined ? (chapterOrder.get(cid) ?? fallback) : fallback;
  };

  const segments: Segment[] = [];
  const stopTimes: number[] = [];
  let t = 0;
  let chapter = -1;

  const stops = project.camera.stops;
  if (stops.length === 0) {
    segments.push(hold(0, OPENING_SEC, overview, undefined, false, -1));
    return { duration: OPENING_SEC, stage, segments, stopTimes };
  }

  let prev: { pose: Pose; nodeId?: string } | null = null;
  for (const s of stops) {
    const pose = poseFor(s);
    const nodeId = s.target.kind === 'node' ? s.target.nodeId : undefined;
    chapter = chapterOf(s, chapter);
    if (prev) {
      const path = flyPath(prev.pose, pose, stage);
      const dur = Math.max(s.transitionSec, path.length / MAX_PATH_SPEED, 0.1);
      segments.push({
        kind: 'move',
        start: t,
        dur,
        path,
        ease: easingFor(s.easing),
        fromNode: prev.nodeId,
        toNode: nodeId,
        chapter,
        light: false,
      });
      t += dur;
    }
    stopTimes.push(t);
    const holdSec = Math.max(s.holdSec, prev ? 0 : OPENING_SEC);
    const flip = nodeId !== undefined && hasStoryBack.has(nodeId);
    const seg = hold(t, holdSec, pose, nodeId, flip, chapter);
    segments.push(seg);
    t += holdSec;
    prev = { pose: seg.endPose, nodeId };
  }

  // The ending.
  const last = prev as { pose: Pose; nodeId?: string };
  const endingSec = project.camera.endingSec;
  if (endingSec > 0) {
    let to: Pose;
    let ease = easingFor('drift');
    if (project.camera.ending === 'open_horizon') {
      // Drift on past the last photos into open, lit space: what comes next, unwritten.
      const viewW = stage.width / overview.zoom;
      to = {
        x: all.maxX + viewW * 0.35,
        y: last.pose.y * 0.4 + ((all.minY + all.maxY) / 2) * 0.6,
        zoom: overview.zoom * 0.9,
        rotationDeg: 0,
      };
    } else if (project.camera.ending === 'big_finish') {
      to = overview;
      ease = easingFor('settle');
    } else {
      to = overview;
    }
    const path = flyPath(last.pose, to, stage);
    const dur = Math.max(endingSec, path.length / MAX_PATH_SPEED);
    segments.push({
      kind: 'ending',
      start: t,
      dur,
      path,
      ease,
      fromNode: last.nodeId,
      chapter,
      light: project.camera.ending === 'open_horizon',
    });
    t += dur;
  }

  return { duration: t, stage, segments, stopTimes };
}

function hold(
  start: number,
  dur: number,
  pose: Pose,
  nodeId: string | undefined,
  flip: boolean,
  chapter: number,
): HoldSeg {
  return {
    kind: 'hold',
    start,
    dur,
    pose,
    endPose: breathe(pose, dur > 0 ? 1 : 0),
    ...(nodeId !== undefined ? { nodeId } : {}),
    flip,
    chapter,
  };
}

function breathe(pose: Pose, p: number): Pose {
  return { ...pose, zoom: pose.zoom * (1 + BREATHE * easingFor('gentle')(p)) };
}

function isPlacement(p: Placement | undefined): p is Placement {
  return p !== undefined;
}

/** The turn-over during a hold: show the back a little after arriving, turn back before leaving. */
export function flipCurve(p: number): number {
  return smoothstep(0.16, 0.3, p) - smoothstep(0.84, 0.97, p);
}

/**
 * THE function. Everything on the playback timeline comes from here (AGENTS.md invariant 1).
 * Watch calls it from the screen refresh; the TV export will call it with t = frame / 30.
 */
export function seekTo(timeline: Timeline, tIn: number): Frame {
  const t = clamp(Number.isFinite(tIn) ? tIn : 0, 0, timeline.duration);
  const seg = findSegment(timeline.segments, t);
  const nodes: Record<string, NodeState> = {};

  if (!seg) {
    return {
      t,
      camera: { x: 0, y: 0, zoom: 1, rotationDeg: 0 },
      nodes,
      chapter: -1,
      light: 0,
      ended: true,
    };
  }

  const local = seg.dur > 0 ? clamp((t - seg.start) / seg.dur, 0, 1) : 1;

  if (seg.kind === 'hold') {
    if (seg.nodeId !== undefined) {
      nodes[seg.nodeId] = { lift: 1, flip: seg.flip ? flipCurve(local) : 0 };
    }
    return {
      t,
      camera: breathe(seg.pose, local),
      nodes,
      chapter: seg.chapter,
      light: 0,
      ended: t >= timeline.duration,
    };
  }

  const e = seg.ease(local);
  const camera = seg.path.at(e);
  if (seg.fromNode !== undefined) {
    const lift = 1 - smoothstep(0, 0.35, local);
    if (lift > 0) nodes[seg.fromNode] = { lift, flip: 0 };
  }
  if (seg.toNode !== undefined) {
    const lift = smoothstep(0.65, 1, local);
    if (lift > 0) nodes[seg.toNode] = { lift, flip: 0 };
  }
  const light = seg.light ? smoothstep(0.25, 1, local) : 0;
  return {
    t,
    camera,
    nodes,
    chapter: seg.chapter,
    light,
    ended: t >= timeline.duration,
  };
}

function findSegment(segs: readonly Segment[], t: number): Segment | undefined {
  let lo = 0;
  let hi = segs.length - 1;
  if (hi < 0) return undefined;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const s = segs[mid] as Segment;
    if (s.start <= t) lo = mid;
    else hi = mid - 1;
  }
  return segs[lo];
}

/** For the TV export: the frame for a frame number at a frame rate. */
export function frameAt(timeline: Timeline, index: number, fps = 30): Frame {
  return seekTo(timeline, index / fps);
}
