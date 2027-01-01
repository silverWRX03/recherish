/**
 * Voices over the show, as the story changes under them (Phase 3g). Each begins at a print, and that one always has
 * its moment in the story. When it is left out, the voice goes to the one before it, and from the very first one to the
 * one that is first now: a photo comes and goes, and what somebody said stays. Never to the opening, which was nothing
 * they spoke about.
 */
import type { Project, Stop, VoiceOver } from '@recherish/schema';

/** The prints somebody begins to talk at. */
export function talkedAt({ voiceOvers }: Project): ReadonlySet<string> {
  return new Set(voiceOvers?.flatMap((v) => v.nodeId ?? []));
}

/** Later than any story stays at a print: as late as can be before the next one. */
const LATE_SEC = 600;

/** The voices, now that the story stops at `now` and no longer at `was`. */
export function goneAlong(
  voices: readonly VoiceOver[],
  was: readonly Stop[],
  now: readonly Stop[],
): VoiceOver[] {
  const printsOf = (stops: readonly Stop[]) =>
    stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
  const before = printsOf(was);
  const after = printsOf(now);
  const told = new Set(after);
  return voices.map((v): VoiceOver => {
    const at = v.nodeId === undefined || told.has(v.nodeId) ? -1 : before.indexOf(v.nodeId);
    if (at < 0) return v;
    const { nodeId: _gone, ...rest } = v;
    const last = before.slice(0, at).findLast((id) => told.has(id));
    if (last !== undefined) return { ...rest, nodeId: last, afterSec: LATE_SEC };
    const [first] = after;
    return { ...rest, ...(first === undefined ? {} : { nodeId: first }), afterSec: 0 };
  });
}

/** The voices, when one print takes the place of another. */
export function changedOver(project: Project, was: string, now: string): Project {
  const { voiceOvers } = project;
  if (!voiceOvers) return project;
  return {
    ...project,
    voiceOvers: voiceOvers.map((v) => (v.nodeId === was ? { ...v, nodeId: now } : v)),
  };
}
