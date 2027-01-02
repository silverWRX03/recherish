/**
 * project.json v1 — the single source of truth for a box (AGENTS.md invariant 4).
 *
 * Rules baked in (docs/phases/phase-1.md, "Schema v1"):
 * - Durations are stored; absolute times are derived by the engine.
 * - Every link points one way (a print's back owns its voice; stops point at nodes).
 * - World units: 1 unit = 1 CSS pixel at zoom 1 in the root group; origin at the table's center; +y down.
 * - Unknown keys are rejected, so a typo from a person or an agent never slips through.
 * - A new optional field needs no new `schemaVersion`: an older app that meets one knows the box is from a
 *   newer Recherish (`parseProject`, and `check.rs` in crates/boxes). Anything else that changes needs one.
 */
import * as z from 'zod';

const Id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'ids use letters, digits, _ and - (max 64)');
/** A song: one that comes with the app by its folder and name (`ours/aria`), or an audio asset by its id. */
const SongId = z
  .string()
  .regex(
    /^([A-Za-z0-9_-]{1,64}|[a-z0-9-]{1,31}\/[a-z0-9-]{1,31})$/,
    'a song is an id, or a folder and a name with one / between',
  );
const Text = (max: number) => z.string().max(max);
const Finite = z.number().refine(Number.isFinite, 'must be a finite number');

/** A path inside the box folder, such as `media/originals/ab12.jpg`. Never absolute, never `..`. */
export const BoxPath = z
  .string()
  .max(260)
  .refine(
    (p) =>
      p.startsWith('media/') &&
      !p.includes('\\') &&
      !p.split('/').some((part) => part === '..' || part === '.' || part === ''),
    'must be a relative path inside the box, starting with media/',
  );

export const Transform = z.strictObject({
  x: Finite,
  y: Finite,
  scale: z.number().positive().max(1_000_000),
  rotationDeg: Finite,
});

export const Occasion = z.enum([
  'graduation',
  'anniversary',
  'retirement',
  'memorial',
  'birthday',
  'family_trip',
  'custom',
]);

export const Mood = z.enum(['playful', 'building', 'quiet', 'horizon']);

/**
 * Where a date came from. `exif` is the camera's own record: EXIF in a photo, and the movie's own
 * header (its creation time) in a home movie.
 */
export const DateSource = z.enum(['exif', 'filename', 'file_date', 'manual', 'unknown']);

export const Meta = z.strictObject({
  title: Text(120),
  /** "Who is it for?" — one or more names, as written on the lid. */
  subjects: z.array(Text(80).min(1)).min(1).max(8),
  /** Optional; lets the builder name chapters by age and find birthdays. */
  birthday: z.iso.date().optional(),
  /** Their wedding day, or their first day at work: what the lid asks for instead of a birthday. */
  since: z.iso.date().optional(),
  /** On a memorial, the day they died, if the family wrote it (ST4). */
  until: z.iso.date().optional(),
  /**
   * What the keepsake opens with, when it isn't what the favorite says. As somebody wrote it, or as it was picked:
   * "{Years} years of holes in one".
   */
  opening: Text(80).min(1).optional(),
  occasion: Occasion,
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

const Color = z.string().regex(/^#[0-9a-f]{6}$/, 'use a color such as #1f3f73');

/** How whoever is drawn looks: theirs to choose, and nothing here is ever guessed (Decided #26). */
export const Dress = z.strictObject({
  /** The skin of the people drawn. Without it they are cut from one dark paper. */
  skin: Color.optional(),
  /** Their hair: how it is worn, and its color. Each is as the favorite draws it until chosen. */
  hair: z
    .strictObject({
      worn: z.enum(['short', 'medium', 'long', 'up']).optional(),
      color: Color.optional(),
    })
    .optional(),
  /** Whose figure is drawn, where a favorite can draw either. */
  figure: z.enum(['female', 'male']).optional(),
  /** For a favorite with a team: the team's two colors. */
  teams: z.record(Id, z.tuple([Color, Color])).optional(),
  /** Not used any more: what someone wears goes with the figure. Read so that a box with it opens. */
  outfits: z.record(Id, Id).optional(),
});

export const ThemeRef = z.strictObject({
  themeId: Id,
  themeVersion: Text(32).min(1),
  /** What they love: the favorite the keepsake is built around (Decided #23). */
  favoriteId: Id.optional(),
  dress: Dress.optional(),
  /**
   * What the favorite's drawings are made of (Decided #43): `clay` or `watercolor`. Without it, or with one that this
   * app doesn't know, they are cut from paper.
   */
  madeOf: Id.optional(),
  /** The same for one of the things they love, by its id, where it isn't as the rest: `{ softball: 'clay' }`. */
  madeFor: z.record(Id, Id).optional(),
  /**
   * `picked`: just the songs in `songs`, in their order. `none`: no music. Or a set of songs that come with the
   * app. Without it the keepsake has the songs its look suggests, and after them the family's own in `songs`.
   */
  music: Id.optional(),
  /** The family's own songs, as audio assets, and once somebody picked them ours as well. The last one ends the story. */
  songs: z.array(SongId).min(1).max(12).optional(),
  /** `false`: without the small sounds, a ball that comes down or a pencil on paper. Else they are heard. */
  smallSounds: z.boolean().optional(),
});

export const Reveal = z.strictObject({
  kind: z.enum(['none', 'name', 'dot_of_i']),
  word: Text(40).optional(),
  at: z.enum(['opening', 'ending']),
});

export const PartyMode = z.strictObject({
  idleReturnSeconds: z.number().int().min(5).max(3600),
  loop: z.boolean(),
});

/**
 * When it was, as a person wrote it on the back ("summer 1994"). The camera's own date stays beside it, in
 * `capturedAt`. `takenAt` says which of them counts.
 */
export const When = z.strictObject({
  /** Their words, kept as written. Without any, the days are from the name of the folder it was in. */
  words: Text(80).min(1).optional(),
  /** The first and last day the words could mean. None when they couldn't be read as a date. */
  days: z.strictObject({ from: z.iso.date(), to: z.iso.date() }).optional(),
});

/** What was found by looking at the picture, once, as it was added. Never worked out again. */
export const Look = z.strictObject({
  /** How sharp its sharpest places are. Only ever compared with photos taken near it. */
  sharp: z.number().nonnegative().max(1_000_000),
  /** What it looks like, in 64 bits, to find the same picture again. None when it is too plain to say. */
  mark: z
    .string()
    .regex(/^[0-9a-f]{16}$/)
    .optional(),
  /** A picture of a screen, not of a moment. */
  screenshot: z.boolean().optional(),
});

/** How loud a movie, a message or a song is, measured once. The file itself is never changed. */
export const Loud = z.strictObject({
  /** Its loudness as TV stations measure it (LUFS). None when nothing can be heard in it. */
  lufs: z.number().min(-100).max(20).optional(),
  /** Its highest peak, in dB. */
  peak: z.number().min(-120).max(40).optional(),
  /** Nobody talks in it, as far as can be told: only hiss or wind. It is never made louder. */
  even: z.boolean().optional(),
  /** It is first heard after this many seconds. None when that is at once, and for a movie. */
  from: z.number().nonnegative().max(1_000_000).optional(),
  /** After this many seconds it is only a trace of itself: a song that fades, or its last note ringing. */
  thins: z.number().nonnegative().max(1_000_000).optional(),
  /** After this many seconds nothing is heard any more. None when it is heard to its very end. */
  until: z.number().nonnegative().max(1_000_000).optional(),
  /**
   * When whoever talks in a movie stops for a moment, in seconds, as far into it as the part that plays by
   * itself may reach: there it can end without cutting off a word. Empty when nobody does.
   */
  pauses: z.array(z.number().nonnegative().max(100)).max(200).optional(),
});

/** When somebody would tap along with a song, found once: every beat, in seconds, and those that begin a bar. */
export const Beat = z.strictObject({
  /** Empty when it has none to tap along with. */
  at: z.array(z.number().nonnegative().max(1000)).max(6000),
  bars: z.array(z.number().nonnegative().max(1000)).max(6000),
});

export const Asset = z.strictObject({
  id: Id,
  type: z.enum(['image', 'video', 'audio']),
  path: BoxPath,
  /** The file's name when it was added, for the person's own reference. */
  originalName: Text(260).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationSec: z.number().nonnegative().optional(),
  capturedAt: z.iso.datetime({ offset: true }).optional(),
  dateSource: DateSource,
  when: When.optional(),
  look: Look.optional(),
  loud: Loud.optional(),
  /** For a song of the family's own. */
  beat: Beat.optional(),
  /** Undated photos with the same number came together. Never the name of the folder they were in. */
  bundle: z.number().int().nonnegative().max(1_000_000).optional(),
  /** SHA-256 of the original file, lowercase hex. Finds duplicates (G6). */
  contentHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export const Group = z.strictObject({
  id: Id,
  parentId: Id.nullable(),
  transform: Transform,
});

export const Chapter = z.strictObject({
  id: Id,
  groupId: Id,
  order: z.number().int().nonnegative(),
  title: Text(120),
  /** The title is a person's own words: the builder never writes over it. */
  named: z.boolean().optional(),
  subtitle: Text(120).optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  mood: Mood,
  /** This part of the life has a favorite of its own; without one, the story's draws it too. */
  favoriteId: Id.optional(),
  /** That favorite's two colors in this part, where they aren't those in `dress.teams`: another school, another team. */
  colors: z.tuple([Color, Color]).optional(),
});

export const Back = z.strictObject({
  note: Text(4000).optional(),
  author: Text(80).optional(),
  writtenAt: z.iso.date().optional(),
  voiceAssetId: Id.optional(),
  /** Shown during Watch and in the TV video. One choice covers both (invariant 1). */
  inStory: z.boolean(),
});

/**
 * A voice over the show (Phase 3g): somebody talks while the story goes on. It goes with the print the camera had
 * come to when they began, wherever that is told.
 */
export const VoiceOver = z.strictObject({
  id: Id,
  voiceAssetId: Id,
  /** None before the first print. */
  nodeId: Id.optional(),
  /** They began so many seconds after the camera came there, or after the beginning. */
  afterSec: z.number().nonnegative().max(3600),
});

const NodeBase = {
  id: Id,
  groupId: Id,
  chapterId: Id.optional(),
  transform: Transform,
  /** 90° turns the person chose. The original file is never changed. */
  quarterTurns: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  caption: Text(200).optional(),
  back: Back.optional(),
  /** True when the person placed it by hand; the builder leaves it where it is. */
  pinned: z.boolean().optional(),
  /** Prints in the same series play as a flip-through (ST2). */
  seriesId: Id.optional(),
  /** Two prints shown together as "then and now" (ST2). */
  pairId: Id.optional(),
};

const PrintBase = {
  ...NodeBase,
  /**
   * The print it lies under, in a stack that is one photo in the story. `null` when a person took it out of
   * a stack: it is a print of its own, for good.
   */
  under: Id.nullable().optional(),
  /** Picked by a person to be shown longer. */
  picked: z.boolean().optional(),
  /**
   * What a person said as they looked through the photos with a moment of their own: this one is `kept`, or it was
   * `passed` over for another. One that was passed over is never chosen again by itself.
   */
  seen: z.enum(['kept', 'passed']).optional(),
  /**
   * Only while it is out of the story: the camera stopped at it until it was left out, and does again once it is put
   * back. `false` when it did in the story, but not in what somebody had seen of it (`camera.told`).
   */
  hadStop: z.boolean().optional(),
};

const Focal = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

export const PhotoNode = z.strictObject({
  ...PrintBase,
  kind: z.literal('photo'),
  assetId: Id,
  focal: Focal.optional(),
});

export const VideoNode = z.strictObject({
  ...PrintBase,
  kind: z.literal('video'),
  assetId: Id,
  videoPart: z
    .strictObject({ startSec: z.number().nonnegative(), endSec: z.number().positive() })
    .refine((p) => p.endSec > p.startSec, 'endSec must be after startSec')
    .optional(),
  /** Its own sound is off: only wind, or words that are nobody's business. */
  silent: z.boolean().optional(),
});

export const NoteNode = z.strictObject({
  ...NodeBase,
  kind: z.literal('note'),
  text: Text(600),
  style: z.enum(['chapter_card', 'note']),
});

export const Node = z.discriminatedUnion('kind', [PhotoNode, VideoNode, NoteNode]);

export const Pose = z.strictObject({
  x: Finite,
  y: Finite,
  zoom: z.number().positive().max(1_000_000),
  rotationDeg: Finite,
});

export const StopTarget = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('node'), nodeId: Id }),
  z.strictObject({ kind: z.literal('group'), groupId: Id }),
  z.strictObject({ kind: z.literal('overview') }),
  z.strictObject({ kind: z.literal('pose'), pose: Pose }),
]);

export const EasingName = z.enum(['gentle', 'drift', 'settle', 'linear']);
export const CubicBezier = z.tuple([
  z.number().min(0).max(1),
  Finite,
  z.number().min(0).max(1),
  Finite,
]);

export const Stop = z.strictObject({
  id: Id,
  target: StopTarget,
  holdSec: z.number().nonnegative().max(600),
  transitionSec: z.number().nonnegative().max(120),
  easing: z.union([EasingName, CubicBezier]),
  /**
   * It is only here because somebody asked for this print: they wrote on it, chose its scene or picked it. It
   * goes when that is taken back, and nobody else had to make room for it.
   */
  asked: z.boolean().optional(),
});

export const Camera = z.strictObject({
  stops: z.array(Stop).max(5000),
  ending: z.enum(['open_horizon', 'gentle_settle', 'big_finish']),
  endingSec: z.number().nonnegative().max(120),
  /** How long the story is to be, in minutes, once somebody chose it. Without it, up to eight. */
  minutes: z.number().int().min(1).max(60).optional(),
  /**
   * What somebody saw who changed something while they watched, in this look: the prints that had a moment of their
   * own, and those that only lay there. The same ones stay, so that leaving one out never takes or brings another.
   */
  told: z
    .strictObject({ look: Id, moments: z.array(Id).max(5000), beside: z.array(Id).max(5000) })
    .optional(),
});

const ProjectShape = z.strictObject({
  schemaVersion: z.literal(1),
  projectId: z.uuid(),
  seed: z.number().int().min(0).max(0xffffffff),
  meta: Meta,
  theme: ThemeRef,
  reveal: Reveal,
  partyMode: PartyMode,
  assets: z.array(Asset).max(100_000),
  groups: z.array(Group).max(10_000),
  chapters: z.array(Chapter).max(1_000),
  nodes: z.array(Node).max(100_000),
  camera: Camera,
  voiceOvers: z.array(VoiceOver).max(200).optional(),
});

type ProjectData = z.infer<typeof ProjectShape>;

/** Checks the links between parts of a project; the JSON Schema can't express these. */
export function crossCheck(p: ProjectData, ctx: z.RefinementCtx<ProjectData>): void {
  const issue = (message: string, path: (string | number)[]) =>
    ctx.addIssue({ code: 'custom', message, path });

  const unique = <T extends { id: string }>(items: T[], name: string) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      if (seen.has(item.id)) issue(`duplicate ${name} id "${item.id}"`, [name, i, 'id']);
      seen.add(item.id);
    });
    return seen;
  };

  const assetIds = unique(p.assets, 'assets');
  const groupIds = unique(p.groups, 'groups');
  const chapterIds = unique(p.chapters, 'chapters');
  const nodeIds = unique(p.nodes, 'nodes');
  unique(p.camera.stops, 'stops');

  const assetType = new Map(p.assets.map((a) => [a.id, a.type]));

  p.theme.songs?.forEach((id, i) => {
    // One that comes with the app is no asset, and an app that doesn't have it leaves it out.
    if (!id.includes('/') && assetType.get(id) !== 'audio') {
      issue(`song "${id}" must be an audio asset`, ['theme', 'songs', i]);
    }
  });

  p.assets.forEach((a, i) => {
    const days = a.when?.days;
    if (days && days.to < days.from)
      issue(`asset "${a.id}" ends before it starts`, ['assets', i, 'when', 'days', 'to']);
  });

  // Groups: parents exist and there are no loops.
  const parent = new Map(p.groups.map((g) => [g.id, g.parentId]));
  p.groups.forEach((g, i) => {
    if (g.parentId !== null && !groupIds.has(g.parentId)) {
      issue(`group "${g.id}" has unknown parent "${g.parentId}"`, ['groups', i, 'parentId']);
    }
    const visited = new Set<string>([g.id]);
    let up = g.parentId;
    while (up !== null && up !== undefined) {
      if (visited.has(up)) {
        issue(`group "${g.id}" is inside itself`, ['groups', i, 'parentId']);
        break;
      }
      visited.add(up);
      up = parent.get(up) ?? null;
    }
  });

  p.chapters.forEach((c, i) => {
    if (!groupIds.has(c.groupId))
      issue(`chapter "${c.id}" has unknown group`, ['chapters', i, 'groupId']);
    if (c.startDate && c.endDate && c.endDate < c.startDate) {
      issue(`chapter "${c.id}" ends before it starts`, ['chapters', i, 'endDate']);
    }
  });

  // Stacks are one print deep: what lies under a print has nothing under it.
  const onTop = new Set(p.nodes.flatMap((n) => (n.kind !== 'note' && !n.under ? [n.id] : [])));

  p.nodes.forEach((n, i) => {
    if (n.kind !== 'note' && n.under && !onTop.has(n.under)) {
      issue(`node "${n.id}" lies under no print on top`, ['nodes', i, 'under']);
    }
    if (!groupIds.has(n.groupId))
      issue(`node "${n.id}" has unknown group`, ['nodes', i, 'groupId']);
    if (n.chapterId !== undefined && !chapterIds.has(n.chapterId)) {
      issue(`node "${n.id}" has unknown chapter`, ['nodes', i, 'chapterId']);
    }
    if (n.kind === 'photo' || n.kind === 'video') {
      const want = n.kind === 'photo' ? 'image' : 'video';
      const got = assetType.get(n.assetId);
      if (got === undefined) issue(`node "${n.id}" has unknown asset`, ['nodes', i, 'assetId']);
      else if (got !== want)
        issue(`node "${n.id}" needs an ${want} asset, not ${got}`, ['nodes', i, 'assetId']);
    }
    const voice = n.back?.voiceAssetId;
    if (voice !== undefined && assetType.get(voice) !== 'audio') {
      issue(`node "${n.id}" voice must be an audio asset`, ['nodes', i, 'back', 'voiceAssetId']);
    }
  });

  // Its print may be gone from the box by now: the voice stays all the same.
  unique(p.voiceOvers ?? [], 'voiceOvers');
  p.voiceOvers?.forEach((v, i) => {
    if (assetType.get(v.voiceAssetId) !== 'audio') {
      issue(`voice "${v.id}" must be an audio asset`, ['voiceOvers', i, 'voiceAssetId']);
    }
  });

  p.camera.stops.forEach((s, i) => {
    const t = s.target;
    if (t.kind === 'node' && !nodeIds.has(t.nodeId)) {
      issue(`stop "${s.id}" points at unknown node`, ['camera', 'stops', i, 'target']);
    }
    if (t.kind === 'group' && !groupIds.has(t.groupId)) {
      issue(`stop "${s.id}" points at unknown group`, ['camera', 'stops', i, 'target']);
    }
  });

  if (!assetIds.size && p.nodes.some((n) => n.kind !== 'note')) {
    issue('prints need assets', ['assets']);
  }
}

export const Project = ProjectShape.superRefine(crossCheck);

export type Project = z.infer<typeof Project>;
export type Dress = z.infer<typeof Dress>;
export type Transform = z.infer<typeof Transform>;
export type Asset = z.infer<typeof Asset>;
export type When = z.infer<typeof When>;
export type Look = z.infer<typeof Look>;
export type Loud = z.infer<typeof Loud>;
export type Beat = z.infer<typeof Beat>;
export type Group = z.infer<typeof Group>;
export type Chapter = z.infer<typeof Chapter>;
export type Back = z.infer<typeof Back>;
export type VoiceOver = z.infer<typeof VoiceOver>;
export type Node = z.infer<typeof Node>;
export type PhotoNode = z.infer<typeof PhotoNode>;
export type VideoNode = z.infer<typeof VideoNode>;
export type NoteNode = z.infer<typeof NoteNode>;
export type Pose = z.infer<typeof Pose>;
export type Stop = z.infer<typeof Stop>;
export type StopTarget = z.infer<typeof StopTarget>;
export type Camera = z.infer<typeof Camera>;
export type Occasion = z.infer<typeof Occasion>;
export type Mood = z.infer<typeof Mood>;
export type EasingName = z.infer<typeof EasingName>;
export type DateSource = z.infer<typeof DateSource>;

/** The JSON Schema for tools outside TypeScript (Rust, agents). Links are checked only in code. */
export const ProjectForJsonSchema = ProjectShape;
