/**
 * The finished pictures a keepsake in Real is put together from (`docs/phases/phase-real.md`, made by `scripts/real/`).
 * They lie beside the app, and inside the page of a saved keepsake, which has only its own. So whoever shows a
 * keepsake says once where they are, and they are fetched before anything of it is drawn: from then on what is seen
 * depends on the moment alone (invariant 1).
 */
import type { Favorite, LinePlan, MadeOf } from '@recherish/themes';

/** One picture with every view of something on it. */
export interface RealSheet {
  /** How many dots there are to each of its own units. */
  dots: number;
  /** Where each view lies on it, in dots: left, top, width and height; then its left and top in its own units. */
  views: [number, number, number, number, number, number][];
  /** Where it is found. */
  picture: string;
  /** Another one, for where somebody's own colors are on it. */
  mask?: string;
}

export interface RealPicture extends Omit<RealSheet, 'picture' | 'mask'> {
  picture: HTMLImageElement;
  mask?: HTMLImageElement;
}

export type RealFrom = (name: string) => RealSheet | undefined;

let from: RealFrom = () => undefined;
const ready = new Map<string, RealPicture>();

/** Says where the pictures are. */
export function realFrom(source: RealFrom): void {
  from = source;
}

/** The shadow of something that leaves the ground. */
export const shadeOf = (name: string): string => `${name}-shade`;

/** The names of all that these favorites need, as they are dressed now. */
export function realNames(favorites: readonly Favorite[]): string[] {
  const names = new Set<string>();
  for (const { real, pictures } of favorites) {
    if (!real) continue;
    const { ground, line, ball } = real;
    for (const n of [ground.tile, ground.crowd, 'on' in line ? line.on : line.shines, ball])
      if (n) names.add(n);
    for (const { real: look } of Object.values(pictures)) {
      if (!look || look === 'nothing') continue;
      names.add(look.picture);
      if (look.hair) names.add(look.hair);
      if (look.shade) names.add(shadeOf(look.picture));
    }
  }
  return [...names].sort();
}

const inReal = (plan: LinePlan | undefined): readonly string[] =>
  plan?.madeOf === 'real' ? realNames(plan.favorites) : [];

/** Whether something still has to be fetched before this can be drawn. */
export const waitsForReal = (plan: LinePlan | undefined): boolean =>
  inReal(plan).some((n) => !ready.has(n));

/** What it is drawn in: paper as long as, or wherever, a picture of the real thing is missing. */
export const madeNow = (plan: LinePlan): MadeOf | undefined =>
  waitsForReal(plan) ? undefined : plan.madeOf;

/** A short address for a picture that is written out in full. */
export function shortly(address: string): string {
  if (!address.startsWith('data:')) return address;
  const [kind, all] = address.split(',') as [string, string];
  const dots = Uint8Array.from(atob(all), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([dots], { type: kind.slice(5, kind.indexOf(';')) }));
}

async function opened(address: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = shortly(address);
  await image.decode();
  return image;
}

/** Fetches what it needs. One that can't be found is no reason to show nothing: it is drawn in paper then. */
export async function fetchReal(plan: LinePlan | undefined): Promise<void> {
  await Promise.all(
    inReal(plan).map(async (name) => {
      const sheet = ready.has(name) ? undefined : from(name);
      if (!sheet) return;
      try {
        const { dots, views } = sheet;
        const [picture, mask] = await Promise.all([
          opened(sheet.picture),
          sheet.mask ? opened(sheet.mask) : undefined,
        ]);
        ready.set(name, { dots, views, picture, ...(mask ? { mask } : {}) });
      } catch {
        // Told apart by `madeNow`.
      }
    }),
  );
}

export function realPicture(name: string): RealPicture {
  const one = ready.get(name);
  if (!one) throw new Error(`${name} was not fetched`);
  return one;
}

/** What a saved keepsake takes along: a page in a folder may not look into a picture that lies beside it. */
export async function realInside(
  plan: LinePlan | undefined,
): Promise<Record<string, RealSheet> | undefined> {
  const names = inReal(plan);
  if (!names.length) return undefined;
  const inside = async (address: string): Promise<string> => {
    const got = await fetch(address);
    if (!got.ok) throw new Error(`${got.status} for a picture`);
    const all = await got.blob();
    return new Promise((done, fail) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result as string);
      reader.onerror = () => fail(reader.error);
      reader.readAsDataURL(all);
    });
  };
  const sheets = await Promise.all(
    names.flatMap((name) => {
      const sheet = from(name);
      if (!sheet) return [];
      const { picture, mask, ...rest } = sheet;
      return (async () => {
        const [own, where] = await Promise.all([inside(picture), mask ? inside(mask) : undefined]);
        return [name, { ...rest, picture: own, ...(where ? { mask: where } : {}) }] as const;
      })();
    }),
  );
  return Object.fromEntries(sheets);
}
