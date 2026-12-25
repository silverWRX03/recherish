/**
 * What goes wrong in the page. The console hears of it as it is; the app's small diary (`src-tauri/src/diary.rs`) only
 * what broke, in words of ours, which kind of error it was, and where in our own scripts. What an error says of itself
 * never leaves the page: it may quote the very words it stumbled over.
 */
import { invoke, isTauri } from '@tauri-apps/api/core';
// What each of these is called in the diary. The app has the same list, and takes nothing that isn't in it.
import type phrases from './faults.json';
import { KeepError } from './keeper.ts';

export type Fault = keyof typeof phrases;

/** Script, line and column. */
type Place = [script: string, line: number, column: number];

/** What the app is told. It looks all of it up in lists of its own (`src-tauri/src/page_faults.rs`). */
export interface Told {
  what: Fault;
  kind: string | null;
  trouble: string | null;
  at: Place[];
}

/** From where it broke outwards: the first few say enough. */
const PLACES = 5;
/** So often each is told until the app is opened again. The diary counts them, and nobody needs more. */
const TIMES = 200;
const told = new Map<Fault, number>();

/** Something of ours went wrong. */
export function fault(what: Fault, err: unknown): void {
  console.error(err);
  tell(what, err);
}

/** Hears of whatever nobody has caught. The console does by itself. */
export function hearFaults(): void {
  window.addEventListener('error', (e) => {
    // Edge puts off telling of a size until its next picture, and calls that an error.
    if (!e.error && e.message.startsWith('ResizeObserver')) return;
    const at = placesIn(`    at ${e.filename}:${e.lineno}:${e.colno}`);
    tell('uncaught', e.error, at);
  });
  window.addEventListener('unhandledrejection', (e) => tell('rejected', e.reason));
}

function tell(what: Fault, err: unknown, otherwise: Place[] = []): void {
  if (!isTauri()) return;
  // Whoever stopped it knows.
  if (troubleIn(err) === 'stopped') return;
  const times = told.get(what) ?? 0;
  if (times >= TIMES) return;
  told.set(what, times + 1);
  const fault = toTell(what, err);
  if (!fault.at.length) fault.at = otherwise;
  // That it can't be written down is no fault to tell of.
  void invoke('note_fault', { fault }).catch(() => undefined);
}

export function toTell(what: Fault, err: unknown): Told {
  const name = err instanceof KeepError ? 'KeepError' : err instanceof Error ? err.name : null;
  const at = err instanceof Error ? placesIn(err.stack ?? '') : [];
  return { what, kind: name, trouble: troubleIn(err), at };
}

/** Why the app couldn't do it, from its answer or from what `onPC.ts` made of that. */
function troubleIn(err: unknown): string | null {
  const { kind } = (err ?? {}) as { kind?: unknown };
  return typeof kind === 'string' ? kind : null;
}

/** Where in our scripts, from the lines of a stack that say so. The first says what the error says, and is left out. */
function placesIn(stack: string): Place[] {
  const lines = stack.matchAll(/^ {4}at .*\/assets\/([\w-]+\.js):(\d+):(\d+)\)?$/gm);
  const places = Array.from(lines, ([, script = '', line, column]): Place => {
    return [script, Number(line), Number(column)];
  });
  return places.slice(0, PLACES);
}
