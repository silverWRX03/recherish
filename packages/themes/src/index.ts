import { talkedAt } from '@recherish/autobuilder';
import { storyOnly } from '@recherish/engine';
import type { Chapter, Dress, Occasion, Project } from '@recherish/schema';
import art from '../../../favorites/art/favorite.json' with { type: 'json' };
import baritone from '../../../favorites/baritone/favorite.json' with { type: 'json' };
import baseball from '../../../favorites/baseball/favorite.json' with { type: 'json' };
import basketball from '../../../favorites/basketball/favorite.json' with { type: 'json' };
import bassGuitar from '../../../favorites/bass-guitar/favorite.json' with { type: 'json' };
import bassoon from '../../../favorites/bassoon/favorite.json' with { type: 'json' };
import cello from '../../../favorites/cello/favorite.json' with { type: 'json' };
import cheer from '../../../favorites/cheer/favorite.json' with { type: 'json' };
import chess from '../../../favorites/chess/favorite.json' with { type: 'json' };
import clarinet from '../../../favorites/clarinet/favorite.json' with { type: 'json' };
import colorGuard from '../../../favorites/color-guard/favorite.json' with { type: 'json' };
import dance from '../../../favorites/dance/favorite.json' with { type: 'json' };
import debate from '../../../favorites/debate/favorite.json' with { type: 'json' };
import diving from '../../../favorites/diving/favorite.json' with { type: 'json' };
import doubleBass from '../../../favorites/double-bass/favorite.json' with { type: 'json' };
import drumKit from '../../../favorites/drum-kit/favorite.json' with { type: 'json' };
import electricGuitar from '../../../favorites/electric-guitar/favorite.json' with { type: 'json' };
import esports from '../../../favorites/esports/favorite.json' with { type: 'json' };
import farm from '../../../favorites/farm/favorite.json' with { type: 'json' };
import fieldHockey from '../../../favorites/field-hockey/favorite.json' with { type: 'json' };
import flagFootball from '../../../favorites/flag-football/favorite.json' with { type: 'json' };
import flute from '../../../favorites/flute/favorite.json' with { type: 'json' };
import football from '../../../favorites/football/favorite.json' with { type: 'json' };
import frenchHorn from '../../../favorites/french-horn/favorite.json' with { type: 'json' };
import golf from '../../../favorites/golf/favorite.json' with { type: 'json' };
import guitar from '../../../favorites/guitar/favorite.json' with { type: 'json' };
import gymnastics from '../../../favorites/gymnastics/favorite.json' with { type: 'json' };
import hockey from '../../../favorites/hockey/favorite.json' with { type: 'json' };
import horses from '../../../favorites/horses/favorite.json' with { type: 'json' };
import lacrosse from '../../../favorites/lacrosse/favorite.json' with { type: 'json' };
import marchingBand from '../../../favorites/marching-band/favorite.json' with { type: 'json' };
import marchingDrums from '../../../favorites/marching-drums/favorite.json' with { type: 'json' };
import mensGymnastics from '../../../favorites/mens-gymnastics/favorite.json' with { type: 'json' };
import oboe from '../../../favorites/oboe/favorite.json' with { type: 'json' };
import pencil from '../../../favorites/pencil/favorite.json' with { type: 'json' };
import piano from '../../../favorites/piano/favorite.json' with { type: 'json' };
import robotics from '../../../favorites/robotics/favorite.json' with { type: 'json' };
import running from '../../../favorites/running/favorite.json' with { type: 'json' };
import saxophone from '../../../favorites/saxophone/favorite.json' with { type: 'json' };
import singing from '../../../favorites/singing/favorite.json' with { type: 'json' };
import soccer from '../../../favorites/soccer/favorite.json' with { type: 'json' };
import softball from '../../../favorites/softball/favorite.json' with { type: 'json' };
import swimming from '../../../favorites/swimming/favorite.json' with { type: 'json' };
import tennis from '../../../favorites/tennis/favorite.json' with { type: 'json' };
import theatre from '../../../favorites/theatre/favorite.json' with { type: 'json' };
import track from '../../../favorites/track/favorite.json' with { type: 'json' };
import trombone from '../../../favorites/trombone/favorite.json' with { type: 'json' };
import trumpet from '../../../favorites/trumpet/favorite.json' with { type: 'json' };
import tuba from '../../../favorites/tuba/favorite.json' with { type: 'json' };
import viola from '../../../favorites/viola/favorite.json' with { type: 'json' };
import violin from '../../../favorites/violin/favorite.json' with { type: 'json' };
import volleyball from '../../../favorites/volleyball/favorite.json' with { type: 'json' };
import wrestling from '../../../favorites/wrestling/favorite.json' with { type: 'json' };
import streamer from '../../../themes/celebration/line.json' with { type: 'json' };
import celebration from '../../../themes/celebration/theme.json' with { type: 'json' };
import kitchenString from '../../../themes/family-table/line.json' with { type: 'json' };
import familyTable from '../../../themes/family-table/theme.json' with { type: 'json' };
import goldThread from '../../../themes/golden-hour/line.json' with { type: 'json' };
import goldenHour from '../../../themes/golden-hour/theme.json' with { type: 'json' };
import balloon from '../../../themes/party/line.json' with { type: 'json' };
import party from '../../../themes/party/theme.json' with { type: 'json' };
import marker from '../../../themes/postcards/line.json' with { type: 'json' };
import postcards from '../../../themes/postcards/theme.json' with { type: 'json' };
import ink from '../../../themes/remembrance/line.json' with { type: 'json' };
import remembrance from '../../../themes/remembrance/theme.json' with { type: 'json' };
import { dressed } from './dress.ts';
import { type Favorite, loadFavorite } from './favorite.ts';
import { loadTheme, type Theme } from './format.ts';
import { leftOver } from './layout.ts';
import { canBe, type MadeOf, madeFrom, ofALook } from './madeOf.ts';
import { canSpell } from './name.ts';
import { type FirstWords, itsOwn, openingWords, otherWords } from './opening.ts';
import { partsOf } from './parts.ts';
import { asked, inTime, minutesOf } from './shown.ts';

export { boxesTouch } from './boxes.ts';
export * from './burst.ts';
export * from './classYear.ts';
export {
  brushed,
  type Cloth,
  type Cut,
  type Figure as DollFigure,
  type Hangs,
  type Has,
  HEAD_AT,
  inOrder,
  looseOn,
  type Own,
  PEOPLE_CUT,
  PIECES,
  type Piece,
  pieceName,
  piecesOf,
  type Wears,
} from './doll.ts';
export * from './dress.ts';
export * from './favorite.ts';
export type { Flower } from './flowers.ts';
export * from './format.ts';
export * from './growing.ts';
export * from './hair.ts';
export { type Coat, HORSE_CUT, HORSE_PIECES, piecesOfHorse } from './horse.ts';
export * from './layout.ts';
export * from './lineLayout.ts';
export { MATERIALS_BESIDE_PAPER, type MadeOf, ofALook } from './madeOf.ts';
export * from './meeting.ts';
export * from './name.ts';
export * from './numerals.ts';
export { type FirstWords, inLines, ownWords } from './opening.ts';
export * from './script.ts';
export { asWatched } from './shown.ts';
export * from './songs.ts';
export * from './spelled.ts';
export * from './trip.ts';
export { turnedPath } from './turned.ts';

function builtIn(json: unknown): Theme {
  const loaded = loadTheme(json);
  if (!loaded.ok) throw new Error(loaded.problem);
  return loaded.theme;
}

/** The looks that come with the app, in the order the gear menu offers them. */
export const THEMES: readonly Theme[] = [
  builtIn(familyTable),
  builtIn(celebration),
  builtIn(party),
  builtIn(goldenHour),
  builtIn(postcards),
  builtIn(remembrance),
];

/**
 * The look a new box starts with: the first one made for its occasion, else the Family Table (which
 * suits every occasion). It can be changed any time from the gear menu.
 */
export function lookFor(occasion: Occasion): Theme {
  return (
    THEMES.find((t) => t.id !== 'family-table' && t.suits.includes(occasion)) ??
    (THEMES[0] as Theme)
  );
}

/** A box's look, by its id; the Family Table when the id is unknown. */
export function themeFor(themeId: string): Theme {
  return THEMES.find((t) => t.id === themeId) ?? (THEMES[0] as Theme);
}

/** The sheets that come with the app, as they lie on the page to pick from: in groups, those that are alike together. */
const SHEETS = {
  name: [pencil],
  sports: [
    soccer,
    basketball,
    baseball,
    softball,
    football,
    flagFootball,
    volleyball,
    lacrosse,
    fieldHockey,
    hockey,
    wrestling,
    tennis,
    golf,
    track,
    running,
    swimming,
    diving,
    mensGymnastics,
    gymnastics,
    cheer,
  ],
  music: [
    guitar,
    electricGuitar,
    bassGuitar,
    piano,
    drumKit,
    marchingDrums,
    singing,
    violin,
    viola,
    cello,
    doubleBass,
    flute,
    oboe,
    clarinet,
    bassoon,
    saxophone,
    trumpet,
    frenchHorn,
    trombone,
    baritone,
    tuba,
  ],
  stage: [dance, theatre, marchingBand, colorGuard],
  more: [esports, robotics, debate, chess, farm, horses, art],
};

/** Each as it was written, for the ones that build on another. */
const asWritten = new Map(
  Object.values(SHEETS)
    .flat()
    .map((sheet: { id: string }) => [sheet.id, sheet]),
);

function builtInFavorite(json: unknown): Favorite {
  const loaded = loadFavorite(json, (id) => asWritten.get(id));
  if (!loaded.ok) throw new Error(loaded.problem);
  return loaded.favorite;
}

/** One group on the page to pick from. The first has no words over it: that one is for anybody. */
export interface FavoriteGroup {
  id: string;
  name: string | undefined;
  favorites: readonly Favorite[];
}

export const FAVORITE_GROUPS: readonly FavoriteGroup[] = [
  { id: 'name', name: undefined, favorites: SHEETS.name.map(builtInFavorite) },
  { id: 'sports', name: 'Sports', favorites: SHEETS.sports.map(builtInFavorite) },
  { id: 'music', name: 'Music', favorites: SHEETS.music.map(builtInFavorite) },
  { id: 'stage', name: 'On stage', favorites: SHEETS.stage.map(builtInFavorite) },
  { id: 'more', name: 'More', favorites: SHEETS.more.map(builtInFavorite) },
];

/** What they love: every sheet that comes with the app, in the order they are offered. */
export const FAVORITES: readonly Favorite[] = FAVORITE_GROUPS.flatMap((g) => g.favorites);

/**
 * A look's own line, for when nobody has said what they love: a sheet like any favorite's, kept beside
 * the look in its folder. A look without one lays the keepsake out by itself.
 */
const LINES: Readonly<Record<string, Favorite>> = {
  celebration: builtInFavorite(streamer),
  'golden-hour': builtInFavorite(goldThread),
  party: builtInFavorite(balloon),
  postcards: builtInFavorite(marker),
};

/**
 * The same for the looks that lay a keepsake out by themselves. Once some part of the life has an activity of its own, all
 * of it is one line, and this is what the parts without one are drawn by, so that they stay the look's. Only then: with no
 * activity at all these looks are laid out as ever, and where one is chosen for the whole story there is no such part.
 */
const BESIDE: Readonly<Record<string, Favorite>> = {
  'family-table': builtInFavorite(kitchenString),
  remembrance: builtInFavorite(ink),
};

/**
 * The sheet whose ground, light and frames a look has when the photos themselves spell the name; none for
 * a look with a surface of its own for that.
 */
export function groundOf(theme: Theme): Favorite | undefined {
  return theme.world.surface === 'own' ? LINES[theme.id] : undefined;
}

/** Sheets already dressed, so asking twice for the same one gives the very same one. */
const wardrobe = new Map<string, Favorite>();

/** A favorite dressed as this family chose (Decided #26 and #27). */
export function wearing(sheet: Favorite, dress: Dress | undefined): Favorite {
  const key = JSON.stringify([
    sheet.id,
    sheet.version,
    dress?.skin,
    dress?.teams?.[sheet.id],
    dress?.figure,
    dress?.hair?.worn,
    dress?.hair?.color,
  ]);
  const had = wardrobe.get(key);
  if (had) return had;
  if (wardrobe.size > 60) wardrobe.clear();
  const made = dressed(sheet, dress);
  wardrobe.set(key, made);
  return made;
}

/**
 * What draws each part of the life: the part's own favorite, in the part's own colors if it has any, else the story's,
 * else the look's own line. Undefined when there is none of these, or when the photos themselves spell the name.
 */
export function favoritesOf(
  project: Project,
): ((chapter: Chapter) => Favorite | undefined) | undefined {
  const { dress } = project.theme;
  const byId = (id: string | undefined, colors?: Chapter['colors']) => {
    const sheet = FAVORITES.find((f) => f.id === id);
    if (!sheet || !colors) return sheet && wearing(sheet, dress);
    return wearing(sheet, { ...dress, teams: { ...dress?.teams, [sheet.id]: colors } });
  };
  const story = byId(project.theme.favoriteId);
  const { id } = themeFor(project.theme.themeId);
  const look = LINES[id];
  if (!story && !project.chapters.some((c) => byId(c.favoriteId))) {
    if (!look || (project.reveal.kind === 'name' && canSpell(project))) return undefined;
  }
  return (chapter) => byId(chapter.favoriteId, chapter.colors) ?? story ?? look ?? BESIDE[id];
}

/** The small sounds under the music: none on a quiet day, whatever the look is, and none in a look that is quiet. */
export const smallSoundsFit = (project: Project, theme: Theme): boolean =>
  theme.smallSounds && project.meta.occasion !== 'memorial';

/** Something in this story would be heard: a ball, a pencil, a brush, or a photo turned over for its words. */
export function hasSmallSounds(project: Project): boolean {
  if (!smallSoundsFit(project, themeFor(project.theme.themeId))) return false;
  if (project.nodes.some((n) => n.kind !== 'note' && n.back?.inStory && n.back.note?.trim()))
    return true;
  const favorite = favoritesOf(project);
  return Boolean(favorite && project.chapters.some((c) => favorite(c)?.heard));
}

/** What the keepsake opens with, and what else there is to pick; nothing where no line draws it. */
export interface Opening {
  /** The favorite's own words. */
  own: string;
  /** What somebody chose or wrote instead. */
  chosen?: string;
  others: FirstWords[];
}

export function openingOf(project: Project): Opening | undefined {
  const parts = partsOf(project);
  const first = parts.find((p) => p.prints.length)?.chapter ?? parts[0]?.chapter;
  const fav = favoritesOf(project)?.(first ?? ({} as Chapter));
  if (!fav) return undefined;
  const own = itsOwn(project, fav).join(' ');
  const now = openingWords(project, fav).join(' ');
  return { own, ...(now === own ? {} : { chosen: now }), others: otherWords(project, fav) };
}

/** One of the things they love: what it is made of now, and everything it can be made of, in the order it is offered. */
export interface Making {
  favorite: Favorite;
  now: 'paper' | MadeOf;
  choices: readonly ('paper' | MadeOf)[];
}

/**
 * What each thing they love is made of (Decided #43 and #48), in the order they come in the story, also where other parts
 * are left to the look: its own line is made of something already, and isn't among them. One that comes more than once is
 * there in the colors it has first.
 */
export function makingsOf(project: Project): readonly Making[] {
  const all = (drawnBy(project) ?? []).flatMap((f) => (f && !ofALook(f.id) ? [f] : []));
  const made = madeFrom(all, project.theme);
  const each = all.filter((f, i) => all.findIndex((q) => q.id === f.id) === i);
  return each.map((favorite) => ({
    favorite,
    now: made[favorite.id] ?? 'paper',
    choices: ['paper', ...canBe(favorite)],
  }));
}

/** The box's own words for one of them being made of something: with only one, it is said for the whole story. */
export function madeInstead(
  project: Project,
  id: string,
  made: 'paper' | MadeOf,
): Project['theme'] {
  const { madeOf, madeFor, ...theme } = project.theme;
  const { [id]: _was, ...others } = madeFor ?? {};
  const alone = makingsOf(project).length < 2;
  const whole = alone ? (made === 'paper' ? undefined : made) : madeOf;
  const own = alone || made === (madeOf ?? 'paper') ? others : { ...others, [id]: made };
  return {
    ...theme,
    ...(whole ? { madeOf: whole } : {}),
    ...(Object.keys(own).length ? { madeFor: own } : {}),
  };
}

/** Whoever draws each part of the life, or would draw the only one. */
function drawnBy(project: Project): (Favorite | undefined)[] | undefined {
  const of = favoritesOf(project);
  if (!of) return undefined;
  if (project.chapters.length) return project.chapters.map((c) => of(c));
  return [FAVORITES.find((f) => f.id === project.theme.favoriteId)];
}

/** The photos and movies that belong to the story and aren't in its keepsake: the box has more than it shows. */
export const notShown = (project: Project): ReadonlySet<string> =>
  leftOver(project, themeFor(project.theme.themeId));

/**
 * The photos and movies with a moment of their own in its look, in the order they come. Without those somebody has
 * chosen: written or spoken on, picked, or kept as they looked through them. Once all are kept, it is all of them again.
 */
export function toLookThrough(project: Project): string[] {
  const story = storyOnly(project);
  const over = talkedAt(story);
  const at = new Map(story.nodes.map((n) => [n.id, n]));
  const { stops } = inTime(story, themeFor(project.theme.themeId)).camera;
  const own = stops.flatMap((s) => {
    const n = s.target.kind === 'node' ? at.get(s.target.nodeId) : undefined;
    return n && n.kind !== 'note' && !asked(n) && !over.has(n.id) ? [n] : [];
  });
  const left = own.filter((n) => n.seen !== 'kept');
  return (left.length ? left : own).map((n) => n.id);
}

/** What has a moment of its own in its look. Of the movies only these play: of any other just a still is seen. */
export const withAMoment = (project: Project): ReadonlySet<string> =>
  new Set(
    inTime(storyOnly(project), themeFor(project.theme.themeId)).camera.stops.flatMap((s) =>
      s.target.kind === 'node' ? [s.target.nodeId] : [],
    ),
  );

/** About how many minutes its story takes. A guess, but soon there: nothing is laid out for it. */
export const lasts = (project: Project): number =>
  minutesOf(storyOnly(project), themeFor(project.theme.themeId));
