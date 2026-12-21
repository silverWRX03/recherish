/**
 * Boxes live in the browser's private file area (OPFS) during Phase 1:
 *
 *   boxes/<projectId>/project.json            precious: the box itself
 *   boxes/<projectId>/media/originals/<file>  precious: copied-in originals (Decided #10)
 *   cache/<projectId>/<assetId>-<size>.jpg    rebuildable: thumbnails (S2)
 *
 * In Phase 2 the same layout moves to a real folder on disk.
 */
import { type Project, parseProject } from '@recherish/schema';

export interface BoxSummary {
  id: string;
  title: string;
  subjects: string[];
  updatedAt: string;
  photoCount: number;
  coverAssetId: string | undefined;
}

let rootPromise: Promise<FileSystemDirectoryHandle> | null = null;
function root(): Promise<FileSystemDirectoryHandle> {
  rootPromise ??= navigator.storage.getDirectory();
  return rootPromise;
}

async function dir(path: string[], create = true): Promise<FileSystemDirectoryHandle> {
  let d = await root();
  for (const part of path) d = await d.getDirectoryHandle(part, { create });
  return d;
}

/** Writes a whole file and swaps it in only when complete, so nothing ever sees half a file (S7). */
async function writeFile(d: FileSystemDirectoryHandle, name: string, data: Blob | string) {
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

async function readFile(d: FileSystemDirectoryHandle, name: string): Promise<File> {
  const fh = await d.getFileHandle(name);
  return fh.getFile();
}

// Saves happen one at a time, and the list of boxes waits for them, so it never reads half a save.
let saving: Promise<unknown> = Promise.resolve();

export async function listBoxes(): Promise<BoxSummary[]> {
  await saving.catch(() => undefined);
  const boxes = await dir(['boxes']);
  const out: BoxSummary[] = [];
  for await (const [name, handle] of boxes.entries()) {
    if (handle.kind !== 'directory') continue;
    try {
      const p = await loadBox(name);
      const cover = p.nodes.find((n) => n.kind === 'photo');
      out.push({
        id: p.projectId,
        title: p.meta.title,
        subjects: p.meta.subjects,
        updatedAt: p.meta.updatedAt,
        photoCount: p.assets.filter((a) => a.type === 'image').length,
        coverAssetId: cover && cover.kind === 'photo' ? cover.assetId : undefined,
      });
    } catch (err) {
      console.warn(`box ${name} could not be read`, err);
    }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadBox(id: string): Promise<Project> {
  const box = await dir(['boxes', id], false);
  const text = await (await readFile(box, 'project.json')).text();
  const result = parseProject(JSON.parse(text));
  if (!result.ok) throw new Error(`box ${id} is not valid:\n${result.problems.join('\n')}`);
  return result.project;
}

/** Every save is validated first (invariant 4). A project that fails is never written. */
export function saveBox(project: Project): Promise<void> {
  const next = saving.catch(() => undefined).then(() => writeBox(project));
  saving = next;
  return next;
}

async function writeBox(project: Project): Promise<void> {
  const stamped = { ...project, meta: { ...project.meta, updatedAt: new Date().toISOString() } };
  const result = parseProject(stamped);
  if (!result.ok) {
    console.error('Not saved: the project failed validation', result.problems);
    throw new Error('invalid project');
  }
  const box = await dir(['boxes', project.projectId]);
  await writeFile(box, 'project.json', `${JSON.stringify(result.project, null, 2)}\n`);
}

export async function putOriginal(boxId: string, fileName: string, data: Blob): Promise<void> {
  await writeFile(await dir(['boxes', boxId, 'media', 'originals']), fileName, data);
}

export async function getOriginal(boxId: string, fileName: string): Promise<File> {
  return readFile(await dir(['boxes', boxId, 'media', 'originals'], false), fileName);
}

export async function putThumb(boxId: string, name: string, data: Blob): Promise<void> {
  await writeFile(await dir(['cache', boxId]), name, data);
}

export async function getThumb(boxId: string, name: string): Promise<File | null> {
  try {
    return await readFile(await dir(['cache', boxId], false), name);
  } catch {
    return null;
  }
}

/** Asks the browser to keep boxes even when space runs low. */
export async function keepSafe(): Promise<void> {
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not available; the browser decides.
  }
}
