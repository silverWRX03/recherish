import { placements, STAGE, seekTo } from '@recherish/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Played } from './keepsake.ts';
import { stopMoments } from './show/stage.ts';

/** So long before the camera sets off for the last view, its pictures begin to come. */
const BEFORE_SEC = 12;
/** So many at a time: the photos shown meanwhile come first. */
const AT_ONCE = 3;
/** So long at most a lane waits for one of them before the next. */
const LONGEST_MS = 5000;
/** A picture of fewer dots than this is one of the app's small copies. */
const SMALL = 1_000_000;
/** Where only the name is left at last, the photos are gone by this share of the way. */
const NAME_ONLY = 0.5;

export type SrcFor = (assetId: string, longEdgePx: number, nodeId?: string) => string | undefined;
/** Brings a photo before a print asks for it, and says where it is. */
export type FetchFor = (
  assetId: string,
  longEdgePx: number,
  nodeId?: string,
) => Promise<string | undefined>;

/** A print of the last view, and how large it is seen as it comes into the picture and at the end. */
export interface Wanted {
  assetId: string;
  nodeId: string;
  sizes: [first: number, last: number];
}

/** When the camera sets off for the last view, and every photo in it: first the ones it comes by first. */
export function lastView({ keepsake, timeline }: Played): { from: number; wanted: Wanted[] } {
  const { line, project } = keepsake;
  const { arrives, leaves } = stopMoments(keepsake, timeline);
  const ending = timeline.segments.find((s) => s.kind === 'ending');
  const from = line ? leaves.get(line.endStop) : ending?.start;
  if (from === undefined) return { from: timeline.duration, wanted: [] };
  const there = (line && arrives.get(line.revealStop)) ?? timeline.duration;
  const near = seekTo(timeline, from).camera;
  const far = seekTo(timeline, line?.nameOnly ? from + (there - from) * NAME_ONLY : there).camera;
  const places = placements(project);
  const wanted = project.nodes.flatMap((node) => {
    const place = places.get(node.id);
    if (!place || node.kind === 'note') return [];
    const away = Math.hypot(place.x - near.x, place.y - near.y);
    const long = Math.max(place.base.width, place.base.height) * place.scale;
    if (line?.nameOnly && away * far.zoom > STAGE.width) return [];
    const comes = Math.min(Math.max(STAGE.width / 2 / Math.max(away, 1), far.zoom), near.zoom);
    const sizes: Wanted['sizes'] = [long * comes, long * far.zoom];
    return [{ away, assetId: node.assetId, nodeId: node.id, sizes }];
  });
  wanted.sort((a, b) => a.away - b.away);
  return { from, wanted: wanted.map(({ away: _, ...rest }) => rest) };
}

/** Waits for something, but not for ever: the others are to come too. */
function atMost<T>(what: Promise<T>): Promise<T | undefined> {
  return new Promise((done) => {
    const end = setTimeout(done, LONGEST_MS);
    const now = (it?: T) => {
      clearTimeout(end);
      done(it);
    };
    what.then(now, () => now());
  });
}

/** Resolves once a picture has come, or can't be had. */
function comes(picture: HTMLImageElement, src: string): Promise<void> {
  return new Promise((done) => {
    picture.onload = picture.onerror = () => done();
    picture.src = src;
  });
}

/**
 * In the last view all the photos come into the picture within a second or two, most of them long out of
 * sight by then. Fetched only then, they would be bare paper on a slow stick or a busy PC, at the moment
 * everybody watches: so they are fetched before, and held to the end. Nothing ever waits for them.
 */
export function useLastView(
  played: Played,
  t: number,
  running: boolean,
  srcFor: SrcFor,
  fetchFor?: FetchFor,
) {
  const { from, wanted } = useMemo(() => lastView(played), [played]);
  const near = t >= from - BEFORE_SEC;
  const [begun, setBegun] = useState(false);
  useEffect(() => setBegun((was) => near && (was || running)), [near, running]);
  const ask = useRef({ srcFor, fetchFor });
  ask.current = { srcFor, fetchFor };

  useEffect(() => {
    if (!begun) return;
    const held = new Map<string, HTMLImageElement>();
    let next = 0;
    let over = false;
    const fit = Math.min(innerWidth / STAGE.width, innerHeight / STAGE.height) * devicePixelRatio;
    // Every photo small first, as it is seen at the end, and only then the sharper ones: if there isn't
    // time for all, none is bare.
    const turns = [1, 0].flatMap((which) =>
      wanted.map((one) => ({ ...one, size: (one.sizes[which] as number) * fit })),
    );
    const lane = async () => {
      while (!over) {
        const one = turns[next++];
        if (!one) return;
        const { srcFor, fetchFor } = ask.current;
        const src = fetchFor
          ? await atMost(fetchFor(one.assetId, one.size, one.nodeId))
          : srcFor(one.assetId, one.size, one.nodeId);
        if (over || !src || held.has(src)) continue;
        const picture = new Image();
        held.set(src, picture);
        await atMost(comes(picture, src));
        // A small copy is unpacked too, to be there with the first frame that shows it. A folder's
        // large photos would fill the memory.
        const dots = picture.naturalWidth * picture.naturalHeight;
        if (dots > 0 && dots < SMALL) await picture.decode().catch(() => undefined);
      }
    };
    for (let i = 0; i < AT_ONCE; i++) void lane();
    return () => {
      over = true;
      held.clear();
    };
  }, [begun, wanted]);
}
