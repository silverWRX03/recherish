/**
 * A date a person gave a photo: written on its back, or by keeping it in a folder called "Summer 1994".
 * The camera's own record is never touched; `takenAt` in the schema package says which of them counts.
 */
import { type Asset, type Project, takenAt } from '@recherish/schema';
import { buildStory } from './build.ts';
import { sendHome } from './moves.ts';
import { isLeftOut } from './piles.ts';
import { retell } from './retell.ts';
import { type Known, readFolder, readWhen } from './when.ts';

/** How this PC reads a date: what day it is, and whether the day comes before the month. */
export type Reading = Omit<Known, 'birthday'>;

/** As much as fits on the line. */
export const LONGEST_WHEN = 80;

/**
 * "When was this?" answered, or its answer rubbed out. The print stays where it lies: `toItsPlace` takes it
 * to where the date puts it, once nobody is holding it. Words with no date in them are kept all the same.
 */
export function writeWhen(
  project: Project,
  assetId: string,
  written: string,
  reading: Reading,
): Project {
  const asset = project.assets.find((a) => a.id === assetId);
  const words = written
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LONGEST_WHEN)
    .replace(/\p{Surrogate}/gu, '')
    .trim();
  if (!asset || words === (asset.when?.words ?? '')) return project;
  const dated = says(asset, words, project.meta.birthday, reading);
  const next = {
    ...project,
    assets: project.assets.map((a) => (a === asset ? dated : a)),
  };
  return takenAt(dated) === takenAt(asset) ? next : retell(next);
}

/**
 * The print goes to the part of the story its date belongs to. One that was put somewhere by hand stays
 * there, until a date is written that says otherwise: whatever a person said last counts.
 */
export function toItsPlace(project: Project, id: string): Project {
  const node = project.nodes.find((n) => n.id === id);
  // The date is the movie's: its other scenes go along.
  const others = project.nodes.flatMap((n) =>
    node?.kind === 'video' && n.kind === 'video' && n.assetId === node.assetId && n !== node
      ? [n.id]
      : [],
  );
  return [id, ...others].reduce(oneToItsPlace, project);
}

function oneToItsPlace(project: Project, id: string): Project {
  const node = project.nodes.find((n) => n.id === id);
  if (!node || node.kind === 'note' || isLeftOut(node)) return project;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  if (node.pinned && !assets.get(node.assetId)?.when?.days) return project;
  if (project.chapters.some((c) => c.startDate)) return sendHome(project, node);
  // No part has a date: they are only the order of the files' names, and there is no place to go to. Once
  // every photo has its date, the story is laid out by them.
  const all = project.nodes.every((n) => {
    const asset = n.kind === 'note' || isLeftOut(n) ? undefined : assets.get(n.assetId);
    return !asset || takenAt(asset) !== undefined;
  });
  return all ? buildStory(project) : project;
}

/** "Age 5" is another day when the birthday on the lid is another: every back is read again. */
export function readAgain(
  project: Project,
  birthday: string | undefined,
  reading: Reading,
): Project {
  if (project.meta.birthday === birthday || !project.assets.some((a) => a.when?.words)) {
    return project;
  }
  return {
    ...project,
    assets: project.assets.map((a) =>
      a.when?.words ? says(a, a.when.words, birthday, reading) : a,
    ),
  };
}

/** Photos with no date of their own, dated by the folder they were kept in. */
export function byFolder(
  came: readonly { asset: Asset; folder?: string; fileYear?: number }[],
  today: string,
): Asset[] {
  return came.map(({ asset, folder, fileYear }) => {
    if (!folder || asset.when || takenAt(asset)) return asset;
    const days = readFolder(folder, { today, fileYear });
    return days ? { ...asset, when: { days } } : asset;
  });
}

function says(asset: Asset, words: string, birthday: string | undefined, reading: Reading): Asset {
  const { when: _was, ...rest } = asset;
  const days = words ? readWhen(words, { ...reading, birthday }) : undefined;
  return words ? { ...rest, when: { words, ...(days ? { days } : {}) } } : rest;
}
