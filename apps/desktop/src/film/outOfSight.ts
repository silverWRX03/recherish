/**
 * For each picture Edge copies every canvas on the page, also those far outside the picture: the panels of a
 * road map, a whole garland. In a full box that took longer than all the rest (`docs/measurements/tv-video.md`),
 * so whatever lies outside is hidden while the picture is drawn.
 *
 * The page says where each of them lies, but not of one so large that it reaches past the camera, as the wall
 * under the photos does in a world that leans: that place is nonsense, and the wall would be gone. So nothing
 * is hidden that could be in the picture and reach that far at once.
 */

/** So many dots outside the picture's edge still count as in it. */
const NEAR = 100;
/** From the middle of the picture to its lower edge, where the world comes nearest. */
const DOWN = 540 + NEAR;
/** Less than this out of its own plane is flat: a lean of 0.01 degrees is only a word to the browser. */
const FLAT = 0.001;

/** Where something lies, as the page says it. */
export interface Lies {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Whether nothing of it is in the picture. */
export function outside(it: Lies, picture: Lies): boolean {
  return (
    it.right < picture.left - NEAR ||
    it.left > picture.right + NEAR ||
    it.bottom < picture.top - NEAR ||
    it.top > picture.bottom + NEAR
  );
}

/**
 * How large something in the world may be, in the picture's dots, for the page to know where it lies: from the
 * lower edge of the picture it doesn't reach the camera. `lean` is the sine of the world's, and `distance` how
 * far away the camera is.
 */
export function roomFor(lean: number, distance: number): number {
  if (lean < 1e-6) return Number.POSITIVE_INFINITY;
  return (distance - (DOWN * lean) / Math.sqrt(1 - lean * lean)) / lean;
}

/** How many times larger something is drawn, or Infinity where it leaves its plane, as a leaf of the map does. */
function grows(e: Element): number {
  const { transform } = getComputedStyle(e);
  if (transform === 'none') return 1;
  const m = new DOMMatrix(transform);
  if (Math.hypot(m.m13, m.m23) > FLAT) return Number.POSITIVE_INFINITY;
  return Math.max(Math.hypot(m.m11, m.m12), Math.hypot(m.m21, m.m22));
}

/** Hides the canvases that lie outside the picture, and shows the others. `film.css` does the hiding. */
export function hideUnseen(stage: HTMLElement) {
  const all = [...stage.querySelectorAll('canvas')];
  if (!all.length) return;
  const picture = stage.getBoundingClientRect();
  const world = stage.querySelector('.show-world');
  let zoom = 1;
  let room = Number.POSITIVE_INFINITY;
  if (world?.parentElement) {
    const m = new DOMMatrix(getComputedStyle(world).transform);
    zoom = Math.hypot(m.m11, m.m12, m.m13);
    const distance = Number.parseFloat(getComputedStyle(world.parentElement).perspective);
    // Without a distance nothing is nearer than anything else.
    if (distance > 0) room = roomFor(Math.hypot(m.m13, m.m23) / zoom, distance);
  }
  /** How many times larger whatever is in there is drawn, the world's own size included. */
  const known = new Map<Element, number>([[stage, 1]]);
  if (world) known.set(world, zoom);
  const drawnIn = (e: Element | null): number => {
    if (!e) return Number.POSITIVE_INFINITY;
    let times = known.get(e);
    if (times === undefined) {
      times = drawnIn(e.parentElement) * grows(e);
      known.set(e, times);
    }
    return times;
  };
  // First all are looked at, then changed: the page is laid out once.
  const unseen = all.map(
    (canvas) =>
      outside(canvas.getBoundingClientRect(), picture) &&
      Math.hypot(canvas.offsetWidth, canvas.offsetHeight) * drawnIn(canvas) < room,
  );
  all.forEach((canvas, i) => {
    canvas.toggleAttribute('data-unseen', unseen[i]);
  });
}

/** Shows them all again. */
export function showAll(stage: HTMLElement) {
  for (const canvas of stage.querySelectorAll('canvas[data-unseen]')) {
    canvas.removeAttribute('data-unseen');
  }
}
