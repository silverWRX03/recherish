import type * as z from 'zod';
import { type Asset, type Occasion, Project } from './project.ts';

export * from './project.ts';

export const SCHEMA_VERSION = 1 as const;
export const DEFAULT_THEME = { themeId: 'family-table', themeVersion: '1' } as const;

export type ParseResult = { ok: true; project: Project } | { ok: false; problems: string[] };

/** Validates anything that claims to be a project. Every write goes through this (invariant 4). */
export function parseProject(input: unknown): ParseResult {
  const result = Project.safeParse(input);
  if (result.success) return { ok: true, project: result.data };
  return {
    ok: false,
    problems: result.error.issues.map((i) => `${i.path.join('.') || '(project)'}: ${i.message}`),
  };
}

/** Throws with every problem listed. For code paths where a bad project is a bug. */
export function assertProject(input: unknown): Project {
  const result = parseProject(input);
  if (!result.ok) throw new Error(`Invalid project:\n${result.problems.join('\n')}`);
  return result.project;
}

export interface NewBoxInput {
  projectId: string;
  seed: number;
  subjects: string[];
  occasion: Occasion;
  birthday?: string;
  /** The keepsake's look; the Family Table when not given. */
  theme?: { themeId: string; themeVersion: string };
  /** ISO time; passed in so creating a box stays deterministic in tests. */
  now: string;
}

/** An empty box: no photos yet, ready for the table. */
export function createProject(input: NewBoxInput): Project {
  const names = input.subjects.map((s) => s.trim()).filter(Boolean);
  const project = {
    schemaVersion: SCHEMA_VERSION,
    projectId: input.projectId,
    seed: input.seed >>> 0,
    meta: {
      title: titleFor(names),
      subjects: names,
      ...(input.birthday ? { birthday: input.birthday } : {}),
      occasion: input.occasion,
      createdAt: input.now,
      updatedAt: input.now,
    },
    theme: { ...(input.theme ?? DEFAULT_THEME) },
    reveal: { kind: 'none', at: 'opening' },
    partyMode: { idleReturnSeconds: 60, loop: true },
    assets: [],
    groups: [{ id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } }],
    chapters: [],
    nodes: [],
    camera: { stops: [], ending: 'open_horizon', endingSec: 12 },
  } satisfies z.input<typeof Project>;
  return assertProject(project);
}

/**
 * When a photo was taken or a movie filmed, if anything really says so. The file's own date doesn't:
 * for a scan, a photo sent through a chat or a converted tape it is the day the file was made, and a
 * baby photo would land in this year's chapter.
 */
export function takenAt(asset: Pick<Asset, 'capturedAt' | 'dateSource'>): string | undefined {
  return asset.dateSource === 'file_date' ? undefined : asset.capturedAt;
}

/**
 * A moment as the family's own clock showed it, with the offset beside it: `2008-12-31T20:00:00.000-06:00`.
 * Its first ten letters are the day it was for them, on any PC. In UTC that evening is already the
 * next day, and the next year.
 */
export function localTime(at: Date): string {
  const two = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  // Before the 1930s some places were seconds off the hour; an offset has no room for those.
  const ahead = -Math.round(at.getTimezoneOffset());
  const day = `${String(at.getFullYear()).padStart(4, '0')}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  const time = `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
  const ms = String(at.getMilliseconds()).padStart(3, '0');
  return `${day}T${time}.${ms}${ahead < 0 ? '-' : '+'}${two(ahead / 60)}:${two(ahead % 60)}`;
}

/** The day it is for the family: `2008-12-31`. */
export const localDay = (at: Date): string => localTime(at).slice(0, 10);

/** "For Emma", "For Mom and Dad", "For Ana, Ben and Cy". Never longer than a title may be. */
export function titleFor(names: string[]): string {
  if (names.length === 0) return 'Untitled';
  const all =
    names.length === 1
      ? `For ${names[0]}`
      : `For ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return all.length <= 120 ? all : `${all.slice(0, 119).trimEnd()}…`;
}
