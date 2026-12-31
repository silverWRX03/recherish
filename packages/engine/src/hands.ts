/**
 * Whose handwriting a note is in. Everybody who wrote in a box has a hand of their own, and the same one in every note
 * and every look. Which one it is comes from their name, so nobody has to be asked; where two names would have the same,
 * whoever wrote first keeps it, and somebody new never changes the hand of those before.
 */
import type { Back, Node } from '@recherish/schema';

/** So many different hands there are. With more people than that they come again, in another ink. */
export const HANDS = 7;

/** The same person, however they wrote it: "Mom", "mom " and "MOM". */
export const personOf = (author: string): string =>
  author.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Which number a name asks for first. Where this starts was looked for: Mom, Dad, Grandma and Grandpa each ask for
 * another one, and Grandma for the joined letters that were taught when she was at school.
 */
const FIRST = 213001;

function asksFor(person: string): number {
  let k = FIRST;
  for (const c of person) k = Math.imul(k ^ (c.codePointAt(0) as number), 16777619);
  return (((k >>> 0) ^ (k >>> 13)) >>> 0) % HANDS;
}

/** The number of each person's hand: from `HANDS` on it is one of the first ones in another ink. */
export type Hands = ReadonlyMap<string, number>;

export function handsOf(nodes: Iterable<{ kind: Node['kind']; back?: Back | undefined }>): Hands {
  const since = new Map<string, string>();
  for (const { back } of nodes) {
    const person = back?.note?.trim() && back.author ? personOf(back.author) : '';
    if (!person) continue;
    const at = back?.writtenAt ?? '9999';
    if (at < (since.get(person) ?? '~')) since.set(person, at);
  }
  const all = [...since].sort(([a, from], [b, on]) =>
    from < on ? -1 : from > on ? 1 : a < b ? -1 : 1,
  );
  const hands = new Map<string, number>();
  for (const [n, [person]] of all.entries()) {
    const round = Math.floor(n / HANDS) * HANDS;
    const taken = new Set([...hands.values()].filter((h) => h >= round));
    let hand = asksFor(person);
    while (taken.has(round + hand)) hand = (hand + 1) % HANDS;
    hands.set(person, round + hand);
  }
  return hands;
}

/** The number of whoever wrote this; undefined for the usual hand, where nobody said who it was. */
export const handOf = (back: Pick<Back, 'author'> | undefined, hands: Hands): number | undefined =>
  back?.author ? hands.get(personOf(back.author)) : undefined;
