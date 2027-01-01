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
  /**
   * Where each view lies on it, in dots: left, top, width and height; then its left and top in its own units; and how
   * many dots there are to a unit of this one, if that is another number.
   */
  views: [number, number, number, number, number, number, number?][];
  /** For one with many things on it: the first view of each, and how many it has. */
  names?: Record<string, [first: number, many: number]>;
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

/** The people of a crowd once they have got up, their arms one way or the other. */
export const risenOf = (crowd: string, doing: 'up' | 'wave'): string => `${crowd}-${doing}`;

/** What grows, and the same with white on it: whatever is drawn beside a line on grass is put on the blades. */
export const GRASS = 'materials/grass';
export const WHITE_GRASS = 'materials/grass-white';

/** Whether what draws here is white put on what grows. Stubble in the sun takes none: there words are dark. */
export const isSown = ({ real }: Favorite): boolean =>
  real?.ground.tile === GRASS && !real.ground.dyed;

/** The names of all that these favorites need, as they are dressed now. */
export function realNames(favorites: readonly Favorite[]): string[] {
  const names = new Set<string>();
  for (const fav of favorites) {
    const { real, pictures } = fav;
    if (!real) continue;
    const { ground, line, ball } = real;
    const lines = 'on' in line ? [line.on] : 'of' in line ? Object.values(line.of) : [line.shines];
    const white = isSown(fav) ? WHITE_GRASS : undefined;
    const bare = fav.ground.marks?.shapes.map((s) => s.tile) ?? [];
    for (const n of [ground.tile, white, ground.crowd, ...lines, ball, ...bare])
      if (n) names.add(n);
    if (ground.crowd) for (const d of ['up', 'wave'] as const) names.add(risenOf(ground.crowd, d));
    for (const { real: look } of Object.values(pictures)) {
      if (!look || look === 'nothing' || look === 'light') continue;
      names.add(look.picture);
      if (look.hair) names.add(look.hair);
      if (look.shade) names.add(shadeOf(look.picture));
    }
  }
  return [...new Set([...names].map((n) => sheetOf(n)[0]))].sort();
}

/** Which picture a name is on, and which of the things on that. */
function sheetOf(name: string): [sheet: string, one: string | undefined] {
  const [folder, sheet, one] = name.split('/');
  return [`${folder}/${sheet}`, one];
}

/** Those that are to be the real thing. */
const areReal = (plan: LinePlan | undefined): Favorite[] =>
  plan?.favorites.filter((f) => plan.madeOf?.[f.id] === 'real') ?? [];

const inReal = (plan: LinePlan | undefined): readonly string[] => realNames(areReal(plan));

/** What this one is drawn in: paper as long as, or wherever, a picture of the real thing is missing. */
export function madeNow(plan: LinePlan, fav: Favorite): MadeOf | undefined {
  const made = plan.madeOf?.[fav.id];
  return made === 'real' && !realNames([fav]).every((n) => ready.has(n)) ? undefined : made;
}

/** Those that are drawn as the real thing now. */
export const realNow = (plan: LinePlan): Favorite[] =>
  areReal(plan).filter((f) => madeNow(plan, f) === 'real');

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
        const { dots, views, names } = sheet;
        const [picture, mask] = await Promise.all([
          opened(sheet.picture),
          sheet.mask ? opened(sheet.mask) : undefined,
        ]);
        ready.set(name, {
          dots,
          views,
          picture,
          ...(names ? { names } : {}),
          ...(mask ? { mask } : {}),
        });
      } catch {
        // Told apart by `madeNow`.
      }
    }),
  );
}

export function realPicture(name: string): RealPicture {
  const [sheet, one] = sheetOf(name);
  const all = ready.get(sheet);
  if (!all) throw new Error(`${name} was not fetched`);
  if (!one) return all;
  const [first, many] = all.names?.[one] ?? [0, 0];
  return { ...all, views: all.views.slice(first, first + many) };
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
