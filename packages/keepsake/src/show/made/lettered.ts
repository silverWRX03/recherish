/**
 * Words that are made of something: painted with a brush, or cut out of clay. The browser sets them first, as it sets
 * any others, and says where each letter stands; so every script comes out right, and one whose letters join, such as
 * Arabic, is one piece for each word. Then each letter is drawn once, large, and looked at as a brush would: how far
 * in from its edge every dot lies, and how far along it the brush has to go to get there from where it begins. What
 * it is made of says what color comes of that; how it appears is the same for all of them, stroke by stroke.
 */
import { clamp, rng } from '@recherish/engine';
import { canvasOf } from '../foil.ts';

/** One letter, or one word of a script whose letters join. */
export interface Letter {
  /** The picture of it: its size in dots, and how much of each dot is letter, 0..1. */
  w: number;
  h: number;
  covers: Float32Array;
  /** Dots to one of the world's units, and how many a letter of its size measures from line to line. */
  q: number;
  em: number;
  /** For whatever differs from one letter to the next. */
  seed: number;
  /** More than one letter in one go: a word in a joined script, or a small line under a title. */
  words: boolean;
  /** Not a letter, but what lies under some. */
  box: boolean;
  /** How it looks to a brush. */
  strokes: () => Strokes;
}

/** A letter as a brush sees it. All in squares of `every` dots. */
export interface Strokes {
  every: number;
  cols: number;
  rows: number;
  /** How far in from the edge, in dots; less than nothing outside. */
  inside: Float32Array;
  /** How far the brush has gone when it gets there, in dots, and all of its way. */
  along: Float32Array;
  way: number;
  /** Half as thick as its thickest stroke, in dots. */
  thick: number;
}

/** What it is made of: red, green, blue and how solid, 0..255, for each dot of a letter. It pauses now and then. */
export type Made = (letter: Letter, color: string, out: Uint8ClampedArray) => Generator<void>;

/** A letter where it stands in its title; or, with a `box`, what lies under some of them. */
export interface Set {
  text: string;
  box?: number;
  font: string;
  spacing: string;
  /** Its left end and the line it stands on, in the title's own measure. */
  x: number;
  y: number;
  wide: number;
  high: number;
  rtl: boolean;
  color: string;
}

interface Part {
  /** The letter by itself, as much of it as is there: only what changes is handed to the graphics card again. */
  picture: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  dots: ImageData;
  /** The same dots while it is being painted, and whether all of them are there. */
  coming?: Coming;
  whole: boolean;
  /** When each dot comes, 0..255 of the letter's own time. Words that are there from the start need none. */
  when: () => Uint8Array;
  /** Where it lies on the words' picture. */
  x: number;
  y: number;
}

/** A letter while it is painted. Only the dots the brush is just coming to are worked out anew. */
interface Coming {
  dots: ImageData;
  /** All that are any of the letter in the order they come, and where those of each moment begin among them. */
  order: Uint32Array;
  starts: Uint32Array;
  /** How far the brush was. */
  front: number;
}

/** Sorts the dots of a letter by when they come. */
function comingOf(dots: ImageData, when: Uint8Array): Coming {
  const { data, width, height } = dots;
  const starts = new Uint32Array(257);
  for (let i = 0; i < when.length; i++)
    if (data[i * 4 + 3])
      starts[(when[i] as number) + 1] = (starts[(when[i] as number) + 1] as number) + 1;
  for (let k = 1; k <= 256; k++) starts[k] = (starts[k] as number) + (starts[k - 1] as number);
  const next = starts.slice();
  const order = new Uint32Array(starts[256] as number);
  for (let i = 0; i < when.length; i++) {
    if (!data[i * 4 + 3]) continue;
    const k = when[i] as number;
    order[next[k] as number] = i;
    next[k] = (next[k] as number) + 1;
  }
  const none = new Uint8ClampedArray(data);
  for (let i = 3; i < none.length; i += 4) none[i] = 0;
  return { dots: new ImageData(none, width, height), order, starts, front: 0 };
}

const FAR = 1e6;

/** Whether it is read from the right, and whether there is more than one letter in it. */
interface Reads {
  rtl: boolean;
  words: boolean;
}

/** How a letter looks to a brush. */
function look(covers: Float32Array, w: number, h: number, reads: Reads): Strokes {
  // A letter this many squares high is fine enough: only its edge is done dot by dot.
  const every = Math.max(1, Math.round(h / 90));
  const [cols, rows] = [Math.ceil(w / every) + 1, Math.ceil(h / every) + 1];
  const cover = new Float32Array(cols * rows);
  for (let y = 0; y < h; y++) {
    const j = ((y / every) | 0) * cols;
    for (let x = 0; x < w; x++) {
      const n = j + ((x / every) | 0);
      cover[n] = (cover[n] as number) + (covers[y * w + x] as number);
    }
  }
  const share = 1 / (every * every);
  const on = new Uint8Array(cols * rows);
  for (let i = 0; i < on.length; i++) on[i] = (cover[i] as number) * share > 0.5 ? 1 : 0;
  const inside = new Float32Array(cols * rows);
  distances(on, cols, rows, inside);
  let thick = 0;
  for (const v of inside) thick = Math.max(thick, v);
  const along = new Float32Array(cols * rows).fill(FAR);
  const way = goAlong(inside, on, cols, rows, thick, reads, along);
  spread(along, on, cols, rows);
  for (let i = 0; i < inside.length; i++) {
    inside[i] = (inside[i] as number) * every;
    along[i] = (along[i] as number) * every;
  }
  return { every, cols, rows, inside, along, way: way * every, thick: Math.max(thick * every, 1) };
}

/** To the nearest edge from each square, inside it and, less than nothing, outside. */
function distances(on: Uint8Array, cols: number, rows: number, out: Float32Array): void {
  // With a square of room all round, so that none has to be asked whether it is still on the picture.
  const wide = cols + 2;
  const d = new Float32Array(wide * (rows + 2));
  for (const which of [1, 0]) {
    // Past the picture's end there is nothing.
    d.fill(which ? 0 : FAR);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        d[(y + 1) * wide + x + 1] = on[y * cols + x] === which ? FAR : 0;
    for (const way of [1, -1]) {
      for (let j = 0; j < rows; j++) {
        const row = (way > 0 ? j + 1 : rows - j) * wide;
        for (let i = 0; i < cols; i++) {
          const n = row + (way > 0 ? i + 1 : cols - i);
          const was = d[n] as number;
          if (!was) continue;
          const before = Math.min(d[n - way] as number, d[n - way * wide] as number) + 1;
          const slant =
            Math.min(d[n - way * (wide + 1)] as number, d[n - way * (wide - 1)] as number) +
            Math.SQRT2;
          d[n] = Math.min(was, before, slant);
        }
      }
    }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const v = d[(y + 1) * wide + x + 1] as number;
        if (on[i] === which) out[i] = which ? v - 0.5 : 0.5 - v;
      }
  }
}

/**
 * How far it is to each square from where a brush would begin, along the middle of the strokes: from the top left, or
 * from the right for what is read from there. A dot or an accent comes after what it belongs to. How far it is in all.
 */
function goAlong(
  inside: Float32Array,
  on: Uint8Array,
  cols: number,
  rows: number,
  thick: number,
  { rtl, words }: Reads,
  out: Float32Array,
): number {
  // Its pieces, the largest of them first.
  const piece = new Int32Array(cols * rows).fill(-1);
  const pieces: { size: number; first: number }[] = [];
  const stack: number[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || (piece[i] as number) >= 0) continue;
    const n = pieces.length;
    let [size, first, best] = [0, i, Number.POSITIVE_INFINITY];
    piece[i] = n;
    stack.push(i);
    while (stack.length) {
      const at = stack.pop() as number;
      size++;
      const [x, y] = [at % cols, (at / cols) | 0];
      const early = rtl ? (cols - x) * 1.2 + y * 0.35 : x * 0.55 + y;
      // Not at the very edge, or the way would begin beside the stroke.
      const cost = early + ((inside[at] as number) > thick * 0.45 ? 0 : cols + rows);
      if (cost < best) [best, first] = [cost, at];
      for (const to of [at - 1, at + 1, at - cols, at + cols]) {
        if (to < 0 || to >= on.length || !on[to] || (piece[to] as number) >= 0) continue;
        if ((to === at - 1 && x === 0) || (to === at + 1 && x === cols - 1)) continue;
        piece[to] = n;
        stack.push(to);
      }
    }
    if (size > 2) pieces.push({ size, first });
    else pieces.push({ size, first: -1 });
  }
  const across = (p: { first: number }) => (rtl ? -1 : 1) * (p.first % cols);
  const order = pieces
    .filter((p) => p.first >= 0)
    .sort((a, b) => (words ? across(a) - across(b) : b.size - a.size));
  let gone = 0;
  for (const { first } of order) {
    // Buckets of places by how far they are: hundreds of times quicker than sorting them.
    const buckets: number[][] = [[first]];
    out[first] = gone;
    let last = gone;
    for (let n = 0; n < buckets.length; n++) {
      for (const at of buckets[n] ?? []) {
        const here = out[at] as number;
        if (Math.floor((here - gone) * 2) < n) continue;
        last = Math.max(last, here);
        const x = at % cols;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || x + dx < 0 || x + dx >= cols) continue;
            const to = at + dy * cols + dx;
            if (to < 0 || to >= on.length || !on[to]) continue;
            // The middle of a stroke is quicker than its edge: that way the front stays square to it.
            const slow = 1 + 0.5 * (1 - Math.min(1, (inside[to] as number) / thick)) ** 2;
            const there = here + (dx && dy ? Math.SQRT2 : 1) * slow;
            if (there >= (out[to] as number) - 1e-3) continue;
            out[to] = there;
            const k = Math.floor((there - gone) * 2);
            const bucket = buckets[k];
            if (bucket) bucket.push(to);
            else {
              while (buckets.length < k) buckets.push([]);
              buckets[k] = [to];
            }
          }
      }
    }
    gone = last + thick;
  }
  return Math.max(gone, 1);
}

/** A little past the edge, too: the edge itself is finer than the squares. */
function spread(along: Float32Array, on: Uint8Array, cols: number, rows: number): void {
  for (let turn = 0; turn < 3; turn++) {
    const was = along.slice();
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (on[i] || (was[i] as number) < FAR) continue;
        let [sum, n] = [0, 0];
        for (const to of [x ? i - 1 : i, x < cols - 1 ? i + 1 : i, i - cols, i + cols]) {
          const v = was[to];
          if (v === undefined || v >= FAR) continue;
          sum += v;
          n++;
        }
        if (n) along[i] = sum / n;
      }
  }
}

/** Reads one of a letter's fields at a dot of its picture. */
export function reader(
  { every, cols, rows }: Strokes,
  field: Float32Array,
): (x: number, y: number) => number {
  return (x, y) => {
    const u = clamp((x + 0.5) / every - 0.5, 0, cols - 1.001);
    const v = clamp((y + 0.5) / every - 0.5, 0, rows - 1.001);
    const [i, j] = [u | 0, v | 0];
    const [a, b] = [u - i, v - j];
    const p = j * cols + i;
    const top = (field[p] as number) * (1 - a) + (field[p + 1] as number) * a;
    const low = (field[p + cols] as number) * (1 - a) + (field[p + cols + 1] as number) * a;
    return top * (1 - b) + low * b;
  };
}

// ---- Where the browser set them -------------------------------------------------------------------------

const fontOf = (s: CSSStyleDeclaration) =>
  `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
/** `rgb(1, 2, 3)`, as the browser says it, the way the sheets do. */
const hexed = (color: string) =>
  `#${(color.match(/[\d.]+/g) ?? ['0', '0', '0'])
    .slice(0, 3)
    .map((v) => Math.round(Number(v)).toString(16).padStart(2, '0'))
    .join('')}`;
let probe: CanvasRenderingContext2D | undefined;

function measured(text: string, font: string, spacing = '0px'): TextMetrics {
  probe ??= document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
  probe.font = font;
  probe.letterSpacing = spacing;
  return probe.measureText(text);
}

/** The line a letter stands on: the browser keeps the same room above and below each. */
function footOf(font: string, top: number, high: number): number {
  const m = measured('H', font);
  return top + (high + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
}

/** Where some of the title's letters stand: each an element of its own, laid out but not moved yet. */
export function setLetters(all: readonly HTMLElement[]): Set[] {
  const styles = new Map<Element, CSSStyleDeclaration>();
  return all.flatMap((e) => {
    const home = e.closest('b, em') ?? e;
    let s = styles.get(home);
    if (!s) {
      s = getComputedStyle(home);
      styles.set(home, s);
    }
    const text = e.textContent ?? '';
    if (!text.trim()) return [];
    const font = fontOf(s);
    const [left, top] = [e.offsetLeft, e.offsetTop];
    const pad =
      e === home
        ? [s.paddingLeft, s.paddingTop, s.paddingRight, s.paddingBottom].map(Number.parseFloat)
        : [0, 0, 0, 0];
    const [l, t, r, b] = pad as [number, number, number, number];
    const high = e.offsetHeight - t - b;
    const said = s.textTransform === 'uppercase' ? text.toLocaleUpperCase() : text;
    const spacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
    const room = e.offsetWidth - l - r;
    // The small line's box is as wide as the title over it, and its words stand in the middle of that.
    const wide = e === home ? Math.min(room, measured(said, font, spacing).width) : room;
    return {
      text: said,
      font,
      spacing,
      x: left + l + (room - wide) / 2,
      y: footOf(font, top + t, high),
      wide,
      high: Number.parseFloat(s.fontSize),
      rtl: getComputedStyle(e).direction === 'rtl' || /[\p{sc=Arabic}\p{sc=Hebrew}]/u.test(text),
      color: hexed(s.color),
    };
  });
}

// ---- Making them ------------------------------------------------------------------------------------------

/** Where a letter's picture lies in the title's own measure: what leans or has a tail reaches out of its box. */
interface Spot {
  x: number;
  y: number;
  /** In dots. */
  w: number;
  h: number;
  /** How far in the letter itself begins, and how far down it stands. */
  room: number;
  foot: number;
}

function spotOf(set: Set, q: number): Spot | null {
  const room = set.high * 0.34;
  const [above, tall] = set.box === undefined ? [1.25, 1.85] : [1.3, 1.6];
  const [w, h] = [Math.ceil((set.wide + room * 2) * q), Math.ceil(set.high * tall * q)];
  if (w * h > 6e6 || w < 2 || h < 2) return null;
  return { x: set.x - room, y: set.y - set.high * above, w, h, room, foot: set.high * above };
}

/** The picture of a letter, and how it looks to a brush. */
function drawn(set: Set, { w, h, room, foot }: Spot, q: number, seed: number): Letter {
  const [, g] = canvasOf(w, h);
  g.scale(q, q);
  g.fillStyle = '#000';
  if (set.box === undefined) {
    g.font = set.font;
    g.letterSpacing = set.spacing;
    g.direction = set.rtl ? 'rtl' : 'ltr';
    g.textAlign = 'left';
    g.fillText(set.text, room, foot);
  } else {
    // One broad stroke, leaning as the browser's own box does.
    const [top, lean] = [foot - set.high, (set.high * set.box) / 2];
    g.beginPath();
    g.moveTo(room + lean, top);
    g.lineTo(room + set.wide + lean, top);
    g.lineTo(room + set.wide - lean, foot);
    g.lineTo(room - lean, foot);
    g.fill();
  }
  const { data } = g.getImageData(0, 0, w, h);
  const covers = new Float32Array(w * h);
  for (let i = 0; i < covers.length; i++) covers[i] = (data[i * 4 + 3] as number) / 255;
  const words = set.box === undefined && [...set.text].length > 1;
  let strokes: Strokes | undefined;
  return {
    w,
    h,
    covers,
    q,
    em: set.high * q,
    seed,
    words,
    box: set.box !== undefined,
    strokes: () => {
      strokes ??= look(covers, w, h, { rtl: set.rtl, words });
      return strokes;
    },
  };
}

/** How ragged the front of what is being painted is, as a share of a letter's time. */
const SOFT = 0.16;

/** One letter of it: when it comes, and once it is made what there is of it. */
interface Turn {
  set: Set;
  spot: Spot;
  /** When it begins and how long it takes, as shares of the whole. */
  from: number;
  takes: number;
  part?: Part | undefined;
}

interface Making {
  /** Dots to each of the title's own. */
  q: number;
  made: Made;
  seed: number;
  /** Each letter begins before the one before it is done: this much. */
  overlap?: number;
  /** Nobody sees them come. */
  there?: boolean;
  /** Each is a piece that is set down and pressed on, and not painted stroke by stroke. */
  pressed?: boolean;
}

/** Some words as one picture, that comes letter by letter. */
export class Lettered {
  /** The words' picture, to be laid into the title. */
  readonly e = document.createElement('div');
  private readonly turns: Turn[] = [];
  private readonly sizes: (HTMLCanvasElement | null)[] = [null, null, null, null];
  private readonly g: CanvasRenderingContext2D;
  /** One of the words' dots, as a share of the title's own measure. */
  private readonly dot: readonly [x: number, y: number];
  private readonly q: number;
  private readonly made: Made;
  private readonly seed: number;
  private readonly there: boolean;
  private readonly pressed: boolean;
  private readonly at: readonly [x: number, y: number];
  private shown = '';

  constructor(
    sets: readonly Set[],
    { q, made, seed, overlap = 2.6, there = false, pressed = false }: Making,
  ) {
    this.there = there;
    this.pressed = pressed;
    this.q = q;
    this.made = made;
    this.seed = seed % 8191;
    const all = sets.flatMap((set) => {
      const spot = spotOf(set, q);
      return spot ? [{ set, spot }] : [];
    });
    const [x0, y0] = [
      Math.min(0, ...all.map((a) => a.spot.x)),
      Math.min(0, ...all.map((a) => a.spot.y)),
    ];
    const x1 = Math.max(1, ...all.map((a) => a.spot.x + a.spot.w / q));
    const y1 = Math.max(1, ...all.map((a) => a.spot.y + a.spot.h / q));
    this.at = [x0, y0];
    const [canvas, g] = canvasOf((x1 - x0) * q, (y1 - y0) * q);
    this.g = g;
    this.sizes[0] = canvas;
    this.dot = [(x1 - x0) / canvas.width, (y1 - y0) / canvas.height];
    this.e.className = 'show-lettered';
    // Moved there and not laid there: drawn into a canvas, as for the TV video, Edge forgets where one was laid.
    this.e.style.cssText = `left:0;top:0;transform:translate(${x0}px,${y0}px);width:${(x1 - x0).toFixed(2)}px;height:${(y1 - y0).toFixed(2)}px`;
    this.e.append(canvas);
    // A word takes as long as its letters do, and what lies under some words is there before them.
    const lasts = all.map((a) =>
      a.set.box === undefined ? Math.max(1, [...a.set.text].length * 0.55) : 0.6,
    );
    const sum = lasts.reduce((a, b) => a + b, 0) + overlap - 1;
    let from = 0;
    for (const [n, one] of all.entries()) {
      const long = lasts[n] as number;
      this.turns.push({ ...one, from: from / sum, takes: (long + overlap - 1) / sum });
      from += long;
    }
  }

  /** Makes them one after another, a little at a time. */
  *make(): Generator<void, void> {
    for (const [n, turn] of this.turns.entries()) {
      const { set, spot } = turn;
      if (turn.part) continue;
      const letter = drawn(set, spot, this.q, this.seed + n * 17);
      yield;
      const [picture, g] = canvasOf(letter.w, letter.h);
      const dots = g.createImageData(letter.w, letter.h);
      yield* this.made(letter, set.color, dots.data);
      g.putImageData(dots, 0, 0);
      picture.className = 'show-letter';
      [picture.style.width, picture.style.height] = [`${letter.w}px`, `${letter.h}px`];
      yield;
      let when = this.there || this.pressed ? undefined : cameWhen(letter);
      turn.part = {
        picture,
        g,
        dots,
        whole: true,
        when: () => {
          when ??= cameWhen(letter);
          return when;
        },
        x: Math.round((spot.x - this.at[0]) * this.q),
        y: Math.round((spot.y - this.at[1]) * this.q),
      };
      yield;
    }
  }

  /** Whether all are made that are seen `k` of the way through, 0..1. */
  has(k: number): boolean {
    return this.shown === (k >= 1 ? 'all' : '-') || this.turns.every((q) => q.part || q.from >= k);
  }

  /** As much of it as is there by now, 0..1, for being seen so many times smaller than it was made. */
  draw(k: number, size: number): void {
    const now = k >= 1 ? 'all' : (Math.round(k * 400) / 400).toFixed(4);
    if (now !== this.shown) {
      // Somebody went back to where they came.
      if (!this.has(k)) for (const _ of this.make()) if (this.has(k)) break;
      this.shown = now;
      for (const turn of this.turns) this.come(turn, now === 'all' ? 1 : Number(now));
      for (const [n, e] of this.sizes.entries()) if (n && e) e.remove();
      this.sizes.fill(null, 1);
      if (now === 'all') this.finish();
    }
    // While they come each is a picture of its own, and after that all of them are one.
    const wanted =
      now === 'all'
        ? this.sized(clamp(Math.floor(Math.log2(this.q / Math.max(size, 1e-3))), 0, 3))
        : null;
    for (const e of this.sizes) if (e) e.style.display = e === wanted ? '' : 'none';
  }

  /** All of them laid into one picture. They aren't needed any more, unless somebody goes back to where they came. */
  private finish(): void {
    const { g } = this;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    for (const turn of this.turns) {
      const p = turn.part;
      if (p) g.drawImage(p.picture, p.x, p.y);
      p?.picture.remove();
      turn.part = undefined;
    }
  }

  /** Far away, a picture made smaller shimmers less. */
  private sized(level: number): HTMLCanvasElement {
    const had = this.sizes[level];
    if (had) return had;
    const from = this.sized(level - 1);
    const [half, g] = canvasOf(from.width / 2, from.height / 2);
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, half.width, half.height);
    this.e.append(half);
    this.sizes[level] = half;
    return half;
  }

  /** One letter, `k` of the way through all of them. */
  private come({ part: p, from, takes }: Turn, k: number): void {
    const own = clamp((k - from) / takes, 0, 1);
    if (!p || own <= 0) {
      if (p) p.picture.style.display = 'none';
      return;
    }
    const { picture: e } = p;
    if (!e.parentNode) {
      // Whatever comes later lies over what was there before it.
      const after = this.turns.find((q) => q.from > from && q.part?.picture.parentNode);
      this.e.insertBefore(e, after?.part?.picture ?? null);
    }
    e.style.display = '';
    const { size, down, clear } = this.pressed ? pressed(own) : LYING;
    const x = p.x + (e.width * (1 - size)) / 2;
    const y = p.y + e.height * (0.55 * (1 - size) - (1 - down) * 0.1);
    const [w, h] = this.dot;
    e.style.transform = `translate(${(x * w).toFixed(3)}px,${(y * h).toFixed(3)}px) scale(${w * size},${h * size})`;
    e.style.opacity = clear < 1 ? clear.toFixed(3) : '';
    if (this.pressed) return;
    if (own >= 1) {
      if (!p.whole) p.g.putImageData(p.dots, 0, 0);
      p.whole = true;
      return;
    }
    const { data } = p.dots;
    p.coming ??= comingOf(p.dots, p.when());
    const { order, starts, dots, front: was } = p.coming;
    const front = own * (1 + SOFT) * 255;
    // From where not everything was there yet, to where nothing is; the other way round for somebody who goes back.
    const first = clamp(Math.floor(Math.min(was, front) - SOFT * 255), 0, 255);
    const to = clamp(Math.ceil(Math.max(was, front)), 0, 255);
    for (let when = first; when <= to; when++) {
      const much = clamp((front - when) / (SOFT * 255), 0, 1);
      for (let n = starts[when] as number; n < (starts[when + 1] as number); n++) {
        const o = (order[n] as number) * 4 + 3;
        dots.data[o] = (data[o] as number) * much;
      }
    }
    p.coming.front = front;
    p.g.putImageData(dots, 0, 0);
    p.whole = false;
  }
}

/** How a piece lies: how large it is seen, how far down it is, and how clearly. */
const LYING = { size: 1, down: 1, clear: 1 };

/** On its way down: held up it is larger and hardly there, and pressed on it gives a little and settles. */
function pressed(k: number): typeof LYING {
  const down = clamp(k / 0.5, 0, 1);
  const gives = k > 0.5 ? Math.sin(((k - 0.5) / 0.5) * Math.PI) * 0.05 : 0;
  return { size: 1 + (1 - down) ** 2 * 0.42 - gives, down, clear: clamp(k * 5, 0, 1) };
}

/** When the brush gets to each dot of a letter: along its strokes, some hairs of it a little before the others. */
function cameWhen(l: Letter): Uint8Array {
  const { w, h } = l;
  const s = l.strokes();
  const { way, thick } = s;
  const [along, inside] = [reader(s, s.along), reader(s, s.inside)];
  const r = rng(l.seed, 'your-name:hairs');
  const hairs = Array.from({ length: 24 }, () => (r.next() - 0.5) * 0.09);
  const out = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gone = along(x, y);
      if (gone >= way * 4) continue;
      const hair = hairs[Math.abs(Math.floor((inside(x, y) / thick) * 14)) % 24] as number;
      out[y * w + x] = clamp(gone / way + hair, 0, 1) * 254;
    }
  return out;
}
