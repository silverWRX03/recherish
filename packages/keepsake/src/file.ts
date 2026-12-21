/**
 * The keepsake as one file of data, inlined into the player page that the keepsake folder carries
 * (invariant 5: it plays from `file://`, with photos by relative path). It holds the keepsake
 * already laid out, so the folder plays exactly what Watch played, and only what the story shows:
 * no photo left out of the story, no note kept private, nothing that names the app (Decided #18).
 */
import type { Bounds } from '@recherish/engine';
import { type Asset, type Node, parseProject } from '@recherish/schema';
import { type Keepsake, loadTheme, type Word } from '@recherish/themes';
import { type Played, play } from './keepsake.ts';

export const FILE_FORMAT = 1;

export interface KeepsakeFile {
  format: typeof FILE_FORMAT;
  keepsake: {
    theme: Keepsake['theme'];
    project: Keepsake['project'];
    words: Word[];
    bounds: Bounds | null;
    stopChapters: [string, string][];
    spelled: boolean;
  };
}

/** Where the player page keeps its keepsake. */
export const DATA_ID = 'keepsake';

/**
 * The keepsake as data for the folder. `mediaFor` gives each photo's path in the folder, relative to
 * the player page and under `media/`, as in a box.
 */
export function toFile(keepsake: Keepsake, mediaFor: (asset: Asset) => string): KeepsakeFile {
  const project = keepsake.project;
  const shown = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])));
  const nodes = project.nodes.map((n): Node => {
    if (!n.back || n.back.inStory) return n;
    const { back: _private, ...rest } = n;
    return rest as Node;
  });
  const assets = project.assets
    .filter((a) => shown.has(a.id))
    .map((asset) => {
      // A photo's own file name and fingerprint stay on the PC that made the keepsake.
      const { originalName: _fileName, contentHash: _hash, ...a } = asset;
      return { ...a, path: mediaFor(asset) };
    });
  return {
    format: FILE_FORMAT,
    keepsake: {
      theme: keepsake.theme,
      project: { ...project, nodes, assets },
      words: keepsake.words,
      bounds: keepsake.bounds,
      stopChapters: [...keepsake.stopChapters],
      spelled: keepsake.spelled,
    },
  };
}

export type Opened = { ok: true; played: Played } | { ok: false; problem: string };

/** Reads a keepsake back, checking it the same way the app checks everything it reads. */
export function openFile(data: unknown): Opened {
  const file = data as Partial<KeepsakeFile> | null;
  const k = file?.keepsake;
  if (!file || file.format !== FILE_FORMAT || !k) {
    return { ok: false, problem: "This keepsake can't be opened." };
  }
  const theme = loadTheme(k.theme);
  if (!theme.ok) return { ok: false, problem: "This keepsake's look can't be used." };
  const project = parseProject(k.project);
  if (!project.ok) return { ok: false, problem: "This keepsake can't be opened." };
  const keepsake: Keepsake = {
    theme: theme.theme,
    project: project.project,
    words: k.words ?? [],
    bounds: k.bounds ?? null,
    stopChapters: new Map(k.stopChapters ?? []),
    spelled: Boolean(k.spelled),
  };
  return { ok: true, played: play(keepsake) };
}

/** The player page with a keepsake inside it, and the name of whom it is for as its title. */
export function fillPlayer(html: string, file: KeepsakeFile, title: string): string {
  // Inside a script element only `</script` and `<!--` could end it early: write every `<` escaped.
  const json = JSON.stringify(file).replaceAll('<', '\\u003c');
  const empty = `<script type="application/json" id="${DATA_ID}"></script>`;
  if (!html.includes(empty)) throw new Error('not a keepsake player page');
  const text = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return html
    .replace(empty, () => `<script type="application/json" id="${DATA_ID}">${json}</script>`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${text}</title>`);
}
