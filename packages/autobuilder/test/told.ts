/** What must be true of every story, whoever it is about. Each check answers with what is wrong, in words. */
import { compile, moviePart, seekTo, storyOnly, type Timeline } from '@recherish/engine';
import { type Asset, type Node, type Project, parseProject, takenAt } from '@recherish/schema';
import { asked } from '../src/choose.ts';
import { ageAt } from '../src/dates.ts';
import { isLeftOut, LEFT_OUT, under } from '../src/index.ts';
import { belongs } from '../src/parts.ts';
import { TODAY } from './families.ts';

type Print = Exclude<Node, { kind: 'note' }>;

const printsOf = (p: Project) => p.nodes.filter((n): n is Print => n.kind !== 'note');
const partsOf = (p: Project) => [...p.chapters].sort((a, b) => a.order - b.order);
/** The prints the camera stops at, in order. */
export const heldIn = (p: Project) =>
  p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));

/** `byHand`: someone has moved prints about, so a part may hold what its dates wouldn't put there. */
export function faultsIn(p: Project, { byHand = false } = {}): string[] {
  return [...places(p), ...parts(p, byHand), ...stops(p, byHand)];
}

// ---- Every photo in its place ----------------------------------------------------------------------

function places(p: Project): string[] {
  const out: string[] = [];
  const read = parseProject(p);
  if (!read.ok) out.push(`not a box: ${read.problems.slice(0, 3).join('; ')}`);
  const lying = new Map<string, number>();
  for (const n of printsOf(p)) lying.set(n.assetId, (lying.get(n.assetId) ?? 0) + 1);
  for (const a of p.assets) {
    if (a.type === 'audio') continue;
    const many = lying.get(a.id) ?? 0;
    // A movie may have more, each with a scene somebody chose.
    const scenes = printsOf(p).filter((n) => n.kind === 'video' && n.assetId === a.id);
    const chosen = scenes.filter((n) => n.kind === 'video' && n.videoPart).length;
    if (many !== 1 && !(many > 1 && chosen >= many - 1)) out.push(`${a.id} lies in ${many} places`);
  }
  const chapterOf = new Map(p.chapters.map((c) => [c.groupId, c.id]));
  const at = new Map(p.nodes.map((n) => [n.id, n]));
  for (const n of printsOf(p)) {
    if (n.chapterId !== chapterOf.get(n.groupId))
      out.push(`${n.id} is in ${n.groupId} but told in ${n.chapterId}`);
    if (n.groupId === 'root') out.push(`${n.id} lies in no pile`);
    const top = at.get(under(n) ?? '');
    if (top && top.groupId !== n.groupId) out.push(`${n.id} is not with the one on top of it`);
  }
  return out;
}

// ---- The parts -------------------------------------------------------------------------------------

function parts(p: Project, byHand: boolean): string[] {
  const out: string[] = [];
  const { birthday, occasion, until } = p.meta;
  const told = partsOf(p);
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  if (told.length > 6 && !byHand) out.push(`${told.length} parts`);
  const seen = new Map<string, string>();
  for (const [i, c] of told.entries()) {
    const words = `${c.title} / ${c.subtitle ?? ''}`;
    const before = told[i - 1];
    if (c.order !== i) out.push(`the order has a hole at ${c.title}`);
    if (before?.startDate && c.startDate && c.startDate < before.startDate)
      out.push(`${c.title} comes after ${before.title}`);
    if (!byHand && before?.endDate && c.startDate && c.startDate < before.endDate)
      out.push(`${c.title} begins before ${before.title} is over`);
    if (!c.title.trim() || /undefined|NaN|Invalid|null|-\d/.test(words))
      out.push(`called “${words}”`);
    if (!c.named && seen.has(words)) out.push(`two parts called “${words}”`);
    seen.set(words, c.id);
    // Nobody is older than they are.
    const oldest = birthday ? ageAt(birthday, occasion === 'memorial' && until ? until : TODAY) : 0;
    const ages = /^Ages? (\d+)(?: to (\d+))?$/.exec(c.subtitle ?? '');
    if (ages && Number(ages[2] ?? ages[1]) > Math.max(oldest, 0))
      out.push(`${c.title}: ${c.subtitle}, at ${oldest}`);
    for (const y of c.named ? [] : (words.match(/\b\d{4}\b/g) ?? [])) {
      if (Number(y) > Number(TODAY.slice(0, 4))) out.push(`${words} is still to come`);
    }
  }
  if (byHand) return out;
  let strays = 0;
  for (const n of printsOf(p)) {
    const c = told.find((q) => q.groupId === n.groupId);
    const asset = assets.get(n.assetId) as Asset;
    const when = takenAt(asset);
    // "Some time in 2022" lies in the middle of its year, which says little about the day.
    if (under(n) || !c?.startDate || !when || asset.when) continue;
    // One or two stray dates in a trip or a party are told there, but aren't among its days.
    if (!belongs(c, when, p.meta) && (!c.id.startsWith('c-days-') || ++strays > 2))
      out.push(`${n.id} of ${when} is in ${c.id}`);
    const others = told.filter((q) => q !== c && belongs(q, when, p.meta));
    if (others.length) out.push(`${when} belongs in ${c.id} and in ${others[0]?.id}`);
  }
  return out;
}

// ---- Where the camera stops ------------------------------------------------------------------------

function stops(p: Project, byHand: boolean): string[] {
  const out: string[] = [];
  const at = new Map(p.nodes.map((n) => [n.id, n]));
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  const held = heldIn(p);
  if (new Set(held).size !== held.length) out.push('the camera stops at a photo twice');
  const inStory = new Set(p.chapters.map((c) => c.groupId));
  for (const id of held) {
    const n = at.get(id) as Print;
    if (!inStory.has(n.groupId) || isLeftOut(n) || n.groupId === LEFT_OUT)
      out.push(`${id} is out of the story`);
    if (under(n)) out.push(`${id} is shown, and lies under another`);
  }
  for (const n of printsOf(p)) {
    if (inStory.has(n.groupId) && !under(n) && asked(n) && !held.includes(n.id))
      out.push(`${n.id} was asked for`);
  }
  for (const v of p.voiceOvers ?? []) {
    if (v.nodeId && !held.includes(v.nodeId)) out.push(`${v.id} is said at a photo nobody sees`);
  }
  for (const s of p.camera.stops) {
    const n = s.target.kind === 'node' ? (at.get(s.target.nodeId) as Print) : undefined;
    if (s.holdSec < 3) out.push(`${s.id} is held for ${s.holdSec} s`);
    if (n?.picked && s.holdSec < 5) out.push(`${s.id} was to be shown longer`);
  }

  const full = partsOf(p).filter((c) =>
    printsOf(p).some((n) => n.groupId === c.groupId && !under(n)),
  );
  let last = -1;
  const counts = full.map(() => 0);
  let latest = Number.NEGATIVE_INFINITY;
  for (const s of p.camera.stops) {
    if (s.target.kind === 'group') {
      const { groupId } = s.target;
      const i = full.findIndex((c) => c.groupId === groupId);
      if (i !== last + 1) out.push(`${s.id} is told out of turn`);
      last = i;
      latest = Number.NEGATIVE_INFINITY;
    }
    if (s.target.kind !== 'node') continue;
    const n = at.get(s.target.nodeId) as Print;
    if (n.groupId !== full[last]?.groupId) out.push(`${s.id} is told in another part`);
    counts[last] = (counts[last] ?? 0) + 1;
    const when = Date.parse(takenAt(assets.get(n.assetId) as Asset) ?? '');
    if (when < latest) out.push(`${s.id} goes back in time`);
    if (!Number.isNaN(when)) latest = when;
  }
  if (last !== full.length - 1) out.push(`${full.length - 1 - last} parts are never told`);
  // One change by hand never shuffles the rest, even where that leaves the story less even.
  if (byHand) return out;

  const free = held.filter(
    (id) => !asked(at.get(id) as Node) && at.get(id)?.kind !== 'video',
  ).length;
  if (free > 61) out.push(`${free} stops nobody asked for`);
  // No part takes over, as long as the others have photos that could be shown instead.
  const top = counts.indexOf(Math.max(...counts));
  const most = Math.ceil(held.length * 0.45) + 1;
  const small = new Set(full.filter((_, i) => (counts[i] as number) < most).map((c) => c.groupId));
  const isFree = (n: Print) => n.kind === 'photo' && !asked(n) && !under(n);
  const spare = printsOf(p).some((n) => isFree(n) && small.has(n.groupId) && !held.includes(n.id));
  const willing = held.some(
    (id) => at.get(id)?.groupId === full[top]?.groupId && isFree(at.get(id) as Print),
  );
  if (full.length > 2 && spare && willing && (counts[top] as number) > most)
    out.push(`${full[top]?.title} has ${counts[top]} of ${held.length}`);
  return out;
}

// ---- What is seen ----------------------------------------------------------------------------------

export const played = (p: Project): Timeline => compile(storyOnly(p));

/** The picture's edge on the world, so that a jump is measured in pictures, not in world units. */
const FPS = 30;

export function faultsWatching(p: Project, tl: Timeline = played(p)): string[] {
  const out: string[] = [];
  if (!Number.isFinite(tl.duration) || tl.duration <= 0) return [`lasts ${tl.duration} s`];
  const moments = [
    0,
    tl.duration,
    ...tl.segments.flatMap((s) => [s.start, s.start + s.dur / 2, s.start + s.dur - 0.01]),
    ...Array.from({ length: 200 }, (_, i) => (i / 200) * tl.duration),
  ];
  const shown = new Map(moments.map((t) => [t, JSON.stringify(seekTo(tl, t))]));
  for (const t of [...moments].reverse()) {
    if (JSON.stringify(seekTo(tl, t)) !== shown.get(t))
      out.push(`another picture at ${t} s the second time`);
  }
  const numbers = (x: unknown): number[] =>
    typeof x === 'number'
      ? [x]
      : x && typeof x === 'object'
        ? Object.values(x).flatMap(numbers)
        : [];
  for (const t of moments) {
    const f = seekTo(tl, t);
    // Infinity is a real answer here and there: a ball that has yet to come to rest. NaN never is.
    if (
      numbers(f).some(Number.isNaN) ||
      !numbers(f.camera).every(Number.isFinite) ||
      f.camera.zoom <= 0
    )
      out.push(`no picture at ${t} s`);
  }
  // From one picture of the TV video to the next, wherever the camera sets off or lands.
  for (const s of tl.segments) {
    const [a, b] = [seekTo(tl, s.start - 0.5 / FPS).camera, seekTo(tl, s.start + 0.5 / FPS).camera];
    const across = (Math.hypot(a.x - b.x, a.y - b.y) * b.zoom) / tl.stage.width;
    const closer = Math.abs(Math.log(a.zoom / b.zoom));
    const turned = Math.abs(((a.rotationDeg - b.rotationDeg + 540) % 360) - 180);
    if (s.start > 0 && (across > 0.06 || closer > 0.09 || turned > 2))
      out.push(
        `jumps at ${s.start.toFixed(1)} s: ${across.toFixed(3)} across, ${closer.toFixed(3)} closer, ${turned.toFixed(1)}°`,
      );
  }
  // A home movie has the time its part takes.
  const at = new Map(p.nodes.map((n) => [n.id, n]));
  const assets = new Map(p.assets.map((a) => [a.id, a]));
  for (const s of tl.segments) {
    if (s.kind !== 'hold' || !s.nodeId) continue;
    const n = at.get(s.nodeId) as Print;
    if (s.dur < 2.8) out.push(`${s.nodeId} is held for ${s.dur} s`);
    if (n.kind === 'video') {
      const part = moviePart(n, assets.get(n.assetId));
      const w = tl.movies.find((m) => m.nodeId === n.id);
      if (!w || w.start < s.start - 1e-6 || w.end > s.start + s.dur + 1e-6)
        out.push(`${n.id} plays outside its hold`);
      if (s.dur < part.endSec - part.startSec - 1e-6) out.push(`${n.id} is cut short`);
    }
  }
  return out;
}

/** The stories longer or shorter than the plan promises (phase-2.5.md, "Done when" 2). */
export function minutes(p: Project, tl: Timeline = played(p)): number {
  return tl.duration / 60;
}
