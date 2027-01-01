/**
 * Makes the pictures for Real, the last thing a keepsake can be made of (`docs/phases/phase-real.md`): each shape is
 * built in code (`shapes/`), and every ray of light is followed here, once, on a graphics card. Families get only the
 * finished pictures.
 *
 *     node scripts/real/make.ts <name…>                 makes them, where the app finds them
 *     node scripts/real/make.ts <name…> --look=<folder>  only a quick look at them, on the floor they lie on
 *
 * A name is as in `pictures.ts`, such as `trumpet/bell`; `trumpet/` is all of a favorite's. `guitar/all` is one picture
 * with all of the sheet's own drawings on it, made solid of what `things/guitar.ts` says; for a look `guitar/all/pick`
 * is one of them, and `--pieces` tells what each piece of it was found to be.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { TALL } from '../../packages/engine/src/index.ts';
import {
  cutOf,
  dressed,
  FAVORITES,
  type Favorite,
  type FavoritePicture,
  jointed,
  peopleOf,
  realTurns,
} from '../../packages/themes/src/index.ts';
import { MADE_HERE, type Picture } from './pictures.ts';
import type { SolidAsk } from './solid.ts';
import type { Of } from './stuffs.ts';
import { type Look, lookOf, type Things } from './things.ts';
import type { Ask, Sheet } from './trace.ts';

/** The ways somebody's hair can be worn. */
const WORN = ['short', 'medium', 'long', 'up'] as const;

/** What `trace.ts` is called in the page. */
declare const real: typeof import('./trace.ts');

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const shape = (file: string) =>
  readFileSync(new URL(`./shapes/${file}`, import.meta.url), 'utf8').replaceAll('\r', '');
/** A line `//+file` in a scene stands for that file. */
const sceneOf = ({ scene: name, which = [0] }: Picture): string =>
  [
    shape('core.glsl'),
    // Which it is, for a scene that is many: the card takes far less time over one than over all of them.
    `#define KIND ${which[0]}`,
    shape(`${name}.glsl`).replace(/^\/\/\+(\S+)$/gm, (_all, file: string) => shape(file)),
    shape('trace.glsl'),
  ].join('\n');

/** What runs in the page, in one piece. */
async function program(): Promise<string> {
  const built = await build({
    root: ROOT,
    logLevel: 'error',
    configFile: false,
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL('./trace.ts', import.meta.url)),
        formats: ['iife'],
        name: 'real',
      },
    },
  });
  const [one] = Array.isArray(built) ? built : [built];
  if (!one || !('output' in one)) throw new Error('nothing was built');
  return one.output[0].code;
}

const PLACES = { stage: 0, room: 1, day: 2 };
const FLOORS = {
  stage: [0.3, 0.2, 0.13],
  room: [0.88, 0.8, 0.7],
  day: [0.29, 0.5, 0.2],
} as const;
/** A color from 0 to 1, as a screen shows it. */
const shown = (color: string) =>
  [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255) as unknown as readonly [
    number,
    number,
    number,
  ];
const solidScene = (place: Things['place'], floor?: string, cool = 0): string =>
  [
    shape('core.glsl'),
    // As the light on it is worked out: not as a screen counts it.
    floor
      ? `#define LAWN vec3(${shown(floor)
          .map((v) => (v ** 2.2 * 0.8).toFixed(4))
          .join(',')})`
      : '',
    `#define PLACE ${PLACES[place]}`,
    `#define COOLER ${cool.toFixed(2)}`,
    shape(`${place}.glsl`),
    place === 'day' ? 'vec3 floorOf(vec3 p){ return GRASS; }' : '',
    shape('solid.glsl'),
  ].join('\n');

/** How light each shade of somebody's own color is beside the first: on the finished picture they are whites. */
function rolesOf({ wears }: Favorite): SolidAsk['roles'] {
  const bright = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
      const v = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0.01);
  const all = [wears.skin, wears.team?.[0], wears.team?.[1], wears.hair?.colors];
  return all.flatMap((shades, i) =>
    (shades ?? []).map((color) => ({
      color,
      role: i + 1,
      light: Math.min(1.45, Math.max(0.5, bright(color) / bright(shades?.[0] as string))),
    })),
  );
}

/** Somebody with joints is an artist's wooden figure in their own clothes, whatever they do. */
const WOODEN: Look & { of: Of } = {
  of: {
    role1: 'bare rough=.38 coat=.55 size=17 deep=.03 way=90 tone=.42',
    // Between the fingers it is carved.
    '#1c0f0a': 'bare follows sinks much=-.6 role=1 tone=.42',
  },
  stands: true,
  views: 4,
  room: 5,
  dots: 1.15,
  rays: 260,
};

/** Drawn thinly on somebody, and a thing of its own all the same: the lines between fingers, chalk, drops of water. */
const THIN = ['#1c0f0a', '#fbf7ef', '#a9dcec'];
const thinOn = (p: FavoritePicture): number[] =>
  p.shapes.flatMap((s, i) => (THIN.includes(s.fill ?? s.stroke ?? '') ? [i] : []));

/** Every thing that belongs on a favorite's one picture: its name there, and what has to be followed for it. */
async function thingsOf(id: string, one?: string): Promise<{ name: string; ask: Ask }[]> {
  const fav = FAVORITES.find((f) => f.id === id);
  if (!fav) throw new Error(`there is no favorite called ${id}`);
  const things: Things = (await import(`./things/${id}.ts`)).default;
  const roles = rolesOf(fav);
  const { shape: runner } = fav.runner;
  const out: { name: string; ask: Ask }[] = [];
  // Everybody with joints is made of wood here, and whole ones are only for where nobody moves.
  const { pictures: all } = jointed(fav, true);
  /** Every piece of a body, and how long that body is on the picture of all of it that the runner's size is for. */
  const limbs = new Map(
    Object.entries(peopleOf(fav)).flatMap(([who, one]) => {
      const { pieces, nameOf } = cutOf(one);
      const still = runner.kind === 'thing' ? all[runner.picture] : undefined;
      const long = 'coat' in one && still ? Math.max(still.box[2], still.box[3]) : TALL;
      return pieces.map((q) => [nameOf(q, who), long] as const);
    }),
  );
  const wood = Object.keys(all).filter((name) => all[name] !== fav.pictures[name]);
  const pictures = Object.fromEntries(
    Object.entries(all).filter(([name, p]) => !(wood.includes(name) && p.real === 'nothing')),
  );
  /** Wood under their own clothes, and whatever the list says of this one piece. */
  const wooden = (name: string, male?: boolean): Look => {
    const { of, ...own } = lookOf({ ...things, of: {} }, name, male);
    return {
      ...WOODEN,
      ...(limbs.has(name) || name in locks ? {} : { dots: undefined }),
      ...own,
      of: { ...things.of, ...WOODEN.of, ...of },
    };
  };
  const bald = { ...fav, pictures, real: undefined, wears: { ...fav.wears, hair: undefined } };
  /** Hair that hangs from a head and swings: a picture of each piece of it, for each way it is worn. */
  const locks = Object.fromEntries(
    (['medium', 'long'] as const).flatMap((worn) => {
      const own = { ...fav, pictures, real: undefined };
      const all = dressed(own, { figure: fav.wears.figure, hair: { worn } }).pictures;
      return Object.entries(all).flatMap(([name, p]) =>
        /(^|-)hair\d$/.test(name) ? [[`${name}-${worn}`, p] as const] : [],
      );
    }),
  );
  for (const [name, p] of Object.entries({ ...pictures, ...locks })) {
    if (one ? name !== one : p.real) continue;
    const hangs = name in locks;
    const body = hangs ? TALL : limbs.get(name);
    const said = lookOf(things, name);
    const steps = runner.kind === 'thing' ? runner.steps : undefined;
    const runs =
      runner.kind === 'thing' &&
      [runner.picture, runner.ends, ...(steps?.pictures ?? []), ...(steps?.thrown ?? [])].includes(
        name,
      );
    const known =
      wood.includes(name) || hangs
        ? wooden(name)
        : // What is in somebody's hand turns with it. Whoever draws the line itself is seen from many more sides.
          realTurns(fav, name) === 'points' && !runs
          ? { views: 4, room: 5, stands: true, ...said }
          : said;
    const turns = hangs ? 'points' : realTurns(fav, name);
    const say: Look = {
      floats: runs && turns !== 'points',
      stands: runs && ['faces', 'tumbles', 'swings'].includes(runner.turns),
      ...known,
    };
    const [x, y, w, h] = say.box ?? p.box;
    const long = Math.max(w, h);
    const k = body ? fav.runner.size / body : runs ? fav.runner.size / long : 1;
    const dots = say.dots ?? (long <= 300 ? 1.2 : Math.min(0.8, 1500 / long)) * Math.min(1, k);
    const room = say.room ?? (say.stands || say.floats ? 6 : long * 0.17);
    const tip = runs ? runner.tip : ([0, 0] as const);
    // Turned about its tip, or seen from its other side, it needs as much room there.
    const far = Math.max(...[x, x + w].map((v) => Math.abs(v - tip[0])));
    const high = Math.max(...[y, y + h].map((v) => Math.abs(v - tip[1])));
    const round = Math.hypot(far, high) + room;
    const box: Ask['p']['box'] =
      turns === 'points'
        ? [tip[0] - round, tip[1] - round, round * 2, round * 2]
        : turns === 'faces'
          ? [tip[0] - far - room, y - room, (far + room) * 2, h + room * 2]
          : [x - room, y - room, w + room * 2, h + room * 2];
    const of = turns === 'points' ? (say.views ?? 16) : turns === 'faces' ? 2 : 1;
    const ask = (picture: typeof p, only?: number, { of: made, apart = [] }: Look = say): Ask => ({
      source: solidScene(things.place, say.floor, say.cool),
      p: {
        name: `${id}/all/${name}`,
        scene: 'solid',
        box,
        dots,
        views: only_ ? Math.min(only_, of) : of,
        of,
        ...(turns === 'faces' ? { faces: true } : {}),
        rays: rays || Math.ceil((say.rays ?? 200) / (look ? 2 : 1)),
        calm: say.calm ?? 0.12,
        bright: say.bright ?? 0.85,
        quality: 0.84,
        mask: true,
        floor: say.floor ? shown(say.floor) : FLOORS[things.place],
        png: Boolean(look),
      },
      solid: {
        picture: say.box ? { ...picture, box: [...say.box] } : picture,
        of: made ?? {},
        fine: Math.min(dots * 1.8, 2600 / (long + room * 2)),
        room,
        roles,
        tip,
        stands: Boolean(say.stands),
        floats: Boolean(say.floats || say.stands),
        apart: [...apart, ...(body ? thinOn(picture) : [])],
        ...(only ? { only } : {}),
      },
    });
    if (hangs) {
      out.push({ name, ask: ask(p, 4) });
      continue;
    }
    // A skirt is only there on the one who wears one.
    const drawn = (figure: 'female' | 'male') =>
      dressed(bald, { figure }).pictures[name] as typeof p | undefined;
    const both = p.shapes.some((s) => s.figure);
    const hers = drawn(both ? 'female' : (fav.wears.figure ?? 'female'));
    if (hers?.shapes.length) out.push({ name, ask: ask(hers) });
    const his = both ? drawn('male') : undefined;
    if (his?.shapes.length)
      out.push({
        name: `${name}-male`,
        ask: ask(
          his,
          undefined,
          wood.includes(name) ? wooden(name, true) : lookOf(things, name, true),
        ),
      });
    if (!p.head) continue;
    const own = { ...fav, pictures, real: undefined };
    const combed = (figure: 'female' | 'male' | undefined, worn: (typeof WORN)[number]) =>
      dressed(own, { figure, hair: { worn } }).pictures[name] as typeof p;
    for (const worn of WORN) {
      const first = both ? 'female' : fav.wears.figure;
      out.push({ name: `${name}-hair-${worn}`, ask: ask(combed(first, worn), 4) });
      // What he has on his head hides other hair than what she has on hers.
      if (both) out.push({ name: `${name}-hair-${worn}-male`, ask: ask(combed('male', worn), 4) });
    }
  }
  return out;
}

const args = process.argv.slice(2);
const look = args.find((a) => a.startsWith('--look='))?.slice(7);
const rays = Number(args.find((a) => a.startsWith('--rays='))?.slice(7) ?? 0);
const only_ = Number(args.find((a) => a.startsWith('--views='))?.slice(8) ?? 0);
const tells = args.includes('--pieces');
const names = args.filter((a) => !a.startsWith('--'));
const wanted = MADE_HERE.filter((p) =>
  names.some((n) => (n.endsWith('/') ? p.name.startsWith(n) : p.name === n)),
);
const whole = names.flatMap((n) => {
  const [id = '', all, one] = n.split('/');
  return all === 'all' ? [{ id, one }] : [];
});
if (!wanted.length && !whole.length) {
  console.log(`Which? ${MADE_HERE.map((p) => p.name).join(' ')}, or guitar/all`);
  process.exit(1);
}

const bytes = (url: string) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
const kb = (url = '') => (bytes(url).length / 1024).toFixed(0);

/** Puts a finished picture where the app finds it, and on the list of its folder. */
function keep(folder: string, name: string, dots: number, made: Sheet): void {
  const home = join(ROOT, folder === 'materials' ? 'materials' : `favorites/${folder}/real`);
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, `${name}.webp`), bytes(made.picture));
  const mask = join(home, `${name}.mask.webp`);
  if (made.mask) writeFileSync(mask, bytes(made.mask));
  else rmSync(mask, { force: true });
  const list = join(home, 'pictures.json');
  let all: Record<string, unknown> = {};
  try {
    all = JSON.parse(readFileSync(list, 'utf8'));
  } catch {
    // The first of this folder.
  }
  const { views, names } = made;
  all[name] = { dots, views, ...(names ? { names } : {}), ...(made.mask ? { mask: true } : {}) };
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(list, `${JSON.stringify(sorted)}\n`);
}

function peek(name: string, made: Sheet): string {
  mkdirSync(look as string, { recursive: true });
  const file = join(look as string, `${name.replaceAll('/', '-')}.png`);
  writeFileSync(file, bytes(made.picture));
  return file;
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => console.log(m.text()));
  await page.addScriptTag({ content: await program() });
  const since = () => {
    const start = performance.now();
    return () => `${((performance.now() - start) / 1000).toFixed(0)} s`;
  };
  for (const p of wanted) {
    const took = since();
    const ask: Ask['p'] = {
      ...p,
      rays: rays || (look ? Math.ceil(p.rays / 6) : p.rays),
      views: p.views ? only_ || p.views : 1,
      of: p.views ?? 1,
      png: Boolean(look),
      dots: look ? p.dots * (p.lookAt ?? 1) : p.dots,
    };
    const made = await page.evaluate((a) => real.made(a), { source: sceneOf(p), p: ask });
    if (look) {
      console.log(peek(p.name, made), took());
      continue;
    }
    const [folder = '', name = ''] = p.name.split('/');
    keep(folder, name, p.dots, made);
    console.log(
      p.name,
      `${kb(made.picture)} KB`,
      made.mask ? `and ${kb(made.mask)} KB` : '',
      took(),
    );
  }
  for (const { id, one } of whole) {
    const took = since();
    const places: NonNullable<Sheet['names']> = {};
    let first = 0;
    const asks = await thingsOf(id, one);
    for (const { name, ask } of asks) {
      if (look) {
        const made = await page.evaluate((a) => real.made(a), ask);
        console.log(peek(`${id}/${name}`, made), took());
      } else {
        const many = await page.evaluate((a) => real.add(a), ask);
        places[name] = [first, many];
        first += many;
      }
      const pieces = await page.evaluate(() => real.pieces());
      if (tells) console.log(`  ${pieces.join('\n  ')}`);
      if (!pieces.length)
        console.log(`${id}/${name}: nothing solid. Only light? Then say "real": "light" there.`);
    }
    if (look) continue;
    const { quality } = (asks[0] as (typeof asks)[number]).ask.p;
    const made = await page.evaluate((p) => real.together(p), {
      quality,
      mask: true,
      dots: 1,
      png: false,
    });
    keep(id, 'all', 1, { ...made, names: places });
    console.log(
      `${id}/all`,
      `${asks.length} things, ${first} views,`,
      `${kb(made.picture)} KB`,
      made.mask ? `and ${kb(made.mask)} KB` : '',
      took(),
    );
  }
} finally {
  await browser.close();
}
