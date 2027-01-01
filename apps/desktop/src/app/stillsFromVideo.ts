/**
 * Pictures of a movie at many moments, drawn from the browser's own `<video>`: how the strip of a home
 * movie is filled where there is no app behind the page (`strip.rs` does it on the PC).
 */

/** How long it may take to open a movie, or to find a moment in it. */
const PATIENCE_MS = 10_000;
/** When a movie has found its moment but has no picture to give yet, it is asked again so soon. */
const AGAIN_MS = 20;

/** A movie is opened once for the small pictures of its strip, and once more for the sharp ones. */
const films = new Map<string, Film>();

interface Film {
  opened: Promise<HTMLVideoElement | null>;
  /** Whoever looks for moments in it now. The next one waits, or they would send it back and forth. */
  turn: Promise<void>;
}

const comes = (v: HTMLVideoElement, what: 'loadeddata' | 'seeked', ask: () => void) =>
  new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => done(false), PATIENCE_MS);
    const yes = () => done(true);
    const no = () => done(false);
    const done = (came: boolean) => {
      clearTimeout(timer);
      v.removeEventListener(what, yes);
      v.removeEventListener('error', no);
      resolve(came);
    };
    v.addEventListener(what, yes);
    v.addEventListener('error', no);
    ask();
  });

/**
 * Draws the picture a movie is at, as large as the sheet, once there is one: false when none has come by then. Now and
 * then, and more often on a busy PC, a movie says that it has found its moment a little before its picture is there.
 * Drawn then, it leaves the sheet empty, and an empty sheet is a black still, kept for good. Whether there is anything is
 * what counts, not its color: a home movie may begin in the dark.
 */
export async function drawWhenThere(
  v: HTMLVideoElement,
  ctx: OffscreenCanvasRenderingContext2D,
  until: number,
  stop?: AbortSignal,
): Promise<boolean> {
  const { width, height } = ctx.canvas;
  for (;;) {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(v, 0, 0, width, height);
    if (ctx.getImageData(width >> 1, height >> 1, 1, 1).data[3]) return true;
    if (stop?.aborted || performance.now() >= until) return false;
    await new Promise((again) => setTimeout(again, AGAIN_MS));
  }
}

async function open(url: string): Promise<HTMLVideoElement | null> {
  const v = document.createElement('video');
  v.crossOrigin = 'anonymous';
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  const opened = await comes(v, 'loadeddata', () => {
    v.src = url;
  });
  return opened && v.videoWidth ? v : null;
}

/**
 * Draws the movie's picture at each of these moments, in this order, and tells of it by an address that
 * whoever asked lets go of. `tall` is how high they are, in dots, at most.
 */
export async function stillsFrom(
  address: () => Promise<string>,
  key: string,
  moments: readonly number[],
  tall: number,
  tell: (sec: number, src: string) => void,
  stop: AbortSignal,
): Promise<void> {
  const name = `${key} ${tall}`;
  const film = films.get(name) ?? { opened: address().then(open), turn: Promise.resolve() };
  films.set(name, film);
  film.turn = film.turn.then(async () => {
    const v = stop.aborted ? null : await film.opened.catch(() => null);
    if (v) await draw(v, moments, tall, tell, stop);
  });
  return film.turn;
}

async function draw(
  v: HTMLVideoElement,
  moments: readonly number[],
  tall: number,
  tell: (sec: number, src: string) => void,
  stop: AbortSignal,
) {
  // It may have been closed while this waited for its turn.
  if (!v.videoHeight) return;
  const high = Math.min(tall, v.videoHeight);
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round((v.videoWidth * high) / v.videoHeight)),
    high,
  );
  const ctx = canvas.getContext('2d');
  for (const sec of moments) {
    if (stop.aborted || !ctx) return;
    const until = performance.now() + PATIENCE_MS;
    const there = await comes(v, 'seeked', () => {
      v.currentTime = sec;
    });
    if (!there || stop.aborted || !(await drawWhenThere(v, ctx, until, stop))) continue;
    const picture = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    if (!stop.aborted) tell(sec, URL.createObjectURL(picture));
  }
}

/** Closes the movies whose key begins with these words: those of a strip, or the one of a single picture. */
export function leaveFilms(key: string) {
  for (const [name, film] of films) {
    if (!name.startsWith(`${key} `)) continue;
    films.delete(name);
    void film.opened.then((v) => {
      if (!v) return;
      const { src } = v;
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(src);
    });
  }
}
