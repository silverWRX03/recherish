/**
 * Development only. Stand-in home movies made in code, clearly marked as stand-ins, never anyone's
 * real footage: a scene from Emma's stand-in photos, drawn on a canvas and moving, with a little
 * made-up tune for its sound, recorded by the browser itself as a movie the browser can play (MP4,
 * H.264 pictures, AAC sound). Open the app with `?standins=40&movies=3`.
 *
 * Recording takes as long as the movies last, so they are only made when asked for.
 */
import { rng } from '@recherish/engine';
import { ball, dot, figure, fill, type G, glow, PH, PW, shadow, sky, soft } from './people.ts';
import { cake, DAD, hat, MOM, meadow, pines, room, shore } from './scenes.ts';
import { standInChild } from './standIns.ts';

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
  // On a full PC the browser may begin to record seconds late, and of a movie of 12 seconds 5 are left: too
  // short for what the tests try. It is made again then, by itself and with as much more time.
  for (const [i, s] of scenes.entries()) {
    for (let tries = 0; tries < 2; tries++) {
      const missing = s.seconds - (await lastsFor(recorded[i] as Uint8Array<ArrayBuffer>));
      if (missing < 2) break;
      console.info(
        `A stand-in movie came out ${missing.toFixed(1)} s too short, and is made again.`,
      );
      recorded[i] = await record(s, i, missing);
    }
  }
  return recorded.map((bytes, i) => {
    const s = scenes[i] as Scene;
    stampFilmedAt(bytes, s.date);
    return new File([bytes], `VID_${stamp(s.date)}.mp4`, { type: 'video/mp4', lastModified: 0 });
  });
}

/** How many seconds of a movie there really are. */
async function lastsFor(bytes: Uint8Array<ArrayBuffer>): Promise<number> {
  const v = document.createElement('video');
  const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
  try {
    return await new Promise<number>((resolve) => {
      v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
      v.onerror = () => resolve(0);
      setTimeout(() => resolve(0), 10_000);
      v.src = url;
    });
  } finally {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
  }
}

/** Films the scene. Its first picture is held for `late` seconds, for a browser that begins that much late. */
async function record(scene: Scene, index: number, late = 0): Promise<Uint8Array<ArrayBuffer>> {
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
  sound?.start(late);
  await new Promise<void>((resolve) => {
    const frame = () => {
      const s = (performance.now() - begun) / 1000 - late;
      draw(ctx, scene, index, Math.min(Math.max(s, 0), scene.seconds));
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
 * Sound that has really started. With several browsers starting at once, one may never answer when
 * asked to start it, so it is given a moment, then asked afresh. Null when it won't start at all.
 */
async function running(): Promise<AudioContext | null> {
  for (let tries = 0; tries < 4; tries++) {
    const ac = new AudioContext();
    if (ac.state !== 'running') {
      const asked = ac.resume().catch(() => undefined);
      await Promise.race([asked, new Promise((r) => setTimeout(r, 2500))]);
    }
    if (ac.state === 'running') return ac;
    void ac.close().catch(() => undefined);
  }
  return null;
}

/**
 * A music-box tune for the movie's sound, played into the recording. Null when the browser won't
 * make sound without a click first; the movie is then silent.
 */
async function tune(scene: Scene) {
  const ac = await running();
  if (!ac) return null;
  const out = ac.createMediaStreamDestination();
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  return {
    stream: out.stream,
    start(late: number) {
      const t0 = ac.currentTime + 0.05 + late;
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
  // The drawing helpers draw on an offscreen sheet; a canvas on a page draws alike.
  const g = ctx as unknown as G;
  const scale = Math.max(w / PW, h / PH);
  g.save();
  g.translate((w - PW * scale) / 2, h - PH * scale);
  g.scale(scale, scale);
  g.drawImage(place(scene, index), 0, 0, PW, PH);
  ACTION[scene.kind](g, scene, s, index);
  g.restore();
  // Older cameras: a warmer, softer picture.
  if (scene.date.getFullYear() < 2012) {
    ctx.fillStyle = 'rgba(255,206,150,0.12)';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.save();
  ctx.font = `600 ${Math.round(h * 0.028)}px "Plus Jakarta Sans Variable", sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 5;
  ctx.fillText(`Stand-in movie · ${standInChild().name}, age ${scene.age}`, w * 0.03, h * 0.955);
  ctx.restore();
}

/** For the TV test (`spikes/tv-test`), which takes a scene picture by picture. */
export { draw as drawStandInMovie, SCENES as standInMovieScenes };

const places = new Map<Scene, OffscreenCanvas>();
/** The place behind the people: it doesn't move, so it is drawn once. */
function place(scene: Scene, index: number): OffscreenCanvas {
  const known = places.get(scene);
  if (known) return known;
  const c = new OffscreenCanvas(PW, PH);
  const g = c.getContext('2d') as G;
  const seeded = rng(index, 'stand-in movie');
  const r = () => seeded.next();
  if (scene.kind === 'birthday') room(g, r, 90);
  if (scene.kind === 'beach') shore(g, r);
  if (scene.kind === 'park') meadow(g, r, true);
  if (scene.kind === 'snow') {
    soft(g, 9, (b) => {
      sky(b, [
        [0, '#9db7d6'],
        [0.5, '#eef0f4'],
        [1, '#eef0f4'],
      ]);
      pines(b, r, 440, ['#5b7d94', '#6f91a6', '#4c6d84'], 320);
      fill(b, '#f6f9fc', 430);
    });
  }
  places.set(scene, c);
  return c;
}

/** What happens in each movie. */
const ACTION: Record<Scene['kind'], (g: G, scene: Scene, s: number, index: number) => void> = {
  birthday(g, scene, s) {
    const clap = 10 * Math.sin(s * 9);
    figure(g, {
      ...MOM,
      x: 320,
      y: 770,
      h: 560,
      shirt: '#4f8a80',
      sleeves: true,
      nod: 0.06 * Math.sin(s * 1.7),
      arms: [
        [-12, 34 + clap],
        [22, -30 - clap],
      ],
      light: -1,
    });
    const up = Math.sin(s * 2.1) > 0.2;
    figure(g, {
      ...child(scene),
      x: 520,
      y: 712 - Math.abs(Math.sin(s * 4.4)) * 12,
      h: 400,
      shirt: '#e4694f',
      arms: up
        ? [
            [-140 + clap, -164],
            [140 - clap, 164],
          ]
        : [
            [-36, 30 + clap],
            [36, -30 - clap],
          ],
      light: -1,
    });
    fill(g, '#f6eee0', 600);
    g.fillStyle = 'rgba(120,80,50,.16)';
    g.fillRect(0, 600, PW, 5);
    cake(g, 520, 660, 230, scene.age, '#e7ad4a');
    for (let i = 0; i < scene.age; i++)
      glow(
        g,
        520 + 230 * (-0.42 + (0.84 * i) / Math.max(scene.age - 1, 1)),
        540,
        46 + 12 * Math.sin(s * 17 + i * 2.1),
        'rgba(255,190,90,.6)',
      );
  },
  beach(g, scene, s) {
    // A wave coming in and going out over the sand, and a child running along it.
    const reach = 26 + 20 * Math.sin(s * 1.4);
    g.fillStyle = 'rgba(120,196,210,.55)';
    g.fillRect(0, 440, PW, reach);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillRect(0, 438 + reach, PW, 7);
    const along = (s * 0.13 + 0.2) % 1;
    const right = Math.floor(s * 0.13 + 0.2) % 2 === 0;
    const x = right ? 120 + along * 720 : 840 - along * 720;
    const face = right ? 1 : -1;
    const step = Math.sin(s * 8.5);
    shadow(g, x, 652, 80, 0.24, 30);
    figure(g, {
      ...child(scene),
      x,
      y: 648,
      up: Math.abs(Math.cos(s * 8.5)) * 14,
      h: 340,
      face,
      lean: 9 * face,
      shirt: '#f0b23c',
      pants: '#3f8a93',
      shorts: true,
      shoe: child(scene).skin,
      legs: [
        [face * 44 * step, face * (44 * step - 34)],
        [-face * 44 * step, face * (-44 * step - 34)],
      ],
      arms: [
        [-face * 46 * step, face * (50 - 40 * step)],
        [face * 46 * step, face * (50 + 40 * step)],
      ],
      light: -1,
    });
  },
  snow(g, scene, s, index) {
    const swing = Math.sin(s * 2.2);
    shadow(g, 330, 654, 100, 0.2, 30);
    const dad = figure(g, {
      ...DAD,
      x: 330,
      y: 652,
      h: 470,
      shirt: '#4a617c',
      sleeves: true,
      shoe: '#4a3527',
      nod: 0.05 * swing,
      arms: [
        [-20, -8],
        [70 + 24 * swing, 96 + 40 * swing],
      ],
      light: -1,
    });
    hat(g, dad.head, '#8d3f3a');
    const x = 610 + 40 * Math.sin(s * 0.9);
    shadow(g, x, 654, 90, 0.2, 30);
    const f = figure(g, {
      ...child(scene),
      x,
      y: 652 - Math.abs(Math.sin(s * 3.6)) * 16,
      h: 380,
      face: -1,
      shirt: '#c96a86',
      sleeves: true,
      shoe: '#7a4a2a',
      arms: [
        [-120 - 30 * swing, -150 - 20 * swing],
        [120 + 30 * swing, 150 + 20 * swing],
      ],
      legs: [
        [-14, -4],
        [14, 6],
      ],
      light: -1,
    });
    hat(g, f.head, '#f1b833');
    const flakes = rng(index, 'snow');
    for (let i = 0; i < 90; i++) {
      const fx = flakes.next() * PW + Math.sin(s + i) * 9;
      const fy = (flakes.next() * PH + s * PH * flakes.range(0.05, 0.14)) % PH;
      dot(g, fx, fy, flakes.range(2, 5), 'rgba(255,255,255,.85)');
    }
  },
  park(g, scene, s) {
    // Keeping a ball in the air.
    const beat = (s * 1.25) % 1;
    const high = 4 * beat * (1 - beat);
    const kicks = Math.max(0, 1 - Math.min(beat, 1 - beat) * 6);
    shadow(g, 430, 656, 120, 0.32, -30);
    shadow(g, 566, 656, 50 - high * 16, 0.3 - high * 0.12, -10);
    figure(g, {
      ...child(scene),
      x: 430,
      y: 654,
      h: 500,
      shirt: '#4f7fb0',
      pants: '#2b3a63',
      shorts: true,
      socks: '#f3efe6',
      lean: -4,
      legs: [
        [-6, -4],
        [10 + 42 * kicks, 4 + 34 * kicks],
      ],
      arms: [
        [-34 - 12 * kicks, -20],
        [34 + 16 * kicks, 24],
      ],
      light: 1,
    });
    ball(g, 566, 566 - high * 290, 30);
    glow(g, 850, 80, 620, 'rgba(255,218,140,.45)');
  },
};

function child(scene: Scene) {
  const { hair, skin, tail } = standInChild();
  return { age: scene.age, hair, skin, tail: tail ? 0.4 : 0 };
}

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
