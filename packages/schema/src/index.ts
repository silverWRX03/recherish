import type * as z from 'zod';
import { type Occasion, Project } from './project.ts';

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

/** "For Emma", "For Mom and Dad", "For Ana, Ben and Cy". */
export function titleFor(names: string[]): string {
  if (names.length === 0) return 'Untitled';
  if (names.length === 1) return `For ${names[0]}`;
  return `For ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
