/**
 * Favorite format v0: what a keepsake is built around (Decided #23, `docs/phases/phase-1c.md`).
 *
 * A favorite is a sheet of data, never code (TH4): the ground, the thing that moves, the line it
 * leaves, how it goes from memory to memory, the drawings, the words and the finish. The engine does
 * the rest: it writes the name, finds places for the photos and moves the camera. Built-in ones live
 * in `favorites/<id>/favorite.json`, in the format people (and later an AI helper) fill in.
 */

import {
  bodyOf,
  HORSE,
  HORSE_MOVES,
  HORSE_STANCES,
  HORSE_STANDS,
  horseOf,
  MOVEMENTS,
  STANCES,
  standing,
  UPRIGHT,
} from '@recherish/engine';
import * as z from 'zod';
import { type Cut, PEOPLE_CUT, piecesOf, stillOf, type Wears } from './doll.ts';
import { HORSE_CUT, piecesOfHorse } from './horse.ts';

export const FAVORITE_FORMAT = 0;

const Color = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/, 'use a color such as #f1b833');
/** Path data only: numbers and drawing letters, so a sheet can never carry anything else. */
const Path = z
  .string()
  .min(2)
  .max(6000)
  .regex(/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.-]+$/, 'use path letters and numbers only');
const Name = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/, 'use a short lowercase name');
/** A color, or the name of one of the picture's own blends. */
const Paint = z.union([Color, Name]);
const Point = z.tuple([z.number(), z.number()]);

const Figure = z.enum(['female', 'male']);

/** What use leaves on a ground (`show/wear.ts` in the keepsake draws each of them). */
const Wear = z.enum([
  'goal',
  'trampled',
  'divots',
  'hooves',
  'tires',
  'cracks',
  'skates',
  'soles',
  'chalk',
  'turns',
  'scuffs',
  'pins',
  'scratches',
  'cleats',
  'wiped',
  'smudges',
  'ring',
]);

/** Someone's head, for the hair the family chose to be drawn on (Decided #27). */
const Head = z.strictObject({
  at: Point,
  /** From the middle to the edge. */
  size: z.number().min(5).max(200),
  /** The way the top of the head points. The face is a quarter turn clockwise from there. */
  crown: Point.default([0, -1]),
  /** From the side, the front or the back; or under a helmet, where only long hair shows. */
  seen: z.enum(['side', 'front', 'back', 'covered']).default('side'),
  /** The way loose hair falls just then: down when they stand, out behind them when they run. */
  flow: Point.default([0, 1]),
});

/**
 * Whose name is `<folder>/<picture>`: `materials/brass`, or `trumpet/bell` for a favorite's own. A third part is one of
 * the things on a picture that has many: `guitar/all/pick`.
 */
const RealName = z
  .string()
  .regex(/^[a-z0-9-]{1,48}(\/[a-z0-9-]{1,48}){1,2}$/, 'use a name such as trumpet/bell');

/** How one of the sheet's own pictures is seen in Real: which finished picture stands for it. */
const RealLook = z.strictObject({
  picture: RealName,
  /** For a sheet that can draw either figure: the picture of the other one. */
  male: RealName.optional(),
  /** The hair, a picture for each way it is worn: `<this>-short`, and so on. */
  hair: RealName.optional(),
  /** Its shadow, for one that leaves the ground: `<picture>-shade`, a view for each of its own. */
  shade: z.boolean().optional(),
  /**
   * What its views show it turned by: the way the line goes, or turning round where it stands; or as it looks to the
   * right, and then to the left.
   */
  turns: z.enum(['points', 'twirls', 'faces']).optional(),
  /** The family's own colors on it: skin, the team's two, and the hair. Put here as the sheet is dressed. */
  tint: z.array(Color).max(4).optional(),
});

/** Where there is room for a few photos in a drawing or a picture: its middle and its size, in the same units. */
const Inside = z.strictObject({
  at: Point,
  w: z.number().positive(),
  h: z.number().positive(),
});

const Shape = z.strictObject({
  d: Path,
  fill: Paint.optional(),
  stroke: Paint.optional(),
  width: z.number().positive().max(200).optional(),
  opacity: z.number().min(0).max(1).optional(),
  /** Dashes and gaps, for a rosette or a row of stitches. */
  dash: z.array(z.number().positive()).max(6).optional(),
  /** Softened, for a shadow. */
  blur: z.number().min(0).max(80).optional(),
  /** Drawn only when this is the figure chosen, in a sheet that can draw either. */
  figure: Figure.optional(),
  /**
   * Where the hair goes: the hair on the head right over the shape marked `over`, which is the
   * head, and loose hair right under the one marked `under`, or else under the head.
   */
  hair: z.enum(['over', 'under']).optional(),
  /** Written on the team's first color, as a number is on a jersey: it is always seen there. */
  written: z.boolean().optional(),
  /** A piece of its own, though it is nearly the color of what it lies on: orange paint on wood. In clay and in Real. */
  apart: z.boolean().optional(),
});
/** One of a person's pieces has more on it, or `under` it. */
const OwnShape = Shape.extend({ under: z.boolean().optional() });

/** Flowers as they come out of a heavy book after years, a bunch or a single stem. They are drawn by the table. */
const Pressed = z.enum(['bunch', 'fern', 'lavender', 'cosmos', 'forget-me-not', 'daisy']);

/** A flat picture in shapes, bottom first: the guitar, a pencil. */
export const Picture = z.strictObject({
  /** The picture's box: left, top, width, height, in its own units. */
  box: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
  blends: z
    .record(
      Name,
      z.strictObject({
        kind: z.enum(['across', 'down', 'round']),
        stops: z
          .array(z.tuple([z.number().min(0).max(1), Color]))
          .min(2)
          .max(8),
      }),
    )
    .default({}),
  shapes: z.array(Shape).min(1).max(160),
  /** One of these lies in its box instead, and the shapes are only what it is like. */
  pressed: Pressed.optional(),
  /** For a picture of someone. A swimmer in a cap has none. */
  head: Head.optional(),
  /**
   * What stands for it in Real; or that nothing does, for another picture already shows all of it; or that it is only
   * light, such as a glow or a sound, and stays as it is drawn.
   */
  real: z.union([z.literal('nothing'), z.literal('light'), RealLook]).optional(),
});

/** A drawing that draws itself on the ground: strokes in a 400 by 400 box, first to last. */
export const Drawing = z.strictObject({
  strokes: z.array(Path).min(1).max(16),
  /** Filled in after the strokes, such as a note's head. */
  fills: z.array(Path).max(12).default([]),
  /** Stroke width in the same box. */
  weight: z.number().positive().max(60).optional(),
  color: Color.optional(),
  /** What it does once drawn: rocks about a point, floats, throbs, or holds still. */
  alive: z
    .strictObject({
      kind: z.enum(['rock', 'float', 'throb', 'still']),
      about: Point.default([200, 200]),
      amount: z.number().min(0).max(30),
      /** Beats for one full move. */
      beats: z.number().min(0.25).max(16).default(4),
    })
    .default({ kind: 'still', about: [200, 200], amount: 0, beats: 4 }),
  inside: Inside.optional(),
  /** One of these lies there instead, from the start: nobody draws it. The strokes are only what it is like. */
  pressed: Pressed.optional(),
  /** Where hands go: chalk is left there, a stroke's width wide. */
  chalked: z.array(Path).max(4).optional(),
  /**
   * Cut out of paper, a thing that has one color wherever it is, as a tree has, keeps it: what its lines are cut from,
   * and what lies in whatever they close in, the largest first and then over again.
   */
  papers: z
    .strictObject({ lines: Color.optional(), pieces: z.array(Color).min(1).max(8).optional() })
    .optional(),
});

const Ball = z.strictObject({
  kind: z.literal('ball'),
  color: Color,
  shade: Color,
  /** Longer than it is wide, and pointed: it flies nose first, turning about its length. */
  long: z.number().min(1).max(2).default(1),
  /** Lines and patches on the ball, as points on a sphere of radius 1. */
  lines: z.strictObject({
    color: Color,
    width: z.number().positive().max(30),
    paths: z
      .array(
        z
          .array(z.tuple([z.number(), z.number(), z.number()]))
          .min(2)
          .max(200),
      )
      .max(80),
  }),
  patches: z
    .strictObject({
      color: Color,
      shapes: z
        .array(
          z
            .array(z.tuple([z.number(), z.number(), z.number()]))
            .min(3)
            .max(24),
        )
        .max(90),
    })
    .optional(),
  /**
   * Which place on it looks up at the camera when it lies there with photos inside, seen from above with the ball
   * as it lies at first; 1 is from its middle to its edge. They lie on its own skin, or on the patch that is there.
   */
  inside: Inside.extend({
    /** What the ball is covered with, seen from close by. */
    grain: z.enum(['leather', 'felt', 'smooth']).default('leather'),
  }).optional(),
});

const Share = z.number().min(0).max(1);
const Cloth = z.strictObject({
  color: Color,
  far: Color,
  from: Share.optional(),
  to: Share,
  loose: z.number().min(0).max(20).optional(),
  band: Color.optional(),
  stripe: Color.optional(),
  figure: Figure.optional(),
});
const Two = z.strictObject({ color: Color, edge: Color });
const PieceShapes = z.array(OwnShape).max(60);

/** What somebody wears, in the pieces of `doll.ts`. */
const Clothes = z.strictObject({
  skin: Color,
  skinFar: Color,
  chest: Two,
  hips: Two,
  arm: z.array(Cloth).max(4).optional(),
  forearm: z.array(Cloth).max(4).optional(),
  thigh: z.array(Cloth).max(4).optional(),
  shin: z.array(Cloth).max(4).optional(),
  shoe: z
    .strictObject({ color: Color, far: Color, sole: Color, boot: Share.optional() })
    .optional(),
  glove: z.strictObject({ color: Color, far: Color }).optional(),
  own: z
    .record(
      z
        .string()
        .regex(
          /^(head|chest|hips|skirt|tails|(arm|forearm|hand|thigh|shin|foot)[NF]?)$/,
          'name a piece of the body',
        ),
      PieceShapes,
    )
    .optional(),
  covered: z.boolean().optional(),
  figure: Figure.optional(),
});
/** Something in the near hand: a drawing held at its (0, 0), and hanging down from there. */
const InHand = z.strictObject({
  picture: Name,
  /** The same as it bends, one after the other, as a flag's silk does: `toolLook` goes from the first to the last. */
  looks: z.array(Name).min(1).max(24).optional(),
  /** Behind the body, and not before it. */
  under: z.boolean().optional(),
});

/**
 * Hands that hold something in a way of their own, drawn instead of those that everybody has: closed from above round one
 * drumstick, and from below round the other. The far one may be seen from other sides as its forearm turns (`looks`).
 */
const OwnHand = InHand.omit({ under: true });
const Hands = z.strictObject({ near: OwnHand.optional(), far: OwnHand.optional() });

/** Something loose that goes with them, such as a puck: drawn about its middle, at its (0, 0). */
const Beside = z.strictObject({
  picture: Name,
  /** Behind them, and not before them. */
  under: z.boolean().optional(),
});

/** What color a horse is, and its halter and the pad on its back: see `Coat` in `horse.ts`. */
const HorseCoat = z.strictObject({
  color: Color,
  under: Color,
  legs: Color,
  far: Color,
  hair: Color,
  shine: Color,
  hoof: Color,
  tack: Color,
  cloth: Color,
});

/**
 * Somebody with joints, instead of pictures that take turns: what they wear, how they stand, and what they do on their
 * way, by the names in `packages/engine/src/moves`. The pieces are cut from this as the sheet is read (`doll.ts`).
 */
const Person = z.strictObject({
  /** Somebody in their clothes; or a horse, and the color of its coat. */
  wears: Clothes.optional(),
  coat: HorseCoat.optional(),
  hold: InHand.optional(),
  hands: Hands.optional(),
  with: Beside.optional(),
  /** What they do over and over while they wait. */
  waits: Name.optional(),
  /** With `every`: what they do on every stretch before the first hop. Out of the blocks, say. */
  starts: Name.optional(),
  /** And what they do after that, still before the first hop: as much of it as there is room for. */
  nears: z.array(Name).min(1).max(4).optional(),
  /** And where nothing can stand to be leaped over: two steps of running on. */
  runs: Name.optional(),
  /** They go lying along the line, as a swimmer does. */
  along: z.boolean().optional(),
  /** Each phrase of what they do takes one of the hops its `move` tells of, so that it fits what stands there. */
  every: z.literal('hop').optional(),
  /** How they stand while they wait, and at the very end. */
  stands: Name,
  ends: Name.optional(),
  /** What they do on their way: one phrase after the other, each a few movements. */
  does: z.array(z.array(Name).min(1).max(12)).min(1).max(12),
  /** What the very last stretch ends with, whatever comes before it: a dismount. */
  lands: z.array(Name).min(1).max(6).optional(),
  /** What they land in is water: nothing of them is seen under it, and nothing at all once they are in. */
  dives: z.boolean().optional(),
  /** What they do as they go by close to the camera. */
  passes: z.array(Name).min(1).max(8).optional(),
  /**
   * For one that can't simply set off, or stand still at once: what every stretch begins with and ends with, outside in
   * as long as there is room for it; and what they do instead where it is too short for any of it.
   */
  sets: z.array(Name).min(1).max(4).optional(),
  halts: z.array(Name).min(1).max(4).optional(),
  short: Name.optional(),
  /** What they do once as they have arrived at the very end; after it they wait there. */
  arrives: Name.optional(),
  /** So far before the end they wait at the last photo at least, in their own units: a fence needs room before it. */
  runUp: z.number().min(0).max(4000).optional(),
});

/** Somebody who stays where they are, such as a drummer at the start. */
const Other = z.strictObject({
  wears: Clothes,
  stands: Name,
  waits: Name.optional(),
  hold: InHand.optional(),
  hands: Hands.optional(),
  with: Beside.optional(),
});

const Thing = z.strictObject({
  kind: z.literal('thing'),
  picture: Name,
  /**
   * How it turns as it goes: it keeps upright, leans into the line, points along it, twirls like a
   * dancer, faces the way it goes, tumbles head over heels in each hop, swings right round by its
   * hands, once for each hop's length, slow at the top and fast underneath, or rolls along like a
   * wheel. One that faces, tumbles or swings is drawn going right; one that rolls, round its (0, 0).
   */
  turns: z.enum(['upright', 'leans', 'points', 'twirls', 'faces', 'tumbles', 'swings', 'rolls']),
  /** How many times one that tumbles turns over in each hop. */
  flips: z.number().int().min(1).max(4).default(1),
  /** The picture it ends in, at rest at the very end of the line, such as arms in the air. */
  ends: Name.optional(),
  /**
   * While it goes, these take turns: each for `every` units of the way, as legs do, or, with `hop`,
   * all of them once in each hop or swing.
   */
  steps: z
    .strictObject({
      pictures: z.array(Name).min(1).max(40),
      every: z.union([z.number().min(10).max(2000), z.literal('hop')]),
      /** With `hop`: how many hops they last, such as two for a left hand and a right one. */
      hops: z.number().int().min(1).max(4).default(1),
      /** What it goes through instead when it is thrown at the finish. */
      thrown: z.array(Name).min(1).max(12).optional(),
    })
    .optional(),
  /** The point of the picture that touches the line, in its own units. */
  tip: Point.default([0, 0]),
  /** How far it leans over, in degrees, as a hand holds a pencil. */
  lean: z.number().min(-80).max(80).default(0),
  /** A pool of light that goes with it. */
  glow: Color.optional(),
  /** What is on it, each a picture that lies over it in the same place: the colors on the tip of a brush. */
  carries: z.array(Name).min(1).max(8).optional(),
  /** The same for what it looks like in water. */
  wet: Name.optional(),
  /** They have joints: then `picture` is only how they look where nothing moves. */
  person: Person.optional(),
});

/** What it leaves where it goes. Snow, sand and mud can use the same words later. */
const Leaves = z.strictObject({
  /** Where a foot stood, or where a ball came down: it lies on the line, exactly there. */
  marks: z
    .strictObject({
      /** The sole of a running shoe, one with cleats, the cut of a skate, or a dent. */
      kind: z.enum(['soles', 'cleats', 'blades', 'dents']),
      color: Color,
      /** Seconds until it is gone again. Without, it is there for good. */
      stays: z.number().min(1).max(600).optional(),
      /** It isn't from the one on the line: somebody was there before, and walked about so many times. */
      before: z.number().int().min(1).max(8).optional(),
    })
    .optional(),
  /** What flies up there, one after the other: soft dust, snow off the ice, bits of the ground, or drops. */
  flies: z
    .array(
      z.strictObject({
        kind: z.enum(['dust', 'snow', 'bits', 'drops']),
        colors: z.array(Color).min(1).max(3),
        /** From under the feet, or where the hands come down. */
        by: z.enum(['feet', 'hands', 'both']).default('feet'),
        much: z.number().min(0.1).max(3).default(1),
      }),
    )
    .max(3)
    .optional(),
  /** Rings on the water that go outwards from it. */
  ripples: Color.optional(),
});
export type FavoriteLeaves = z.infer<typeof Leaves>;

/** Nobody is seen drawing it: the line grows by itself, as a balloon fills or a thread is laid. */
const Nobody = z.strictObject({ kind: z.literal('none') });

const Move = z.strictObject({
  pace: z.number().min(400).max(4000),
  strike: z.number().min(0).max(1),
  beat: z.number().min(0.2).max(6),
  hop: z.strictObject({
    height: z.number().min(0).max(6),
    length: z.number().min(0).max(6000),
    fade: z.number().min(0).max(1),
    /** How much of each hop is in the air: 1 is all of it; less, and it runs in between. */
    air: z.number().min(0.1).max(1).default(1),
  }),
  rise: z.number().min(0.8).max(2.4),
  /** How far the picture leans back when it is seen from far away, in degrees; 0 is straight down. */
  lean: z.number().min(0).max(40).default(29),
});

const Stroke = z.strictObject({
  color: Color,
  width: z.number().positive().max(320),
  /** To the side of the line's middle, in world units. */
  offset: z.number().min(-200).max(200).default(0),
  texture: z.enum(['smooth', 'chalk']).default('smooth'),
  /** Broken up: a length drawn, a length left out, and so on, as stitches or keys are. */
  dash: z
    .array(z.number().positive().max(2000))
    .min(2)
    .max(24)
    .refine((d) => d.length % 2 === 0, 'use pairs: drawn, then left out')
    .optional(),
  /** How far along the first one is. */
  start: z.number().min(0).max(2000).default(0),
  /** How each length of a broken stroke ends: cut off, or round. A round one of length 1 is a dot, as a key is. */
  ends: z.enum(['cut', 'round']).default('cut'),
});

const Shades = z.array(Color).min(1).max(12);
const Word = z.string().min(1).max(40);
const Words = z.array(Word).min(1).max(3);

/**
 * What it is in Real (`docs/phases/phase-real.md`): only names of finished pictures and a few numbers. A favorite
 * without this can't be made of it. The pictures are made by `scripts/real/`.
 */
const Real = z.strictObject({
  /** One picture with all of the sheet's own drawings on it, each under its name: whatever says nothing else is there. */
  all: RealName.optional(),
  ground: z.strictObject({
    tile: RealName,
    /** It comes without a color of its own, and gets the ground's. */
    dyed: z.boolean().optional(),
    /** How wide its picture is on the ground, in world units. */
    wide: z.number().min(200).max(6000),
    /** The words over it, where its light is another one than the sheet's own. */
    colors: z.tuple([Color, Color]).optional(),
    light: z.enum(['day', 'stage']).default('day'),
    /** Whoever sits round it. */
    crowd: RealName.optional(),
  }),
  line: z.union([
    /** Something that lies on the ground, and shines as a ball of it does. `flat` is a ribbon, 0 a round tube. */
    z.strictObject({
      shines: RealName,
      half: z.number().min(10).max(140),
      flat: z.number().min(0).max(1),
      /** Its color from across the room, for what is polished: nobody could make it out there by its shine alone. */
      afar: Color.optional(),
    }),
    /** White that was put on what grows there. */
    z.strictObject({ on: RealName }),
    /**
     * The sheet's own line as something solid: what each strip of it is of, by its color, and `*` for the rest. `flat`
     * is a strip of tape or of paint, 0 a round roll, and 1 is only drawn on the ground. `afar` as above.
     */
    z.strictObject({
      of: z.record(z.union([z.literal('*'), Color]), RealName),
      flat: z.number().min(0).max(1).optional(),
      afar: Color.optional(),
    }),
  ]),
  /** The light on a ball that rolls. */
  ball: RealName.optional(),
  /** What the small drawings beside the photos are: bent out of wire, laid in satin cord, or written in chalk. */
  drawings: z.enum(['wire', 'cord', 'chalk']).optional(),
  /** Skin and hair as they are until someone chooses: a paper figure is one dark color. */
  skin: Color.optional(),
  hair: Color.optional(),
  /** The large words, and what they stand out with, where the sheet's own are for another ground. */
  words: z.tuple([Color, Color]).optional(),
});

export const FavoriteFile = z
  .strictObject({
    format: z.literal(FAVORITE_FORMAT),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'use lowercase letters, numbers and dashes'),
    /** What the parent sees: one or two plain words. */
    name: z.string().min(1).max(24),
    version: z.string().regex(/^\d+(\.\d+){0,2}$/, 'use a version such as 1 or 1.2'),
    description: z.string().max(240),
    license: z.strictObject({
      name: z.string().min(1).max(40),
      credits: z.array(z.string().max(200)).max(50),
    }),
    /**
     * What people can change to make it theirs. Every color named here is one this sheet uses: the
     * first of each list is the color itself, the rest are shades of it.
     */
    wears: z
      .strictObject({
        /** The team's two colors. */
        team: z.tuple([Shades, Shades]).optional(),
        /** The skin of anyone drawn. As the sheet has it, one dark paper, for anyone's child. */
        skin: Shades.optional(),
        /** The hair of anyone drawn: its color, a lighter shade of it, and how it is worn at first. */
        hair: z
          .strictObject({
            colors: z.tuple([Color, Color]),
            worn: z.enum(['short', 'medium', 'long', 'up']).default('short'),
          })
          .optional(),
        /** For a sheet that can draw either figure: the one it draws until someone chooses. */
        figure: Figure.optional(),
      })
      .default({}),
    /**
     * A stage's curtain, in its light and its dark color, with a trim along the hem. It is closed as the story begins,
     * opens on it, and closes behind the name at the end, once everything has been seen.
     */
    curtain: z.strictObject({ colors: z.tuple([Color, Color]), trim: Color }).optional(),
    /** What it is in Real, for one that can be made of it. */
    real: Real.optional(),
    /**
     * What is heard of it under the music, very quietly: what its ball is like as it comes down, or what draws its
     * line. The sounds themselves are made in the player.
     */
    heard: z
      .strictObject({
        lands: z.enum(['hollow', 'full', 'felt', 'hard']).optional(),
        draws: z.enum(['pencil', 'brush']).optional(),
      })
      .optional(),
    /** The colors of confetti, and of anything thrown up at the finish. */
    colors: z.array(Color).min(2).max(8),
    /** What happens as each part of the life begins: nothing more, or a throw of confetti. */
    chapterTurn: z.enum(['none', 'confetti']).default('none'),
    ground: z.strictObject({
      surface: z.enum([
        'grass',
        'boards',
        'squares',
        'paper',
        'clay',
        'water',
        'plaster',
        'map',
        'wood',
      ]),
      /** The surface's own colors, light then dark. */
      colors: z.tuple([Color, Color]),
      /**
       * Its colors in each part of the life, in turn, light then dark; from the first again when
       * there are more parts. Without them it is one color throughout.
       */
      parts: z
        .array(z.tuple([Color, Color]))
        .min(1)
        .max(12)
        .optional(),
      /** What it turns into as the camera pulls back at the end, and the color of words on it. */
      dusk: z.strictObject({ colors: z.tuple([Color, Color]), words: Color.optional() }).optional(),
      /** Bands of the two colors this wide, as a mown pitch has. 0 for none. */
      bands: z.number().min(0).max(4000).default(0),
      /** How a floor of boards is laid: a stage, a gym and a music room don't have the same. */
      laid: z.enum(['planks', 'strips', 'herringbone', 'parquet', 'decks']).default('planks'),
      /** What use has done to it, here and there, and `goal` right before both ends. */
      worn: z.array(Wear).max(4).default([]),
      /** What lies beyond the edge. */
      around: z.enum(['stands', 'dark', 'open']),
      /** The light over it all: a floodlit evening, a dark stage with warm pools, or plain day. */
      light: z.enum(['evening', 'stage', 'day']),
      /** Lines painted on the ground. */
      marks: z
        .strictObject({
          color: Color,
          width: z.number().positive().max(120),
          opacity: z.number().min(0).max(1),
          /**
           * How far past the end of the line the field ends, in the finish's own measures: a goal stands on its line
           * then, however large the name is written.
           */
          end: z.number().min(-1000).max(3000).optional(),
          /**
           * How long the real field is, from end to end. Ours is as long as the name: whatever lies on it `every` so often
           * moves closer together or further apart, so that both its ends are right. Where a part has only one end of
           * the field, all of it is where it belongs from there, and the seam cuts off the rest.
           */
          whole: z.number().min(2000).max(40000).optional(),
          /** How deep the end zones in that are: none of what comes `every` so often lies there. */
          zone: z.number().min(0).max(4000).default(0),
          shapes: z
            .array(
              z.strictObject({
                /**
                 * Where the path is measured from: the middle of the left or right edge (the right
                 * is mirrored), the middle of it all, or every corner (mirrored to match). `edge`
                 * and `half` are the line around it and the line across its middle; `lines` are
                 * lines right across it, one every so often, and `lanes` are lines along it. `yards` are
                 * the numbers of a football field along both its sides, one `every` ten yards, each with its
                 * arrow to the nearer goal. `sides` are only the two long lines of the `edge`. `fence` is a strip
                 * along the fence, from one foul line round to the other, and `poles` stand where those meet it.
                 * `finish` is right where the line ends: a finish line goes across all the `lanes` there, and what comes
                 * `every` so often is drawn there first, and again from there back to the beginning of the ground.
                 */
                at: z.enum([
                  'left',
                  'right',
                  'middle',
                  'corners',
                  'edge',
                  'half',
                  'lines',
                  'lanes',
                  'yards',
                  'sides',
                  'fence',
                  'poles',
                  'finish',
                ]),
                d: Path.optional(),
                /** Painted in, instead of only outlined. */
                fill: z.boolean().default(false),
                /** What is painted in, in Real: bare earth in a field of grass. Nothing grows there. */
                tile: RealName.optional(),
                /** Drawn again this often, from the middle of the ground: `lines`, `lanes`, `middle`, `yards`. */
                every: z.number().min(200).max(6000).optional(),
                /** How high `yards` are, and how far from the side their feet stand; how far before a wall `lanes` end. */
                tall: z.number().min(60).max(1200).optional(),
                off: z.number().min(0).max(3000).default(0),
                /** Exactly so many `lanes`, as wide as there is room for, instead of one `every` so often. */
                many: z.number().int().min(2).max(12).optional(),
                /** How wide the strip along the `fence` is. */
                deep: z.number().min(60).max(1200).optional(),
                /** Its straight pieces go on to the fence, as foul lines do. */
                toFence: z.boolean().default(false),
                /** Where the field is shorter than the real one it lies nearer to its own end, as much as that is. */
                gives: z.boolean().default(false),
                /** Painted only when this is the figure chosen, where each plays on a field of its own. */
                figure: Figure.optional(),
                /** For one shape that is painted differently from the others. */
                color: Color.optional(),
                width: z.number().positive().max(120).optional(),
                opacity: z.number().min(0).max(1).optional(),
              }),
            )
            .max(24),
        })
        .optional(),
    }),
    line: z.strictObject({
      /**
       * What it is made of: plain strokes, a foil balloon that blows itself up, gold threads or a
       * felt pen. The strokes give its widths and colors, whatever it is made of; threads have one each.
       */
      material: z.enum(['strokes', 'foil', 'strands', 'marker', 'graphite']).default('strokes'),
      /** Strokes laid side by side or on top of each other, bottom first. */
      strokes: z.array(Stroke).min(1).max(16),
      /** Its color in each part of the life, in turn, instead of the first stroke's own. */
      parts: z.array(Color).min(1).max(12).optional(),
      /** The light it gives off once the name is written. */
      glows: Color.optional(),
      /** Threads that start this far `apart` and have come together `at` this share of the way. */
      meets: z
        .strictObject({
          at: z.number().min(0.05).max(1),
          apart: z.number().min(50).max(2000),
        })
        .optional(),
      /** Before the name is shown it lets go of the way that led to it, so the name stands free. */
      free: z.boolean().default(false),
      /**
       * The same line seen from far away, as the whole name is at the end: there stitches and threads
       * are too small to see and only blur. Fewer and bolder strokes, laid over the others as the
       * camera pulls back. Without it the line is the same from anywhere.
       */
      afar: z.array(Stroke).min(1).max(8).optional(),
      /**
       * Where it is of other colors near both its ends, as a lane rope is red before the wall: so far `from` each end, `to`
       * so far, in the strokes' own measures, and the color of each of the strokes there (and of those seen from `afar`).
       */
      ends: z
        .array(
          z.strictObject({
            from: z.number().min(0).max(8000),
            to: z.number().min(50).max(9000),
            colors: z.array(Color).min(1).max(12),
            afar: z.array(Color).min(1).max(8).optional(),
          }),
        )
        .min(1)
        .max(4)
        .optional(),
      /** How the newest of the line shines behind the runner, as a lamp just switched on does, or the way of a spark. */
      fresh: Color.optional(),
      /** How far the strokes shiver behind the runner, as plucked strings do. */
      hum: z.number().min(0).max(40).default(0),
      /**
       * It is a keyboard: white keys as wide as this, with a gap before each, and from there to there across the line.
       * `black` says which of the strokes the black ones are. The key somebody hops on goes down.
       */
      keys: z
        .strictObject({
          wide: z.number().min(20).max(400),
          gap: z.number().min(0).max(20).default(0),
          from: z.number().min(-200).max(200),
          to: z.number().min(-200).max(200),
          black: z.number().int().min(0).max(11),
        })
        .optional(),
      /**
       * Which strings sound with each stroke of the bow, or are plucked on each beat, one after another and over again: 0
       * is the first from the left. Without it, whatever goes across them plucks them.
       */
      sounds: z
        .strictObject({
          strings: z
            .array(z.array(z.number().int().min(0).max(11)).min(1))
            .min(1)
            .max(32),
          /** Played with a bow, a string goes on swinging for as long as the bow is drawn. */
          bowed: z.boolean().default(false),
        })
        .optional(),
      /**
       * A small drawing that springs up beside the line every so often; or, with `leaps`, one that
       * stands across the line under each leap, facing the way it goes, there before the runner is;
       * or, with `landings`, one that stands where each hop comes down.
       */
      beads: z
        .strictObject({
          picture: Name,
          at: z.enum(['aside', 'leaps', 'landings']).default('aside'),
          /**
           * Whether it is there for good. With `landings` it can also come with the hit, spread and fade as a sound
           * does (`rings`), or be there in time for the runner and go again `after` it.
           */
          goes: z.enum(['never', 'rings', 'after']).default('never'),
          every: z.number().min(200).max(6000).default(2000),
          size: z.number().positive().max(1200),
          /** How far from the line. */
          off: z.number().min(0).max(600).default(0),
        })
        .optional(),
    }),
    runner: z.strictObject({
      shape: z.discriminatedUnion('kind', [Ball, Thing, Nobody]),
      /** Its size across, in world units. A small letter is 980 high. */
      size: z.number().min(60).max(1000),
      /**
       * It goes across the line too: how far to its side it is as each hop comes down, one place after the other,
       * as a bow goes to and fro, or a note up and down. What stands at the `landings` stands there as well.
       */
      across: z.array(z.number().min(-600).max(600)).min(1).max(64).optional(),
      /** Flakes thrown up as it sets off: turf, dust. */
      scuff: z.array(Color).max(4).default([]),
      leaves: Leaves.optional(),
    }),
    move: Move,
    prints: z.strictObject({
      /**
       * A trading card, an instant picture taped down, one held by photo corners, an old print with
       * torn edges on a pin, or just the photo.
       */
      frame: z.enum(['card', 'instant', 'album', 'pinned', 'plain']),
      paper: Color,
      ink: Color,
      /** A card's strip and its other color, the tape's two shades, or the photo corners' color. */
      strip: z.tuple([Color, Color]).optional(),
      /**
       * How a photo lands: dealt in from the side, dropped to bounce, set down, or popped up out of
       * nothing, a little too big and back.
       */
      lands: z.enum(['dealt', 'dropped', 'set', 'popped']),
      /** What its back looks like: plain card, or a postcard's, with a line down the middle. */
      back: z.enum(['plain', 'postcard']).default('plain'),
    }),
    titles: z.strictObject({
      face: z.enum(['block', 'serif', 'hand', 'round', 'fine']),
      color: Color,
      accent: Color,
      shadow: Color,
      /**
       * A title's color and accent in each part of the life, in turn, as with `ground.parts`. Without
       * them all titles have the two above.
       */
      parts: z
        .array(z.tuple([Color, Color]))
        .min(1)
        .max(12)
        .optional(),
      /** Before the ages or years under a title; {n} counts the parts of the life. */
      lead: z.string().max(24).default(''),
      /**
       * How a part's title comes: letter by letter, a line at a time, all of it slowly, or letter by
       * letter, wide apart and on a slight bend, as names are on a map.
       */
      enters: z.enum(['letters', 'lines', 'slowly', 'spaced']).default('letters'),
      /** How much larger than usual a part's title is, where there is room. */
      size: z.number().min(1).max(3).default(1),
      /** It stands beside the photos, one word under another, instead of above them. */
      beside: z.boolean().default(false),
      /** A part's title is written on a card that lies there: its paper, the words on it and what is under them. */
      card: z.strictObject({ paper: Color, ink: Color, accent: Color }).optional(),
    }),
    pictures: z.record(Name, Picture).default({}),
    /** People with joints who stay in one place, by the name of the picture they are. */
    people: z.record(Name, Other).optional(),
    drawings: z.strictObject({
      /** The one that stands for it in the menu, beside its name. */
      sign: Name,
      /** The ones people will know it by: about two beside each part of the life. Or none at all. */
      big: z.array(Name).max(12),
      /** Little ones that fill the gaps. Or none at all. */
      small: z.array(Name).max(6),
      /** Those that only lie there with photos inside; so may a big one that has room. */
      hiding: z.array(Name).max(6).default([]),
      color: Color,
      weight: z.number().positive().max(60),
      texture: z.enum(['smooth', 'chalk']).default('smooth'),
      /** On paper they are cut out of paper, in layers. Or somebody drew them there, and they are lines. */
      cut: z.boolean().default(true),
      set: z.record(Name, Drawing),
    }),
    opening: z.strictObject({
      /**
       * What it opens with besides the words: nothing, the age in big numbers, the names, or a
       * ground that unfolds. What the box doesn't know is left out, and the words come alone.
       */
      kind: z.enum(['words', 'numbers', 'names', 'unfolds']).default('words'),
      /** {Years} is how many years the story spans, in words. */
      words: Words,
      /** When nobody knows how many. Or none at all: then it opens without words. */
      plain: z.array(Word).max(3),
      /** The same with a wink, for a family that likes that: {Years} here too. Only ever offered, never shown unasked. */
      playful: Words.optional(),
      /** A big picture the line comes out of; its own (0, 0) is where the line leaves it, going up. */
      picture: Name.optional(),
      /**
       * What lies round the beginning, such as boots and a bag. Each finds a place by itself where the first view is
       * empty, and stays away where there is none; or it is always `at` the same one, from where the line sets off.
       */
      beside: z
        .array(
          z.strictObject({
            picture: Name,
            /** So many of the world's units are one of the drawing's. */
            size: z.number().min(0.1).max(10).default(1),
            /** From upright in the first view, in degrees. */
            turn: z.number().min(-180).max(180).default(0),
            at: Point.optional(),
          }),
        )
        .max(4)
        .default([]),
      /** What lies over the line on that picture, such as valves or keys, in the same place. */
      cover: Name.optional(),
      /**
       * Birds over that picture, seen from above. The body flies up the page and has its middle at (0, 0); the wing is the
       * right one, drawn from where it is joined on.
       */
      birds: z
        .strictObject({
          body: Name,
          wing: Name,
          at: z
            .array(
              z.strictObject({
                at: Point,
                turn: z.number().min(-180).max(180).default(0),
                size: z.number().min(0.1).max(10).default(1),
              }),
            )
            .min(1)
            .max(6),
        })
        .optional(),
      /**
       * Before it sets off it takes up what it carries: it stands in the water, so `wide` from the middle to the edge of
       * the jar, and is dipped into one color after the other. Places on that picture.
       */
      dips: z
        .strictObject({
          water: Point,
          wide: z.number().min(20).max(600),
          colors: z.array(Point).min(1).max(8),
        })
        .optional(),
      /** It plays: valves, a slide or keys on that picture go down with the notes, one note after another and over again. */
      plays: z
        .strictObject({
          parts: z
            .array(
              z.strictObject({
                picture: Name,
                /** Where on the big picture that picture's own (0, 0) is. */
                at: Point.default([0, 0]),
                /** It lies under the cover, as a valve that slides into its casing. */
                under: z.boolean().default(false),
                /** All the way down it has gone this far, */
                goes: Point.default([0, 0]),
                /** is turned by this about its middle, in degrees, */
                turns: z.number().min(-180).max(180).default(0),
                /** or is this much smaller, as a key seen from above that lies closer to what it covers. */
                sinks: z.number().min(0).max(0.4).default(0),
                /** The line has it already, as a ring round a hole: here is only how it darkens when it goes down. */
                drawn: z.boolean().default(true),
              }),
            )
            .min(1)
            .max(14),
          /** How far down each of them is for a note: 0 up, 1 down. The rest are up. */
          notes: z
            .array(z.array(z.number().min(0).max(1)).max(14))
            .min(2)
            .max(32),
          /** How many of the look's beats a note lasts. */
          beats: z.number().min(0.125).max(8).default(0.5),
          /** So much of a note goes by until everything is where it belongs: a slide takes longer than a key. */
          takes: z.number().min(0.02).max(1).default(0.2),
        })
        .optional(),
      /** One of the sheet's `people`, standing on that picture: all in the picture's own measures. */
      who: z
        .strictObject({
          name: Name,
          /** Where their feet are, and how far they are turned, in degrees; 0 stands up as the picture does. */
          at: Point,
          turn: z.number().min(-180).max(180).default(0),
          tall: z.number().min(300).max(3000),
          /** They do it once, and the line sets off at this share of it: as the ball leaves the hand. */
          lets: z.number().min(0).max(1).optional(),
        })
        .optional(),
      /** Which way the line leaves, in degrees; 0 is right, -90 is up. */
      heading: z.number().min(-90).max(20),
      /** How much of the line is there already, on the picture. */
      ready: z.number().min(0).max(5000).default(0),
      /** How far along what is ready the runner waits: 1 is where the line leaves the picture. */
      waitsAt: z.number().min(0).max(1).default(0.2),
      /** The first view, in the picture's own measures: what is in its middle, and how much it sees across. */
      view: z.strictObject({ at: Point, wide: z.number().min(1200).max(4500) }).optional(),
      /** Which side of the picture's line the words go, where they can be read. */
      side: z.enum(['under', 'over']).default('under'),
      /**
       * What the runner does while it waits: nothing, strum across the strings (or go `across` them as it will on its
       * way), hop on the beat, or go through its `steps` in place, a hop's worth on each beat.
       */
      waits: z.enum(['still', 'strums', 'hops', 'steps']).default('still'),
      /** Its strings are held at these two places, so far along the line, and swing between them: the bridge and the nut. */
      strings: Point.optional(),
      /**
       * How they lie there, for on an instrument they don't run side by side: from the first to the last it is so far at
       * the `bridge` and at the `nut` (and at the very beginning, the `tail`). Beyond the nut each of them, from the left,
       * goes to its own of the `pegs`, so far to the side and so far along, and ends there. They can be thinner on it than
       * they are as the line (`thick`). The line itself sets off `from` under the head, or where the head ends. All of it
       * in the picture's own measures.
       */
      strung: z
        .strictObject({
          bridge: z.number().min(20).max(400),
          nut: z.number().min(20).max(400),
          tail: z.number().min(20).max(400).optional(),
          pegs: z.array(Point).min(2).max(12),
          thick: z.number().min(0.2).max(1).default(1),
          from: z.number().min(0).max(5200),
        })
        .optional(),
    }),
    finish: z.strictObject({
      kind: z.enum(['goal', 'hoop', 'bars', 'picture', 'none']),
      color: Color,
      /** For `picture`: what the line ends in; its own (0, 0) is where the runner comes to rest. */
      picture: Name.optional(),
      /** The part of it that lies over the runner, such as a glove's fingers. */
      over: Name.optional(),
      /** What is only there once the runner has landed: ripples, a puck in the net. */
      hit: Name.optional(),
      /** What stands where the line stops, facing the way it was going: the post a net hangs from. */
      post: Name.optional(),
      /** A net that gives as the ball lands in it: a picture whose lines are its cords, each tied at both ends. */
      net: z
        .strictObject({
          picture: Name,
          /** Where it is struck, which way and how far it gives there, and how far round that place. */
          at: Point,
          by: Point,
          far: z.number().min(40).max(1200),
          /** Seconds from when the runner has come to rest until the ball gets there. */
          after: z.number().min(0).max(2).default(0),
          /** The runner itself goes in, so the net lies over it. */
          over: z.boolean().default(false),
        })
        .optional(),
      /** The runner is thrown over the last stretch, instead of going along the ground. */
      thrown: z.boolean().default(false),
      /** How many times it turns over in that throw; a half more, and it comes down on its hands. */
      turns: z.number().min(0).max(5).multipleOf(0.5).optional(),
      /** The last stretch takes so many seconds at least, however short it is: a fence is jumped in its own time. */
      takes: z.number().min(1.5).max(8).optional(),
      /** The whole finish lies on the ground, clear of its edge, as a landing mat does. */
      inside: z.boolean().default(false),
      /** A field has two goals: the same one stands at its other end too, unless the name begins just there. */
      both: z.boolean().default(false),
      /** How far before the finish the line itself stops, as a diving board does. */
      gap: z.number().min(0).max(1400).default(0),
      /** What fills the air as the name is shown; `mirror` is the light of a mirror ball. */
      air: z.enum(['flashes', 'beams', 'mirror', 'none']),
      confetti: z.boolean(),
      /** What the confetti is. */
      falls: z.enum(['paper', 'petals', 'balloons']).default('paper'),
    }),
  })
  .superRefine((f, ctx) => {
    const need = (name: string | undefined, where: Record<string, unknown>, path: string[]) => {
      if (name !== undefined && !(name in where)) {
        ctx.addIssue({ code: 'custom', message: `there is no "${name}" in this sheet`, path });
      }
    };
    const { shape } = f.runner;
    const person = shape.kind === 'thing' ? shape.person : undefined;
    // Pictures of people with joints are made out of their pieces.
    const drawn: Record<string, unknown> = { ...f.pictures, ...f.people };
    if (person && shape.kind === 'thing')
      for (const name of [shape.picture, shape.ends]) if (name) drawn[name] = person;
    for (const [who, one] of Object.entries({
      ...f.people,
      ...(person ? { runner: person } : {}),
    })) {
      const all = one as Partial<z.infer<typeof Person>>;
      for (const name of [all.hold?.picture, ...(all.hold?.looks ?? [])])
        need(name, f.pictures, [who, 'hold']);
      for (const own of [all.hands?.near, all.hands?.far])
        for (const name of own ? [own.picture, ...(own.looks ?? [])] : [])
          need(name, f.pictures, [who, 'hands']);
      need(all.with?.picture, f.pictures, [who, 'with']);
      const [stances, moves] = all.coat ? [HORSE_STANCES, HORSE_MOVES] : [STANCES, MOVEMENTS];
      if (!all.coat === !all.wears)
        ctx.addIssue({
          code: 'custom',
          message: 'say what they wear, or what color its "coat" is when it is a horse',
          path: [who],
        });
      need(all.stands, stances, [who, 'stands']);
      need(all.ends, stances, [who, 'ends']);
      if (!all.sets !== !all.halts)
        ctx.addIssue({ code: 'custom', message: '"sets" and "halts" go together', path: [who] });
      const {
        waits,
        starts,
        runs,
        short,
        arrives,
        does = [],
        passes = [],
        lands = [],
        sets = [],
        halts = [],
        nears = [],
      } = all;
      for (const name of [waits, starts, runs, short, arrives]) need(name, moves, [who, 'waits']);
      for (const name of [...does.flat(), ...passes, ...lands, ...sets, ...halts, ...nears])
        need(name, moves, [who, 'does']);
    }
    if (f.runner.shape.kind === 'thing') {
      need(f.runner.shape.picture, drawn, ['runner']);
      need(f.runner.shape.ends, drawn, ['runner', 'ends']);
      const { carries = [], wet } = f.runner.shape;
      for (const p of [...carries, wet]) need(p, f.pictures, ['runner', 'carries']);
      for (const p of f.runner.shape.steps?.pictures ?? []) need(p, f.pictures, ['runner']);
      for (const p of f.runner.shape.steps?.thrown ?? []) need(p, f.pictures, ['runner']);
    }
    need(f.opening.picture, drawn, ['opening', 'picture']);
    need(f.opening.cover, drawn, ['opening', 'cover']);
    for (const { picture } of f.opening.beside) need(picture, drawn, ['opening', 'beside']);
    need(f.opening.birds?.body, drawn, ['opening', 'birds']);
    need(f.opening.birds?.wing, drawn, ['opening', 'birds']);
    for (const { picture } of f.opening.plays?.parts ?? [])
      need(picture, drawn, ['opening', 'plays']);
    need(f.opening.who?.name, f.people ?? {}, ['opening', 'who']);
    if (f.line.afar && f.line.hum) {
      ctx.addIssue({
        code: 'custom',
        message: 'a line that hums is the same from anywhere',
        path: ['line', 'afar'],
      });
    }
    const wrong = (message: string, ...path: string[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    const { material, strokes } = f.line;
    const { keys } = f.line;
    if (keys && !strokes[keys.black]?.dash) {
      wrong('the black keys are a stroke with a "dash"', 'line', 'keys');
    }
    if (material !== 'strokes') {
      if (f.line.hum) wrong('only a line of strokes can hum', 'line', 'hum');
      if (f.line.afar) wrong('only a line of strokes can look different from afar', 'line', 'afar');
    }
    if (material === 'strands' && strokes.length < 2) {
      wrong('give each thread a stroke of its own, two or more', 'line', 'strokes');
    }
    if (f.line.meets && material !== 'strands') wrong('only threads can meet', 'line', 'meets');
    if (f.finish.falls === 'balloons' && !f.finish.confetti) {
      wrong('say "confetti": true for the balloons to fall', 'finish', 'falls');
    }
    if (
      (f.opening.cover || f.opening.view || f.opening.birds || f.opening.plays) &&
      !(f.opening.picture && f.opening.ready)
    ) {
      wrong('needs a "picture" with some of the line "ready" on it', 'opening');
    }
    if (f.opening.strung && f.line.hum && !(f.opening.strings && f.opening.view)) {
      wrong('needs a "view", and where its "strings" are held', 'opening', 'strung');
    }
    if (
      f.line.ends?.some(
        (e) =>
          e.colors.length !== f.line.strokes.length ||
          (f.line.afar && e.afar?.length !== f.line.afar.length),
      )
    ) {
      wrong('say one color for each of the strokes, and of those seen from afar', 'line', 'ends');
    }
    if (f.opening.dips && !f.opening.picture)
      wrong('needs a "picture" with paint on it', 'opening');
    if (f.opening.kind === 'unfolds' && f.ground.surface !== 'map') {
      wrong('only a map can unfold', 'opening', 'kind');
    }
    need(f.line.beads?.picture, drawn, ['line', 'beads']);
    if (f.runner.across && f.move.hop.length === 0) {
      wrong('say in "move" how long each hop is', 'runner', 'across');
    }
    if (f.opening.waits === 'steps' && !(f.runner.shape.kind === 'thing' && f.runner.shape.steps)) {
      wrong('give the runner "steps" to go through', 'opening', 'waits');
    }
    if (f.line.beads && f.line.beads.goes !== 'never' && f.line.beads.at !== 'landings') {
      wrong('only what stands at "landings" can go again', 'line', 'beads');
    }
    if (!f.wears.figure && f.ground.marks?.shapes.some((s) => s.figure)) {
      wrong('say in "wears" which figure is drawn at first', 'ground', 'marks');
    }
    if (f.finish.kind === 'picture') {
      need(f.finish.picture ?? 'picture', drawn, ['finish', 'picture']);
    }
    need(f.finish.over, drawn, ['finish', 'over']);
    need(f.finish.hit, drawn, ['finish', 'hit']);
    need(f.finish.post, drawn, ['finish', 'post']);
    need(f.finish.net?.picture, drawn, ['finish', 'net']);
    for (const d of [
      f.drawings.sign,
      ...f.drawings.big,
      ...f.drawings.small,
      ...f.drawings.hiding,
    ]) {
      need(d, f.drawings.set, ['drawings']);
    }
    // Whichever figure is chosen, there is one head for the hair to go on.
    const say = (message: string, name: string) =>
      ctx.addIssue({ code: 'custom', message, path: ['pictures', name] });
    for (const [name, p] of Object.entries(f.pictures)) {
      if (!f.wears.figure && p.shapes.some((s) => s.figure)) {
        say('say in "wears" which figure is drawn at first', name);
      }
      if (!p.head) continue;
      if (!f.wears.hair) say('say in "wears" what color the hair is', name);
      for (const figure of Figure.options) {
        const heads = p.shapes.filter(
          (s) => s.hair === 'over' && (s.figure === undefined || s.figure === figure),
        );
        if (heads.length !== 1) say('mark one shape, the head, with "hair": "over"', name);
      }
    }
  });

export type Favorite = z.infer<typeof FavoriteFile>;
export type FavoriteWear = z.infer<typeof Wear>;
export type PersonSheet = z.infer<typeof Person>;
export type FavoritePicture = z.infer<typeof Picture>;
export type FavoriteReal = z.infer<typeof Real>;
export type FavoriteRealLook = z.infer<typeof RealLook>;
export type FavoriteHead = z.infer<typeof Head>;
export type FavoriteDrawing = z.infer<typeof Drawing>;

export type FavoriteResult = { ok: true; favorite: Favorite } | { ok: false; problem: string };

/** Finds the sheet, as it was written, that another one builds on. */
export type FindSheet = (id: string) => unknown;

const isGroup = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** One sheet laid over another: what it says wins, group by group; `null` takes away what the other has. */
function laidOver(under: unknown, over: unknown): unknown {
  if (!isGroup(under) || !isGroup(over)) return over;
  const out = { ...under };
  for (const [name, own] of Object.entries(over)) {
    if (own === null) delete out[name];
    else out[name] = laidOver(out[name], own);
  }
  return out;
}

/** The sheet with everything it takes from the one it is `like`, and from the one that is like in turn. */
function whole(input: unknown, find: FindSheet, line: readonly string[] = []): unknown {
  if (!isGroup(input) || !('like' in input)) return input;
  const { like, ...own } = input;
  const under = typeof like === 'string' ? find(like) : undefined;
  if (typeof like !== 'string' || under === undefined)
    throw new Error('like: there is no such sheet');
  if (line.includes(like)) throw new Error('like: it goes round in a circle');
  const below = whole(under, find, [...line, like]);
  return laidOver(withoutReal(below), own);
}

/** Pictures of the real thing are of that one thing: who builds on a soccer ball is no soccer ball. Light is light. */
function withoutReal(sheet: unknown): unknown {
  if (!isGroup(sheet)) return sheet;
  const { real: _, ...rest } = sheet;
  if (!isGroup(rest.pictures)) return rest;
  const pictures = Object.entries(rest.pictures).map(([name, p]) => {
    if (!isGroup(p)) return [name, p];
    const { real: look, ...drawn } = p;
    return [name, look === 'light' ? p : drawn];
  });
  return { ...rest, pictures: Object.fromEntries(pictures) };
}

/** Everybody with joints in a sheet: whoever draws the line is the `body`, and the others have names. */
export function peopleOf(fav: Favorite): Record<string, z.infer<typeof Other> | PersonSheet> {
  const { shape } = fav.runner;
  const person = shape.kind === 'thing' ? shape.person : undefined;
  return { ...(person ? { body: person } : {}), ...fav.people };
}

/** How whoever it is, is cut into pieces: a horse is known by its coat. */
export const cutOf = (one: object): Cut => ('coat' in one && one.coat ? HORSE_CUT : PEOPLE_CUT);

/** Which pictures of whole people nobody ever sees: whoever moves is only seen in their pieces. */
function neverWhole(fav: Favorite): Set<string> {
  const { pictures: _, people = {}, opening, runner, ...rest } = fav;
  const said = JSON.stringify([rest, opening.picture, opening.cover, opening.beside]);
  const { shape } = runner;
  const whole = [
    ...Object.keys(people),
    ...(shape.kind === 'thing' && shape.person ? [shape.picture, shape.ends ?? ''] : []),
  ];
  return new Set(whole.filter((name) => !said.includes(`"${name}"`)));
}

/**
 * The pieces of everybody with joints, among the sheet's other pictures, and a still picture of each: of `wood` for Real
 * (`scripts/real`).
 */
export function jointed(fav: Favorite, wood = false): Favorite {
  const everybody = Object.entries(peopleOf(fav));
  if (!everybody.length) return fav;
  const pictures = { ...fav.pictures };
  const { shape } = fav.runner;
  const never = neverWhole(fav);
  for (const [who, one] of everybody) {
    const horse = 'coat' in one ? one.coat : undefined;
    const cut = cutOf(one);
    const head = cut.nameOf('head', who);
    // In a keepsake that was saved they are there already, in the family's colors and with their hair.
    if (!wood && pictures[head]) continue;
    Object.assign(
      pictures,
      horse
        ? piecesOfHorse(horse, wood, who)
        : piecesOf(one.wears as Wears, fav.wears.figure !== undefined, wood, who),
    );
    // Under a cap no hair is to be seen: none is drawn on that head.
    if (!fav.wears.hair) {
      const { head: _, ...bare } = pictures[head] as FavoritePicture;
      pictures[head] = bare;
    }
    const along = 'along' in one && one.along;
    const standsAs = (stance: string) => {
      if (horse) {
        const pose = HORSE_STANCES[stance] ?? HORSE_STANDS;
        return horseOf(pose, { x: 0, y: HORSE.standing(pose) });
      }
      const pose = STANCES[stance] ?? UPRIGHT;
      return bodyOf(pose, { x: 0, y: along ? 0 : standing(pose) });
    };
    const still = (name: string, stance: string) => {
      const whole = stillOf(pictures, who, standsAs(stance), one, cut);
      pictures[name] = never.has(name) ? { ...whole, real: 'nothing' } : whole;
    };
    if (who !== 'body') still(who, one.stands);
    else if (shape.kind === 'thing') {
      still(shape.picture, one.stands);
      if (shape.ends) still(shape.ends, ('ends' in one && one.ends) || one.stands);
    }
  }
  return { ...fav, pictures };
}

/**
 * Checks a sheet before it is used; a broken one is turned away in plain words, one thing at a time. A sheet that is
 * `like` another says only what is different; what comes out is whole, and knows nothing of the other any more.
 */
export function loadFavorite(input: unknown, find: FindSheet = () => undefined): FavoriteResult {
  const no = (why: string): FavoriteResult => ({
    ok: false,
    problem: `This favorite can't be used: ${why}.`,
  });
  let sheet: unknown;
  try {
    sheet = whole(input, find);
  } catch (err) {
    return no((err as Error).message);
  }
  const result = FavoriteFile.safeParse(sheet);
  if (result.success) return { ok: true, favorite: jointed(result.data) };
  const issue = result.error.issues[0];
  const where = issue?.path.length ? issue.path.join(' → ') : 'the file';
  return no(`${where}: ${issue?.message ?? 'something is missing'}`);
}
