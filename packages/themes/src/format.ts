/**
 * Theme format v0: what a theme decides for the keepsake (Phase 1b, `docs/phases/phase-1b.md`).
 *
 * A theme is data only, never code (TH4). It picks a world and a layout from the built-in library and
 * tunes them; new kinds of world, layout and effect arrive with app updates. Built-in themes live in
 * `themes/<id>/theme.json`, in exactly the format people will use for their own.
 */
import { MOVIE_PART_SEC } from '@recherish/engine';
import { Occasion } from '@recherish/schema';
import * as z from 'zod';

export const THEME_FORMAT = 0;

const ThemeId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'use lowercase letters, numbers and dashes');

/** The surface the keepsake lives on, its light, and how the camera sees it. */
export const ThemeWorld = z.strictObject({
  /**
   * The family table's wood, one big sheet of hand-made paper, or the look's `own`: the ground of its line
   * (`line.json`), with its light and its frames, also when the photos themselves spell the name.
   */
  surface: z.enum(['wood', 'paper', 'own']),
  /** How far the camera leans back from straight down when far away, in degrees. */
  lean: z.number().min(0).max(40),
  /** How strong the unseen speckle is that keeps soft light from showing in stripes (1 for the table). */
  grain: z.number().min(0).max(1.5),
  /** Paper confetti lying on the surface, under the photos. */
  confetti: z.boolean(),
  /**
   * The light over it. `clear` is the surface's own: window light on the wood, a bright high window
   * over the paper. `soft` is low, gentle light from one side: the edges fall into warm shade, the
   * inks look quieter, and at the end the light goes down, as it does in the evening. Added after
   * the first themes, so it can be left out. `window` is the evening sun through a window, which
   * moves as the story goes; `bright` is hard light from high up.
   */
  light: z.enum(['clear', 'soft', 'window', 'bright']).default('clear'),
  /** The light of a window crosses it while the story is told, from morning to evening, and then a candle is lit. */
  daylight: z.boolean().default(false),
  /** Pressed flowers beside the name and the titles that are lettered on it. */
  flowers: z.boolean().default(false),
});

/** Chapters as piles on a table, each with its card on the left. */
export const PilesLayout = z.strictObject({
  kind: z.literal('piles'),
  /** How loosely prints lie: 0 in neat rows, 1 thrown down. */
  looseness: z.number().min(0).max(1),
  /** The most a print is turned, either way, in degrees. */
  tiltDeg: z.number().min(0).max(12),
});

/**
 * Chapters as spreads on one big page: the title at the start, then the photos left to right in
 * the order they were taken, the picked-out ones bigger.
 */
export const SpreadsLayout = z.strictObject({
  kind: z.literal('spreads'),
  /** Rows of prints in a spread, at most. */
  rows: z.number().int().min(2).max(6),
  /** How much bigger a picked-out print is: a photo with words on its back, or a birthday. */
  pickedScale: z.number().min(1).max(2.6),
  /** The most a print is turned, either way, in degrees. */
  tiltDeg: z.number().min(0).max(8),
});

export const ThemeLayout = z.discriminatedUnion('kind', [PilesLayout, SpreadsLayout]);

const Motion = z
  .strictObject({
    /** Holds, times this. Never short: a face needs time to be recognized. */
    hold: z.number().min(0.8).max(2),
    /** Flights between views, times this. The sideways speed cap (T7) still holds. */
    flight: z.number().min(0.6).max(2),
    /**
     * From photo to photo inside a part: the camera glides across, `zoom`s out and in again, or
     * `cut`s, one change on a beat. From part to part it always flies.
     */
    between: z.enum(['glide', 'zoom', 'cut']).default('glide'),
    /** Seconds from beat to beat where no song gives one, for the photos to come on. */
    beat: z.number().min(0.3).max(2).optional(),
    /**
     * What happens as each chapter begins: nothing, a throw of confetti, the sun straight into the
     * lens, a stamp with the date, or the line racing on.
     */
    chapterTurn: z.enum(['none', 'confetti', 'sun', 'stamp', 'race']),
    /**
     * How it ends. `story` is the ending the box's occasion gives: the camera drifting on into the
     * open horizon after a graduation, or settling back over everything after a memorial. `settle`
     * always settles back over the whole keepsake, for a look that ends calmly whatever the
     * occasion. Added after the first themes, so it can be left out. The others settle back too:
     * `dusk` as the sun goes, `lights-down` onto the name alone, `whole` over all of it, in full light.
     */
    ending: z.enum(['story', 'settle', 'dusk', 'lights-down', 'whole']).default('story'),
    /**
     * How long a home movie plays when nobody has picked its part, in seconds. The camera holds on
     * the movie that long, and never less than on a photo. Added after the first themes, so it can
     * be left out.
     */
    moviePart: z.number().min(3).max(30).default(MOVIE_PART_SEC),
  })
  .superRefine((m, ctx) => {
    if (m.between === 'cut' && m.beat === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'say how many seconds a beat lasts, for the cuts to fall on',
        path: ['beat'],
      });
    }
  });

export const ThemeFile = z.strictObject({
  format: z.literal(THEME_FORMAT),
  id: ThemeId,
  /** What the parent sees in the gear menu: one or two plain words. */
  name: z.string().min(1).max(24),
  version: z.string().regex(/^\d+(\.\d+){0,2}$/, 'use a version such as 1 or 1.2'),
  description: z.string().max(240),
  /** The occasions this look is made for. */
  suits: z.array(Occasion).max(12),
  /** Every theme states its license and credits; they never show in a keepsake (Decided #18). */
  license: z.strictObject({
    name: z.string().min(1).max(40),
    credits: z.array(z.string().max(200)).max(50),
  }),
  world: ThemeWorld,
  layout: ThemeLayout,
  prints: z.strictObject({
    /** Little paper pockets holding each print to the page. */
    corners: z.enum(['none', 'black', 'white', 'gold']),
  }),
  titles: z.strictObject({
    /** Chapter titles on a card among the prints, or lettered large on the surface. */
    style: z.enum(['card', 'lettered']),
  }),
  opening: z.strictObject({
    /** The name lettered large over the keepsake, when it isn't made of photos. */
    name: z.boolean(),
    /** The years the story spans, lettered under the name. */
    years: z.boolean(),
  }),
  motion: Motion,
  /**
   * Whether the small sounds may be heard in it: a ball that comes down, a pencil on paper, a page. Added after the
   * first themes, so it can be left out.
   */
  smallSounds: z.boolean().default(true),
});

export type Theme = z.infer<typeof ThemeFile>;
export type ThemeLayout = z.infer<typeof ThemeLayout>;

export type LoadResult = { ok: true; theme: Theme } | { ok: false; problem: string };

/**
 * Checks a theme before it is used, and turns a broken one away in plain words (the first problem
 * only: one thing to fix at a time).
 */
export function loadTheme(input: unknown): LoadResult {
  const result = ThemeFile.safeParse(input);
  if (result.success) return { ok: true, theme: result.data };
  const issue = result.error.issues[0];
  const where = issue?.path.length ? issue.path.join(' → ') : 'the file';
  return {
    ok: false,
    problem: `This look can't be used: ${where}: ${issue?.message ?? 'something is missing'}.`,
  };
}
