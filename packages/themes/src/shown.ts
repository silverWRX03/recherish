/**
 * How much of a very full box is in its keepsake. Thousands of photos would each be the size of a stamp,
 * and take minutes to open: 240 are shown, and the rest stay on the table. What a person asked for comes on
 * top of those. It never takes the place of another, and nobody else comes or goes with it.
 */
import { talkedAt } from '@recherish/autobuilder';
import { type Node, type Project, takenAt } from '@recherish/schema';

/** About how many photos and movies a keepsake shows. */
export const SHOWN = 240;
/** In a slow look every stop lasts longer, so the story has fewer of them, and fewer movies play. */
const SLOW_STOPS = 42;
const SLOW_MOVIES = 14;
const SLOW = 1.3;

type Print = Exclude<Node, { kind: 'note' }>;

/** The story with no more prints than a keepsake shows. `atLeast` is what its name needs, spelled in photos. */
export function shownIn(story: Project, atLeast = 0): Project {
  const most = Math.max(SHOWN, atLeast);
  const prints = story.nodes.filter((n): n is Print => n.kind !== 'note');
  if (prints.length <= most) return story;

  const stops = new Map(
    story.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [[s.target.nodeId, s]] : [])),
  );
  // First as if nobody had asked for anything.
  const own = (n: Print) => stops.has(n.id) && !stops.get(n.id)?.asked;
  const keep = new Set(prints.filter(own).map((n) => n.id));
  // Movies before photos: there are few of them, and each took someone the trouble to film.
  for (const kind of ['video', 'photo'] as const) {
    const rest = prints.filter((n) => n.kind === kind && !keep.has(n.id));
    const room = most - keep.size;
    if (room <= 0) break;
    for (const n of spread(story, rest, room)) keep.add(n.id);
  }
  const over = talkedAt(story);
  for (const n of prints) if (stops.has(n.id) || over.has(n.id) || asked(n)) keep.add(n.id);
  return { ...story, nodes: story.nodes.filter((n) => n.kind === 'note' || keep.has(n.id)) };
}

/** The story with as many stops as there is time for at this look's pace, and those that were asked for. */
export function paced(story: Project, slowness: number): Project {
  if (slowness < SLOW) return story;
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const over = talkedAt(story);
  const stops = story.camera.stops.flatMap((stop) => {
    const n = stop.target.kind === 'node' && !stop.asked ? at.get(stop.target.nodeId) : undefined;
    return n && n.kind !== 'note'
      ? [{ stop, kind: n.kind, free: !asked(n) && !over.has(n.id) }]
      : [];
  });
  const drop = new Set<(typeof stops)[number]>();
  const dropDownTo = (most: number, of: typeof stops) => {
    const free = of.filter((s) => s.free && !drop.has(s));
    const over = of.filter((s) => !drop.has(s)).length - most;
    for (const s of evenly(free, Math.min(Math.max(over, 0), free.length))) drop.add(s);
  };
  dropDownTo(
    SLOW_MOVIES,
    stops.filter((s) => s.kind === 'video'),
  );
  const movies = stops.filter((s) => s.kind === 'video' && !drop.has(s)).length;
  dropDownTo(
    SLOW_STOPS - movies,
    stops.filter((s) => s.kind === 'photo'),
  );
  if (!drop.size) return story;
  const gone = new Set([...drop].map((s) => s.stop));
  return {
    ...story,
    camera: { ...story.camera, stops: story.camera.stops.filter((s) => !gone.has(s)) },
  };
}

/** Written or spoken on, picked, or a movie whose scene somebody chose. */
function asked(n: Print): boolean {
  return Boolean(
    n.picked || n.back?.note?.trim() || n.back?.voiceAssetId || (n.kind === 'video' && n.videoPart),
  );
}

/** So many of these, from every part and all through its years, the sharpest of its neighbors each time. */
function spread(story: Project, prints: readonly Print[], room: number): Print[] {
  if (prints.length <= room) return [...prints];
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const piles = new Map<string, Print[]>();
  for (const n of prints) piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), n]);
  const parts = [...piles.values()];
  const day = (n: Print) => {
    const asset = assets.get(n.assetId);
    return (asset && takenAt(asset)) ?? '9999';
  };
  const sharp = (n: Print) => assets.get(n.assetId)?.look?.sharp ?? 0;
  const counts = parts.map(() => 0);
  const share = parts.map((p) => (1 / parts.length + p.length / prints.length) / 2);
  for (let given = 0; given < room; given++) {
    let next = -1;
    let behind = Number.NEGATIVE_INFINITY;
    for (const [i, p] of parts.entries()) {
      const by = (share[i] as number) * room - (counts[i] as number);
      if ((counts[i] as number) < p.length && by > behind) [next, behind] = [i, by];
    }
    counts[next] = (counts[next] as number) + 1;
  }
  return parts.flatMap((part, i) => {
    const count = counts[i] as number;
    const row = [...part].sort((a, b) =>
      day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : a.id < b.id ? -1 : 1,
    );
    return Array.from({ length: count }, (_, k) => {
      const near = row.slice(
        Math.floor((k * row.length) / count),
        Math.floor(((k + 1) * row.length) / count),
      );
      return near.reduce((best, n) => (sharp(n) > sharp(best) ? n : best));
    });
  });
}

/** This many of them, evenly through the row. */
function evenly<T>(row: readonly T[], count: number): T[] {
  return Array.from(
    { length: count },
    (_, k) => row[Math.floor(((k + 0.5) * row.length) / count)] as T,
  );
}
