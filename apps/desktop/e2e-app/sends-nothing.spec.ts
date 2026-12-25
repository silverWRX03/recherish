/**
 * "Recherish sends nothing by itself" (docs/phases/phase-release.md, "Done when", number 7): an evening's work, and
 * the internet watched meanwhile in two ways. Edge writes down itself what it wants of the net (`net-notes.ts`), and
 * on GitHub's machine Windows is asked too, program by program (`watch-net.ps1`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { test } from './app.ts';
import { evening } from './evening.ts';
import { notesIn, type Reached } from './net-notes.ts';

/** So many seconds it is left open. Before a release, for longer (.github/workflows/store.yml). */
const IDLE = Number(process.env.RECHERISH_IDLE ?? 20);

test('an evening long nothing leaves the PC', async ({ pc }, info) => {
  test.setTimeout(600_000 + IDLE * 1000);
  // Not among the results: GitHub keeps those for anyone to fetch, and these tell a lot about a machine.
  const kept = mkdtempSync(join(tmpdir(), 'recherish-net-'));
  const notes = join(kept, 'edge');
  mkdirSync(notes);
  process.env.RECHERISH_TEST_NET = notes;
  watch('begin', kept);
  const began = Date.now();
  await evening(pc, info, IDLE, (name) =>
    console.log(`${((Date.now() - began) / 1000).toFixed(0)} s: ${name}`),
  );
  const { seen, programs } = watch('end', kept);
  const all = notesIn(notes);
  console.log(`What Edge says:\n${table(all)}`);
  console.log(`What Windows says of ours:\n${table(seen.filter((one) => one.ours))}`);
  console.log(`What Windows says of others:\n${table(seen.filter((one) => !one.ours))}`);
  console.log(programs.map((p) => `${p.exe} ${p.times}`).join(', '));
  if (!process.env.KEEP_NOTES) rmSync(kept, { recursive: true });
  expect(all).toEqual([]);
});

interface Seen extends Omit<Reached, 'how'> {
  ours: boolean;
  how: string;
}

function watch(what: 'begin' | 'end', folder: string) {
  const nothing: { seen: Seen[]; programs: { exe: string; times: number }[] } = {
    seen: [],
    programs: [],
  };
  if (!process.env.CI) return nothing;
  const script = join(import.meta.dirname, 'watch-net.ps1');
  const how = ['-NoProfile', '-File', script, '-What', what, '-Folder', folder];
  execFileSync('pwsh', how, { windowsHide: true, stdio: 'inherit' });
  if (what === 'begin') return nothing;
  return JSON.parse(readFileSync(join(folder, 'seen.json'), 'utf8')) as typeof nothing;
}

/** Each address once, with how often and when. */
function table(all: { at: number; who: string; how: string; to: string; what?: string }[]): string {
  const lines = new Map<string, number[]>();
  for (const { at, who, how, to, what = '' } of all) {
    const line = [who, how, to, what].join('  ').trim();
    lines.set(line, [...(lines.get(line) ?? []), at]);
  }
  return [...lines]
    .map(
      ([line, times]) =>
        `  ${times.length} x ${line}  (${times
          .map((t) => t.at)
          .join(', ')
          .slice(0, 60)} s)`,
    )
    .join('\n');
}
