/** Photos made up for the tests: never anyone's real ones. */
import { crc32, deflateSync } from 'node:zlib';

export interface MadeUpPhoto {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** `count` photos, a few in each year, no two alike. */
export function madeUpPhotos(count: number, from = 2008): MadeUpPhoto[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `IMG_${from + Math.floor(i / 3)}0${1 + (i % 9)}15_120000.png`,
    mimeType: 'image/png',
    buffer: png(640, 480, i),
  }));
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
