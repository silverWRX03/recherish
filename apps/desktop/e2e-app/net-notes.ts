/**
 * What Edge itself wrote down of the internet (`RECHERISH_TEST_NET` in window.rs): every address it wanted something
 * from, every name it looked up and every connection it began.
 * https://www.chromium.org/developers/design-documents/network-stack/netlog/
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface Reached {
  /** Seconds since these notes began. */
  at: number;
  /** Which window's Edge it was. */
  who: string;
  how: 'wants' | 'looks up' | 'connects' | 'sends';
  to: string;
  /** More of the address, without what is asked behind the question mark: it can hold an ID. */
  what: string;
}

interface Note {
  type: number;
  time: string;
  params?: { url?: string; host?: string; address?: string; method?: string };
}

const HOW: Record<string, Reached['how']> = {
  URL_REQUEST_START_JOB: 'wants',
  HOST_RESOLVER_MANAGER_REQUEST: 'looks up',
  TCP_CONNECT_ATTEMPT: 'connects',
  // Not UDP_CONNECT: Edge does that to find out which way it would go, and nothing is sent.
  UDP_BYTES_SENT: 'sends',
};

/**
 * Our own page has names that end in "localhost", and a test looks in through 127.0.0.1. Neither leaves the PC. Nor
 * does a name for which Edge has been told that there is no such one: it looks up "~notfound" instead (`edge.rs`).
 */
const athome = (host: string) => /(^|\.)localhost$|^127\.|^::1$|^~notfound$|^$/i.test(host);

/** Waits until Edge has ended too, which can be a while after the app: it closes its notes last of all. */
export async function closed(folder: string): Promise<void> {
  const until = Date.now() + 60_000;
  const open = (name: string) => !/\]\s*\}\s*$/.test(readFileSync(join(folder, name), 'utf8'));
  while (readdirSync(folder).some(open) && Date.now() < until)
    await new Promise((r) => setTimeout(r, 250));
}

/** All that left the PC, or would have. A window that was ended by force has no end to its notes. */
export function notesIn(folder: string): Reached[] {
  return readdirSync(folder).flatMap((name) => notesOf(join(folder, name)));
}

function notesOf(path: string): Reached[] {
  const who = basename(path, '.json').replace(/-\d+-\d+$/, '');
  const [head = '', ...lines] = readFileSync(path, 'utf8').split('\n');
  const names = JSON.parse(`${head.replace(/,\s*$/, '')}}`).constants.logEventTypes;
  const kinds = new Map(Object.entries(HOW).map(([name, how]) => [names[name], how]));
  if (kinds.has(undefined)) throw new Error('Edge writes its notes in another way now');
  const reached: Reached[] = [];
  let began: number | undefined;
  for (const line of lines) {
    if (!line.startsWith('{')) continue;
    let note: Note;
    try {
      // The very last one closes the list behind it.
      note = JSON.parse(line.replace(/\]?,?\s*$/, ''));
    } catch {
      // The last one, cut off in the middle.
      continue;
    }
    began ??= Number(note.time);
    const how = kinds.get(note.type);
    const { url, host, address, method } = note.params ?? {};
    const said = url ?? host ?? address;
    if (!how || !said) continue;
    const { to, what } = split(said);
    if (athome(to)) continue;
    const at = Math.round((Number(note.time) - began) / 100) / 10;
    reached.push({ at, who, how, to, what: [method, what].filter(Boolean).join(' ') });
  }
  return reached;
}

/** `https://name:443/more?asked`, `https://name:443`, `name:443`, `1.2.3.4:443` or `[::1]:443`. */
function split(said: string): { to: string; what: string } {
  const [, scheme, rest = said] = /^([a-z][a-z\d+.-]*):\/\/(.*)$/i.exec(said) ?? [];
  // Its own pages, and what is in memory: nothing of that is ever asked of the net.
  if (scheme && !/^(https?|wss?|ftp)$/.test(scheme)) return { to: '', what: '' };
  if (!scheme && /^(data|blob|about):/.test(said)) return { to: '', what: '' };
  const [, six, name = '', more = ''] =
    /^(?:\[([^\]]+)\]|([^:/?#]+))(?::\d+)?([^?#]*)/.exec(rest) ?? [];
  return { to: six ?? name, what: more };
}
