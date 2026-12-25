/** Small helpers for building the show's world out of SVG and boxes. */
const NS = 'http://www.w3.org/2000/svg';

export type Attrs = Record<string, string | number | undefined>;

export function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Attrs = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

export function box(
  cls: string,
  parent: Element,
  css: Record<string, string | number> = {},
): HTMLDivElement {
  const e = document.createElement('div');
  e.className = cls;
  for (const [k, v] of Object.entries(css)) e.style.setProperty(k, String(v));
  parent.appendChild(e);
  return e;
}

/**
 * A layer of its own for something drawn in world units. Many small layers beat one huge one: the
 * browser redraws only the one that changes. `k` builds it smaller and enlarges it, for things the
 * camera never comes close to.
 */
export function layer(parent: Element, cls = '', k = 1): SVGGElement {
  const e = svg('svg', { class: `show-ink ${cls}`, width: 1, height: 1 }, parent);
  if (k !== 1) e.style.transform = `scale(${k}) translateZ(0)`;
  return svg('g', k === 1 ? {} : { transform: `scale(${1 / k})` }, e);
}

/**
 * A drawing the browser can keep at any size. It keeps a drawing at its full size when all of it is
 * inside a scaled group, however small the group makes it; one speck outside the group, in the
 * middle of the drawing, and it keeps what is really there.
 */
export interface Sized {
  /** Draw in here, in the drawing's own units. */
  g: SVGGElement;
  svg: SVGSVGElement;
  /** Builds it `k` times smaller; the layer itself has to be enlarged by the same. */
  build(k: number): void;
  /** How many dots it would need at its own size. */
  room(): number;
}

export function sized(parent: Element, cls = ''): Sized {
  const e = svg('svg', { class: `show-ink ${cls}`, width: 1, height: 1 }, parent);
  const speck = svg('rect', { width: 1, height: 1, fill: '#808080', opacity: 0.01 }, e);
  const g = svg('g', {}, e);
  let area: DOMRect | null = null;
  const whole = () => {
    area ??= g.getBBox();
    return area;
  };
  return {
    g,
    svg: e,
    build(k) {
      const { x, y, width, height } = whole();
      g.setAttribute('transform', `scale(${1 / k})`);
      speck.setAttribute('x', ((x + width / 2) / k).toFixed(1));
      speck.setAttribute('y', ((y + height / 2) / k).toFixed(1));
    },
    room: () => whole().width * whole().height,
  };
}

/**
 * Two points further out than a stroke is thick, to put at the end of its path. Edge paints a drawing in squares,
 * and without a graphics card it leaves a stroke with a pattern, such as chalk, out of a square that only its outer
 * half reaches into: it goes by the line without its thickness. Where strokes end round, a point is a dot, and
 * `clipped` has to hide it.
 */
export function corners({ x, y, width, height }: Area, weight: number): string {
  const out = weight + 2;
  const at = (n: number) => n.toFixed(1);
  return `M${at(x - out)},${at(y - out)}h0M${at(x + width + out)},${at(y + height + out)}h0`;
}

/** A name for what is cut out at a place: no other place has it, and nothing in it breaks off a `url(#...)`. */
export const cutName = (name: string, { x, y }: Pick<Area, 'x' | 'y'>): string =>
  `${name}-${Math.round(x)}-${Math.round(y)}`.replace(/[^\w-]/g, '_');

/** Lets nothing of `g` be seen but the strokes in this area, and nothing of its `corners`. */
export function clipped(g: SVGGElement, name: string, area: Area, weight: number): void {
  const id = cutName(name, area);
  const room = weight / 2 + 1;
  const { x, y, width, height } = area;
  const inside = { x: x - room, y: y - room, width: width + 2 * room, height: height + 2 * room };
  svg('rect', inside, svg('clipPath', { id }, svg('defs', {}, g)));
  g.setAttribute('clip-path', `url(#${id})`);
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * How many times smaller to build something that is seen at `size` of its own size. The browser
 * keeps every layer of a tilted world at its full built size, however far away it is; a big box seen
 * whole would need more memory than it allows, and pieces of the picture would go missing. Whole
 * doublings only, so nothing is built again at every step of a flight.
 */
export function builtSmaller(size: number, least: number, most = 16): number {
  const k = 2 ** Math.floor(Math.log2(1 / Math.max(size * 1.04, 1e-3)));
  return Math.min(Math.max(k, least), most);
}

/**
 * Put at the end of an enlarged picture's `transform`: a lean of 0.01 degrees, seen from a million dots away.
 * It is no slip. Nobody can see it (it moves nothing by a tenth of a dot), but the browser goes by it: what
 * leans is held at the size it is built, what doesn't is held as large as it looks. With `will-change: transform`
 * it stays the way it first came in, so a ground that came in while the camera looked straight down at a photo was
 * still six times enlarged when the camera leaned back. On a 4K screen that was 537 MB for the grain alone, there
 * was no room left, and pieces of the picture went missing (`docs/measurements/looks-on-the-card.md`).
 */
export const OWN_SIZE = 'perspective(1000000px) rotateX(0.01deg)';

/** Something huge, built `k` times smaller and enlarged: the browser keeps it at its built size. */
export function big(
  parent: Element,
  cls: string,
  at: { x: number; y: number; w: number; h: number },
  k: number,
  css: Record<string, string> = {},
): HTMLDivElement {
  return box(`show-big ${cls}`, parent, {
    left: `${at.x}px`,
    top: `${at.y}px`,
    width: `${at.w / k}px`,
    height: `${at.h / k}px`,
    transform: `scale(${k}) ${OWN_SIZE}`,
    ...css,
  });
}

const shown = new WeakMap<Element, Record<string, string>>();

/** Sets an attribute or style only when it changes, so still things cost nothing. */
export function put(e: Element, name: string, value: string): void {
  let was = shown.get(e);
  if (!was) {
    was = {};
    shown.set(e, was);
  }
  if (was[name] === value) return;
  was[name] = value;
  e.setAttribute(name, value);
}

export function style(e: HTMLElement | SVGElement, name: string, value: string): void {
  let was = shown.get(e);
  if (!was) {
    was = {};
    shown.set(e, was);
  }
  const key = `:${name}`;
  if (was[key] === value) return;
  was[key] = value;
  e.style.setProperty(name, value);
}

/** Shows or hides a layer; a hidden one isn't drawn at all. */
export const show = (e: HTMLElement | SVGElement, on: boolean) =>
  // Not 'visible': that would show it inside something that is itself hidden.
  style(e, 'visibility', on ? 'inherit' : 'hidden');

export const poly = (pts: readonly (readonly [number, number])[]): string =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');

/** Comes in a little past its place, then settles. */
export const overshoot = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

/** Dark or light words, whichever reads better on a color. */
export function inkOn(color: string): string {
  const n = Number.parseInt(color.slice(1, 7), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 140 ? '#1d2430' : '#fffaf0';
}
