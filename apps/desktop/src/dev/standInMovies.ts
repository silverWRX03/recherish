/**
 * Development only. Stand-in home movies made in code, clearly marked as stand-ins, never anyone's
 * real footage: a scene from Emma's stand-in photos, drawn on a canvas and moving, with a little
 * made-up tune for its sound, recorded by the browser itself as a movie the browser can play (MP4,
 * H.264 pictures, AAC sound). Open the app with `?standins=40&movies=3`.
 *
 * Recording takes as long as the movies last, so they are only made when asked for.
 */
import { rng } from '@recherish/engine';
import { cake, person, shade, tree } from './drawing.ts';

/** How many stand-in movies were asked for (`?movies=`), at most as many as there are scenes. */
export function standInMovieCount(): number {
  if (!import.meta.env.DEV) return 0;
  const n = Number(new URLSearchParams(location.search).get('movies'));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), SCENES.length) : 0;
}

interface Scene {
  /** When it was filmed, in local time, as a camera would note it. */
  date: Date;
  age: number;
  kind: 'birthday' | 'beach' | 'snow' | 'park';
  width: number;
  height: number;
  seconds: number;
  /** Notes of its tune, as steps of a major pentatonic scale. */
  tune: number[];
}

const SCENES: Scene[] = [
  {
    // An older camera: a squarer picture.
    date: new Date(2010, 4, 12, 16, 10),
    age: 2,
    kind: 'birthday',
    width: 640,
    height: 480,
    seconds: 11,
    tune: [0, 2, 4, 2, 0, 4, 5, 4],
  },
  {
    date: new Date(2014, 6, 19, 11, 0),
    age: 6,
    kind: 'beach',
    width: 960,
    height: 540,
    seconds: 12,
    tune: [4, 5, 7, 5, 4, 2, 0, 2],
  },
  {
    date: new Date(2019, 11, 24, 9, 30),
    age: 11,
    kind: 'snow',
    width: 960,
    height: 540,
    seconds: 10,
    tune: [7, 5, 4, 2, 4, 5, 4, 0],
  },
  {
    date: new Date(2024, 5, 17, 18, 25),
    age: 16,
    kind: 'park',
    width: 960,
    height: 540,
    seconds: 10,
    tune: [0, 4, 7, 9, 7, 4, 2, 0],
  },
];

const PICTURE = 'video/mp4;codecs=avc1.42E01E,mp4a.40.2';
const PICTURE_ONLY = 'video/mp4;codecs=avc1.42E01E';

/** Records the stand-in movies, all at once, as files named the way a camera names them. */
export async function makeStandInMovies(n: number): Promise<File[]> {
  if (n <= 0) return [];
  if (!('MediaRecorder' in window) || !MediaRecorder.isTypeSupported(PICTURE_ONLY)) {
    console.warn('This browser cannot make stand-in movies.');
    return [];
  }
  await document.fonts.load('24px "Plus Jakarta Sans Variable"').catch(() => {});
  const scenes = SCENES.slice(0, n);
  const recorded = await Promise.all(scenes.map((s, i) => record(s, i)));
  return recorded.map((bytes, i) => {
    const s = scenes[i] as Scene;
    stampFilmedAt(bytes, s.date);
    return new File([bytes], `VID_${stamp(s.date)}.mp4`, { type: 'video/mp4', lastModified: 0 });
  });
}

async function record(scene: Scene, index: number): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = document.createElement('canvas');
  canvas.width = scene.width;
  canvas.height = scene.height;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const stream = canvas.captureStream(30);
  const sound = await tune(scene);
  for (const track of sound?.stream.getAudioTracks() ?? []) stream.addTrack(track);
  const recorder = new MediaRecorder(stream, {
    mimeType: sound ? PICTURE : PICTURE_ONLY,
    videoBitsPerSecond: 2_500_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  draw(ctx, scene, index, 0);
  const begun = performance.now();
  recorder.start();
  sound?.start();
  await new Promise<void>((resolve) => {
    const frame = () => {
      const s = (performance.now() - begun) / 1000;
      draw(ctx, scene, index, Math.min(s, scene.seconds));
      if (s < scene.seconds) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  recorder.stop();
  await stopped;
  await sound?.close();
  for (const track of stream.getTracks()) track.stop();
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/**
 * A music-box tune for the movie's sound, played into the recording. Null when the browser won't
 * make sound without a click first; the movie is then silent.
 */
async function tune(scene: Scene) {
  const ac = new AudioContext();
  if (ac.state !== 'running') await ac.resume().catch(() => undefined);
  if (ac.state !== 'running') {
    await ac.close();
    return null;
  }
  const out = ac.createMediaStreamDestination();
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  return {
    stream: out.stream,
    start() {
      const t0 = ac.currentTime + 0.05;
      const step = 0.5;
      const count = Math.floor(scene.seconds / step);
      for (let i = 0; i < count; i++) {
        const note = scene.tune[i % scene.tune.length] as number;
        const semis = scale[Math.min(note, scale.length - 1)] as number;
        const osc = ac.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 523.25 * 2 ** (semis / 12);
        const gain = ac.createGain();
        const at = t0 + i * step;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.18, at + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, at + step * 0.95);
        osc.connect(gain).connect(out);
        osc.start(at);
        osc.stop(at + step);
      }
    },
    close: () => ac.close(),
  };
}

/** One moment of a stand-in movie, `s` seconds in. Pure: the same moment draws the same picture. */
function draw(ctx: CanvasRenderingContext2D, scene: Scene, index: number, s: number) {
  const { width: w, height: h } = scene;
  const floorY = h * 0.72;
  const look = BACKDROPS[scene.kind];
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, look.sky[0]);
  sky.addColorStop(1, look.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY);
  const ground = ctx.createLinearGradient(0, floorY, 0, h);
  ground.addColorStop(0, look.ground);
  ground.addColorStop(1, shade(look.ground, -0.18));
  ctx.fillStyle = ground;
  ctx.fillRect(0, floorY, w, h - floorY);

  const r = rng(index, 'stand-in movie');
  // The stand-in photos' drawing helpers draw on an offscreen sheet; a canvas on a page draws alike.
  const off = ctx as unknown as OffscreenCanvasRenderingContext2D;
  if (scene.kind === 'beach') {
    // Waves coming in and going out.
    const reach = h * (0.05 + 0.025 * Math.sin(s * 1.4));
    ctx.fillStyle = '#6fa3c4';
    ctx.fillRect(0, floorY - h * 0.07, w, h * 0.07 + reach * 0.4);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(0, floorY + reach * 0.4 - 3, w, 4);
  }
  if (scene.kind === 'park') {
    for (let i = 0; i < 4; i++)
      tree(off, r.range(0.02, 0.98) * w, floorY, h * r.range(0.3, 0.44), r);
  }
  if (scene.kind === 'birthday') {
    ctx.fillStyle = 'rgba(255,250,236,0.75)';
    ctx.fillRect(w * 0.08, h * 0.12, w * 0.22, h * 0.34);
  }

  // Emma moves about; someone stands at the side.
  const people = rng(index, 'stand-in movie people');
  person(off, w * 0.2, floorY, h * 0.56, '#6d7f99', people, { fromLeft: true });
  const childH = h * (0.16 + Math.min(scene.age, 18) * 0.022);
  const sway = scene.kind === 'birthday' ? 0.05 : 0.18;
  const x = w * (0.5 + sway * Math.sin(s * 0.9));
  const hop = Math.abs(Math.sin(s * 3.2)) * h * (scene.kind === 'birthday' ? 0.015 : 0.03);
  person(
    off,
    x,
    floorY - hop,
    childH,
    ['#c0704e', '#7a9a6b', '#d4a24c', '#6c87a8'][scene.age % 4] as string,
    people,
    {
      fromLeft: true,
    },
  );

  if (scene.kind === 'birthday') {
    cake(off, w * 0.76, floorY + h * 0.02, w * 0.16, scene.age);
    // The candle flames flicker.
    ctx.fillStyle = 'rgba(255,210,120,0.55)';
    for (let i = 0; i < scene.age; i++) {
      const cx = w * 0.76 - w * 0.16 * 0.42 + (w * 0.16 * 0.84 * (i + 0.5)) / scene.age;
      const flick = 1 + 0.25 * Math.sin(s * 17 + i * 2.1);
      ctx.beginPath();
      ctx.ellipse(cx, floorY + h * 0.02 - w * 0.16 * 0.6, 6 * flick, 12 * flick, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (scene.kind === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const flakes = rng(index, 'snow');
    for (let i = 0; i < 90; i++) {
      const fx = flakes.next() * w;
      const fy = (flakes.next() * h + s * h * flakes.range(0.05, 0.14)) % floorY;
      ctx.beginPath();
      ctx.arc(fx + Math.sin(s + i) * 6, fy, flakes.range(2, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Older cameras: a warmer, softer picture.
  if (scene.date.getFullYear() < 2012) {
    ctx.fillStyle = 'rgba(255,196,132,0.12)';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.font = `600 ${Math.round(h * 0.04)}px "Plus Jakarta Sans Variable", sans-serif`;
  ctx.fillStyle = 'rgba(35,31,27,0.6)';
  ctx.fillText(`Stand-in movie · Emma, age ${scene.age}`, w * 0.04, h * 0.94);
}

const BACKDROPS: Record<Scene['kind'], { sky: [string, string]; ground: string }> = {
  birthday: { sky: ['#f1dcc0', '#e2c39d'], ground: '#b88d62' },
  beach: { sky: ['#9cc3dd', '#d9ebf2'], ground: '#e8d3a8' },
  snow: { sky: ['#cfd8e0', '#eef1f3'], ground: '#f4f6f7' },
  park: { sky: ['#a9c9df', '#e3eef0'], ground: '#8fae6f' },
};

function stamp(d: Date): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}00`;
}

/** Seconds from 1904-01-01, where a movie's own times count from, to 1970-01-01. */
const MAC_EPOCH = 2_082_844_800;

/**
 * Writes when a stand-in was "filmed" into its own header, as a camera would. The browser writes
 * the moment it was recorded. Only ever used on stand-ins made here, never on a person's movie.
 */
function stampFilmedAt(bytes: Uint8Array, date: Date) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const seconds = Math.floor(date.getTime() / 1000) + MAC_EPOCH;
  let at = 0;
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (size < 8) return;
    if (type === 'moov') {
      let inner = at + 8;
      while (inner + 8 <= at + size) {
        const innerSize = view.getUint32(inner);
        const innerType = String.fromCharCode(...bytes.subarray(inner + 4, inner + 8));
        if (innerSize < 8) return;
        if (innerType === 'mvhd') {
          const version = bytes[inner + 8];
          if (version === 1) {
            view.setBigUint64(inner + 12, BigInt(seconds));
            view.setBigUint64(inner + 20, BigInt(seconds));
          } else {
            view.setUint32(inner + 12, seconds);
            view.setUint32(inner + 16, seconds);
          }
          return;
        }
        inner += innerSize;
      }
      return;
    }
    at += size;
  }
}
