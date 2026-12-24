/** Photos and movies made up for the tests: never anyone's real ones. */
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';
import { chromium, type Page } from '@playwright/test';
import type { Gray } from '../src/app/seeing.ts';

export interface MadeUpFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** `count` photos, a few in each year, no two alike. */
export function madeUpPhotos(count: number, from = 2008): MadeUpFile[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `IMG_${from + Math.floor(i / 3)}0${1 + (i % 9)}15_120000.png`,
    mimeType: 'image/png',
    buffer: png(640, 480, i),
  }));
}

let movie: Promise<MadeUpFile> | undefined;

/** A few seconds of a ball going by, recorded once in a browser nobody sees. */
export function madeUpMovie(): Promise<MadeUpFile> {
  movie ??= (async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
      const page = await browser.newPage();
      let buffer = await recorded(page);
      // On a full PC the browser may have had no turn to record anything. That isn't for the app to mend.
      for (let again = 0; again < 2 && buffer.length < 10_000; again++)
        buffer = await recorded(page);
      if (buffer.length < 10_000)
        throw new Error(`the made-up movie has only ${buffer.length} bytes`);
      return { name: 'VID_20100704_150000.mp4', mimeType: 'video/mp4', buffer };
    } finally {
      await browser.close();
    }
  })();
  return movie;
}

async function recorded(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const recorder = new MediaRecorder(canvas.captureStream(30), {
      mimeType: 'video/mp4;codecs=avc1.42E01E',
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((done) => {
      recorder.onstop = done;
    });
    recorder.start();
    const begun = performance.now();
    await new Promise<void>((done) => {
      const frame = () => {
        const s = (performance.now() - begun) / 1000;
        ctx.fillStyle = '#9cc4d8';
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = '#c4573a';
        ctx.beginPath();
        ctx.arc(40 + s * 100, 180, 36, 0, 7);
        ctx.fill();
        if (s < 5) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });
    recorder.stop();
    await stopped;
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  });
  return Buffer.from(bytes);
}

/** A photo as a phone saves it: a JPEG, with words of the phone's own beside the picture. */
export async function phonePhoto(name: string, words: string): Promise<MadeUpFile> {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const bytes = await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(640, 480);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.fillStyle = '#d9a35c';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#3c5a48';
      ctx.fillRect(0, 300, 640, 180);
      const jpeg = await canvas.convertToBlob({ type: 'image/jpeg' });
      return [...new Uint8Array(await jpeg.arrayBuffer())];
    });
    const jpeg = Buffer.from(bytes);
    const said = Buffer.from(`http://ns.adobe.com/xap/1.0/\0${words}`, 'latin1');
    const mark = Buffer.from([0xff, 0xe1, 0, 0]);
    mark.writeUInt16BE(said.length + 2, 2);
    const buffer = Buffer.concat([jpeg.subarray(0, 2), mark, said, jpeg.subarray(2)]);
    return { name, mimeType: 'image/jpeg', buffer };
  } finally {
    await browser.close();
  }
}

/**
 * A photo of a kind only the window itself opens (AVIF), with words beside the picture. Browsers can't
 * save one, so this takes one moment of a video of the same family and writes a photo's file around it.
 */
export async function onlyTheWindowOpens(name: string, words: string): Promise<MadeUpFile> {
  const [width, height] = [640, 480];
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let picture: Buffer;
  try {
    const page = await browser.newPage();
    // Making video piece by piece is only for pages from a safe place, such as this PC.
    await page.route('http://localhost/', (route) =>
      route.fulfill({ contentType: 'text/html', body: '' }),
    );
    await page.goto('http://localhost/');
    const bytes = await page.evaluate(
      async ({ width, height }) => {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
        ctx.fillStyle = '#7fa8b8';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#c4573a';
        ctx.fillRect(200, 140, 240, 200);
        const parts: Uint8Array[] = [];
        const encoder = new VideoEncoder({
          output: (chunk) => {
            const part = new Uint8Array(chunk.byteLength);
            chunk.copyTo(part);
            parts.push(part);
          },
          error: (e) => console.error(e),
        });
        encoder.configure({ codec: 'av01.0.04M.08', width, height, bitrate: 2_000_000 });
        const frame = new VideoFrame(canvas, { timestamp: 0 });
        encoder.encode(frame, { keyFrame: true });
        frame.close();
        await encoder.flush();
        return parts.flatMap((p) => [...p]);
      },
      { width, height },
    );
    // A video marks where each moment begins; a photo has no such mark.
    picture = Buffer.from(bytes[0] === 0x12 && bytes[1] === 0 ? bytes.slice(2) : bytes);
  } finally {
    await browser.close();
  }
  const u16 = (n: number) => Buffer.from([n >> 8, n & 255]);
  const u32 = (n: number) => Buffer.concat([u16(n >>> 16), u16(n & 0xffff)]);
  const box = (kind: string, ...inside: Buffer[]) => {
    const all = Buffer.concat(inside);
    return Buffer.concat([u32(all.length + 8), Buffer.from(kind, 'latin1'), all]);
  };
  const says = (text: string) => Buffer.from(text, 'latin1');
  const none = u32(0);
  const start = box('ftyp', says('avif'), none, says('avifmif1miaf'));
  const about = (at: number) =>
    box(
      'meta',
      none,
      box('hdlr', none, none, says('pict'), none, none, none, says('\0')),
      box('pitm', none, u16(1)),
      box('iloc', none, u16(0x4400), u16(1), u16(1), u16(0), u16(1), u32(at), u32(picture.length)),
      box('iinf', none, u16(1), box('infe', u32(0x02000000), u16(1), u16(0), says('av01\0'))),
      box(
        'iprp',
        box(
          'ipco',
          box('ispe', none, u32(width), u32(height)),
          box('pixi', none, Buffer.from([3, 8, 8, 8])),
          box('av1C', Buffer.from([0x81, 0x04, 0x0c, 0x00])),
        ),
        box('ipma', none, u32(1), u16(1), Buffer.from([3, 1, 2, 0x83])),
      ),
    );
  const at = start.length + about(0).length + 8;
  const buffer = Buffer.concat([start, about(at), box('mdat', picture), box('free', says(words))]);
  return { name, mimeType: 'image/avif', buffer };
}

/** Many big photos at once, no two the same to a computer: enough work to be stopped in the middle. */
export function manyBigPhotos(count: number): MadeUpFile[] {
  const one = png(3200, 2400, 1);
  // Before the end mark, a few words of its own.
  const end = one.length - 12;
  return Array.from({ length: count }, (_, i) => ({
    name: `Big ${String(i).padStart(3, '0')}.png`,
    mimeType: 'image/png',
    buffer: Buffer.concat([
      one.subarray(0, end),
      chunk('tEXt', Buffer.from(`Comment\0${i}`, 'latin1')),
      one.subarray(end),
    ]),
  }));
}

/** A scan as a flatbed scanner saves it, which no browser opens: 600 × 400, all one color. */
export function scan(name: string): MadeUpFile {
  const [width, height] = [600, 400];
  const picture = Buffer.alloc(width * height * 3, Buffer.from([196, 87, 58]));
  const entries: [tag: number, kind: 3 | 4, count: number, value: number][] = [
    [256, 4, 1, width],
    [257, 4, 1, height],
    [258, 3, 1, 8],
    [259, 3, 1, 1],
    [262, 3, 1, 2],
    [273, 4, 1, 0],
    [277, 3, 1, 3],
    [278, 4, 1, height],
    [279, 4, 1, picture.length],
  ];
  const head = Buffer.alloc(8 + 2 + entries.length * 12 + 4 + 6);
  head.write('II*\0', 'latin1');
  head.writeUInt32LE(8, 4);
  head.writeUInt16LE(entries.length, 8);
  // How many bits each color has: three numbers, which don't fit in the entry itself.
  const bits = head.length - 6;
  for (const k of [0, 2, 4]) head.writeUInt16LE(8, bits + k);
  entries.forEach(([tag, kind, count, value], i) => {
    const at = 10 + i * 12;
    head.writeUInt16LE(tag, at);
    head.writeUInt16LE(kind, at + 2);
    head.writeUInt32LE(tag === 258 ? 3 : count, at + 4);
    const says = tag === 258 ? bits : tag === 273 ? head.length : value;
    if (kind === 3 && tag !== 258) head.writeUInt16LE(says, at + 8);
    else head.writeUInt32LE(says, at + 8);
  });
  return { name, mimeType: 'image/tiff', buffer: Buffer.concat([head, picture]) };
}

/** The same photo with a camera's record in it, which says when: `2014:09:02 08:15:00`. */
export function takenAt(when: string, photo: MadeUpFile): MadeUpFile {
  const record = Buffer.alloc(64);
  record.write('II*\0', 'latin1');
  // One list, which only says where the camera's own is; and that one, which only says when.
  const lists: [at: number, tag: number, kind: number, count: number, value: number][] = [
    [8, 0x8769, 4, 1, 26],
    [26, 0x9003, 2, 20, 44],
  ];
  record.writeUInt32LE(8, 4);
  for (const [at, tag, kind, count, value] of lists) {
    record.writeUInt16LE(1, at);
    record.writeUInt16LE(tag, at + 2);
    record.writeUInt16LE(kind, at + 4);
    record.writeUInt32LE(count, at + 6);
    record.writeUInt32LE(value, at + 10);
  }
  record.write(when, 44, 'latin1');
  // Right after what a PNG begins with: its mark and its size.
  const [start, rest] = [photo.buffer.subarray(0, 33), photo.buffer.subarray(33)];
  return { ...photo, buffer: Buffer.concat([start, chunk('eXIf', record), rest]) };
}

/** What Google Photos keeps beside each photo in a download. Moments are in seconds since 1970. */
export function googleNote(name: string, taken: number, more: object = {}): MadeUpFile {
  const says = (at: number) => ({ timestamp: String(at), formatted: 'x' });
  const words = { title: name, creationTime: says(1_588_680_000), photoTakenTime: says(taken) };
  return {
    name: `${name}.supplemental-metadata.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...words, ...more })),
  };
}

/** A download as Google Photos and iCloud.com hand them out: zipped. */
export function zipped(name: string, files: MadeUpFile[]): MadeUpFile {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const file of files) {
    const path = Buffer.from(file.name);
    const squeezed = deflateRawSync(file.buffer);
    // How it is packed, when (never said), its check, and its sizes: the same in both places.
    const same = Buffer.alloc(26);
    same.writeUInt16LE(20, 0);
    same.writeUInt16LE(0x0800, 2);
    same.writeUInt16LE(8, 4);
    same.writeUInt32LE(crc32(file.buffer), 10);
    same.writeUInt32LE(squeezed.length, 14);
    same.writeUInt32LE(file.buffer.length, 18);
    same.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), same, path, squeezed);
    const where = Buffer.alloc(14);
    where.writeUInt32LE(at, 10);
    list.push(Buffer.from('PK\x01\x02\x14\0', 'latin1'), same, where, path);
    at += 30 + path.length + squeezed.length;
  }
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(Buffer.concat(list).length, 12);
  end.writeUInt32LE(at, 16);
  return { name, mimeType: 'application/zip', buffer: Buffer.concat([...parts, ...list, end]) };
}

/** A gray picture, exactly as it was drawn. */
export function grayPhoto(name: string, { width, height, light }: Gray): MadeUpFile {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let i = 0; i < light.length; i++) {
    const [x, y] = [i % width, Math.floor(i / width)];
    const at = y * (width * 3 + 1) + 1 + x * 3;
    rows.fill(light[i] as number, at, at + 3);
  }
  return { name, mimeType: 'image/png', buffer: packed(width, height, rows) };
}

/** A hill, a sky and a sun, in colors of their own. */
function png(width: number, height: number, seed: number): Buffer {
  const hue = (k: number) => 90 + ((seed * 47 + k * 71) % 140);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * (width * 3 + 1) + 1 + x * 3;
      const hill = y > height * 0.6 + Math.sin((x / width) * 5 + seed) * 40;
      const sun = Math.hypot(x - 90 - ((seed * 60) % 460), y - 120) < 46;
      const light = sun ? 250 : hill ? 60 + (y / height) * 60 : 235 - (y / height) * 70;
      for (let k = 0; k < 3; k++)
        rows[at + k] = Math.round((light * 2 + hue(k + (hill ? 3 : 0))) / 3);
    }
  }
  return packed(width, height, rows);
}

function packed(width: number, height: number, rows: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  out.set(body, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
