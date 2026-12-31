/**
 * The light of a day over a quiet wall: the shape of a window lies on it, moves on so slowly that nobody sees it move,
 * and turns from a pale morning to a gold evening. As it goes, a candle somewhere beside the picture begins to be seen.
 * Everything is worked out from the moment alone.
 */
import { type Bounds, clamp, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';

export interface Day {
  /** How much of the story has been told, 0..1. */
  gone: number;
  /** The moment, and how long the story lasts, in seconds. */
  t: number;
  lasts: number;
  /** All that lies on the wall. */
  wall: Bounds;
}

/** The picture of the window, in its own units. */
const [W, H] = [800, 640];
/** It moves so many of the wall's units in a second at most: across a photo seen from near by it takes minutes. */
const SLOW = 2.4;

/** Two panes beside each other and three high, leaning as light from the side falls, and soft at every edge. */
function panes(color: string, soft: number): string {
  const lean = 0.42;
  const all: string[] = [];
  for (let c = 0; c < 2; c++)
    for (let r = 0; r < 3; r++) {
      const [x, y, w, h] = [215 + c * 176, 92 + r * 156, 160, 140];
      const at = (px: number, py: number) =>
        `${(px - (py - H / 2) * lean).toFixed(0)},${py + (px - W / 2) * 0.12}`;
      all.push(`M${at(x, y)}L${at(x + w, y)}L${at(x + w, y + h)}L${at(x, y + h)}Z`);
    }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${soft}"/></filter><path filter="url(#s)" d="${all.join('')}" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const MORNING = panes('#fffef8', 9);
const EVENING = panes('#ffd98f', 15);

export function WindowLight({ day, camera, zoom }: { day: Day; camera: Pose; zoom: number }) {
  const { gone, lasts, wall } = day;
  const [across, down] = [wall.maxX - wall.minX, wall.maxY - wall.minY];
  const size = Math.max(across * 0.62, down * 0.8, 1800);
  const way = Math.min(SLOW * lasts, across * 0.45);
  const x = wall.minX + across * 0.4 + (gone - 0.5) * way;
  const y = wall.minY + down * 0.5 + (gone - 0.5) * way * 0.16;
  const k = (size / W) * zoom;
  const transform = `rotate(${-camera.rotationDeg}deg) translate(${((x - camera.x) * zoom).toFixed(2)}px, ${((y - camera.y) * zoom).toFixed(2)}px) scale(${k.toFixed(4)}) translate(-50%, -50%)`;
  const late = smoothstep(0.3, 0.85, gone);
  // Last of all the sun is gone from the wall.
  const left = 1 - smoothstep(0.84, 1, gone) * 0.75;
  const pane = (src: string, opacity: number) => (
    <img
      className="table-window"
      src={src}
      alt=""
      draggable={false}
      style={{ width: W, height: H, transform, opacity }}
    />
  );
  // Before noon and in the evening there is only the one of them: each is a large thin picture over all of the wall.
  if (late <= 0) return pane(MORNING, 0.85);
  if (late >= 1) return pane(EVENING, 0.62 * left);
  return (
    <>
      {pane(MORNING, 0.85 * (1 - late) * left)}
      {pane(EVENING, 0.62 * late * left)}
    </>
  );
}

/** How bright a small flame is at a moment, around 1: it hardly stirs, and never in the same way twice. */
export const flame = (t: number): number =>
  1 +
  0.045 * Math.sin(t * 2.1 + 1.3 * Math.sin(t * 0.37)) +
  0.03 * Math.sin(t * 5.3 + 2 * Math.sin(t * 0.83)) +
  0.03 * Math.sin(t * 0.61);

/** How brightly the candle is seen: not at all by day. */
export const candleAt = (gone: number): number => smoothstep(0.5, 0.95, gone);

/**
 * What a candle beside the picture lights. While photos are looked at it falls on the wall behind them, never on them;
 * in the last evening it is over everything, as the evening is.
 */
export const CandleLight = ({
  t,
  lit,
  evening = false,
}: {
  t: number;
  lit: number;
  evening?: boolean;
}) => (
  <div
    className={evening ? 'table-candle table-candle--evening' : 'table-candle'}
    style={{ opacity: clamp(lit * 0.9 * flame(t), 0, 1) }}
  />
);
