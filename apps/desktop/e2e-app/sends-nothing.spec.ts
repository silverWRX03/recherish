/**
 * "Recherish sends nothing by itself" (docs/phases/phase-release.md, "Done when", number 7): an evening's work, and
 * the internet watched meanwhile in two ways. Edge writes down itself what it wants of the net (`net-notes.ts`), and
 * on GitHub's machine Windows is asked too, program by program (`watch-net.ps1`). What was found and what Edge is told
 * since: docs/measurements/sends-nothing.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { type HomePC, test } from './app.ts';
import { evening } from './evening.ts';
import { closed, notesIn, type Reached } from './net-notes.ts';

/** So many seconds it is left open at the end. Before a release, for longer (.github/workflows/evening.yml). */
const IDLE = Number(process.env.RECHERISH_IDLE ?? 0);
/** Edge is told none of what keeps it to itself (`edge.rs`). */
const LET_THROUGH = 'RECHERISH_TEST_LET_THROUGH';

test('an evening long nothing leaves the PC', async ({ pc }, info) => {
  test.setTimeout(600_000 + IDLE * 1000);
  const { edge, windows, programs } = await watched(() =>
    evening(pc, info, IDLE, (seconds, name) => console.log(`${seconds} s: ${name}`)),
  );
  expect(edge, 'what Edge wanted of the internet').toEqual([]);
  // If Edge can't be started our way, Tauri starts it, and nobody asks it to keep back what is in memory (`edge.rs`).
  const faults = join(pc.home, 'faults.txt');
  expect(existsSync(faults) ? readFileSync(faults, 'utf8') : '').not.toContain('our way');
  if (!process.env.CI) return;
  expect(windows, 'what Windows saw our programs do on the internet').toEqual([]);
  const ours = ['recherish.exe', 'msedgewebview2.exe', 'ffmpeg.exe'];
  expect(programs, 'Windows was watched').toEqual(expect.arrayContaining(ours));
});

test('if something did, both ways would tell, and it would get nowhere', async ({ pc }) => {
  test.setTimeout(120_000);
  const before = process.env[LET_THROUGH];
  try {
    // As if a page or a new Edge wanted something of a name, and of a number, that belong to nobody.
    delete process.env[LET_THROUGH];
    const walled = await watched(() => asks(pc));
    expect(walled.edge).toContain('main wants nobody.invalid');
    expect(walled.edge).toContain('main wants 192.0.2.1');
    expect(walled.edge.filter((one) => !one.includes(' wants '))).toEqual([]);
    expect(walled.windows).toEqual([]);

    process.env[LET_THROUGH] = '1';
    const open = await watched(() => asks(pc));
    expect(open.edge).toContain('main looks up nobody.invalid');
    expect(open.edge).toContain('main connects 192.0.2.1');
    if (process.env.CI)
      expect(open.windows).toContain('msedgewebview2.exe looks up nobody.invalid');
  } finally {
    if (before === undefined) delete process.env[LET_THROUGH];
    else process.env[LET_THROUGH] = before;
  }
});

async function asks(pc: HomePC): Promise<void> {
  const page = await pc.open();
  for (const nobody of ['https://nobody.invalid/', 'https://192.0.2.1/'])
    await page.goto(nobody, { timeout: 5000 }).catch(() => undefined);
  await pc.close();
}

/** Watches the internet both ways while `work` is done. Whoever reached for it is named, each address once. */
async function watched(work: () => Promise<void>) {
  // Not among the results: GitHub keeps those for anyone to fetch, and these tell a lot about a machine.
  const kept = mkdtempSync(join(tmpdir(), 'recherish-net-'));
  const notes = join(kept, 'edge');
  mkdirSync(notes);
  process.env.RECHERISH_TEST_NET = notes;
  try {
    watch('begin', kept);
    await work();
    await closed(notes);
    const { seen, programs } = watch('end', kept);
    const edge = notesIn(notes);
    const ours = seen.filter((one) => one.ours);
    console.log(`Edge: ${table(edge)}\nWindows: ${table(ours)}`);
    return { edge: named(edge), windows: named(ours), programs };
  } finally {
    delete process.env.RECHERISH_TEST_NET;
    rmSync(kept, { recursive: true, force: true, maxRetries: 9, retryDelay: 100 });
  }
}

type Seen = Omit<Reached, 'how' | 'what'> & { how: string; what?: string; ours?: boolean };

function watch(what: 'begin' | 'end', folder: string): { seen: Seen[]; programs: string[] } {
  if (!process.env.CI) return { seen: [], programs: [] };
  const script = join(import.meta.dirname, 'watch-net.ps1');
  const how = ['-NoProfile', '-File', script, '-What', what, '-Folder', folder];
  execFileSync('pwsh', how, { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
  if (what === 'begin') return { seen: [], programs: [] };
  return JSON.parse(readFileSync(join(folder, 'seen.json'), 'utf8'));
}

const named = (all: Seen[]) => [...new Set(all.map(({ who, how, to }) => `${who} ${how} ${to}`))];

/** Each address once, with how often and when. */
function table(all: Seen[]): string {
  const lines = new Map<string, number[]>();
  for (const { at, who, how, to, what = '' } of all) {
    const line = `${who} ${how} ${to} ${what}`.trim();
    lines.set(line, [...(lines.get(line) ?? []), at]);
  }
  const said = [...lines].map(([line, t]) => `\n  ${t.length} x ${line} (${t.join(', ')} s)`);
  return said.join('') || 'nothing';
}
