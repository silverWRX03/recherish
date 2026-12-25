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
import { notesIn } from './net-notes.ts';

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
  const seen = watch('end', kept);
  console.log(table(notesIn(notes)));
  console.log(seen);
  const all = notesIn(notes);
  if (!process.env.KEEP_NOTES) rmSync(kept, { recursive: true });
  expect(all).toEqual([]);
});

function watch(what: 'begin' | 'end', folder: string): string {
  if (!process.env.CI) return '';
  const script = join(import.meta.dirname, 'watch-net.ps1');
  const how = ['-NoProfile', '-File', script, '-What', what, '-Folder', folder];
  execFileSync('pwsh', how, { windowsHide: true, stdio: 'inherit' });
  return what === 'end' ? readFileSync(join(folder, 'seen.json'), 'utf8') : '';
}

const table = (all: object[]) => all.map((one) => Object.values(one).join('  ')).join('\n');
