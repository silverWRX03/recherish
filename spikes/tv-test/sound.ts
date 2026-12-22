/** The test's own sound, made from numbers: a small music-box tune, a tone in each ear, and beeps. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CARD_SEC, type Film } from './films.ts';

const RATE = 48000;
const TUNE = [
  0, 7, 12, 16, 12, 7, 9, 16, 21, 16, 9, 4, 5, 12, 17, 21, 17, 12, 7, 14, 19, 23, 19, 14,
];

export function sound(f: Film): { left: Float64Array; right: Float64Array } {
  const partSec = (p: number) => {
    const text = readFileSync(join(process.env.TV_SPIKE as string, `part${p}.h264`));
    // One picture each time a slice that starts a picture goes by.
    let n = 0;
    for (
      let i = text.indexOf('\0\0\x01', 0, 'latin1');
      i >= 0;
      i = text.indexOf('\0\0\x01', i + 3, 'latin1')
    ) {
      const kind = (text[i + 3] as number) & 31;
      if ((kind === 1 || kind === 5) && (text[i + 4] as number) & 0x80) n++;
    }
    return n / 60;
  };
  let sec = f.cardSec ?? CARD_SEC;
  const spans = f.shows.map((s) => {
    const from = sec;
    sec += s.kind === 'keepsake' ? partSec(s.part) : s.kind === 'tape' ? 11 : s.sec;
    return { s, from, to: sec };
  });
  const left = new Float64Array(Math.ceil(sec * RATE));
  const right = new Float64Array(left.length);
  const note = (at: number, hz: number, loud: number, fall: number, pan: number, most = 2) => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < most * RATE && start + i < left.length; i++) {
      const t = i / RATE;
      const v =
        loud *
        Math.min(t / 0.004, 1) *
        Math.exp(-t / fall) *
        (Math.sin(2 * Math.PI * hz * t) +
          0.25 * Math.sin(4 * Math.PI * hz * t) +
          0.1 * Math.sin(8 * Math.PI * hz * t));
      left[start + i] = (left[start + i] as number) + v * (1 - pan);
      right[start + i] = (right[start + i] as number) + v * pan;
    }
  };
  const play = (from: number, to: number) => {
    for (let k = 0; from + k * 0.3 < to - 0.6; k++) {
      note(
        from + k * 0.3,
        261.63 * 2 ** ((TUNE[k % TUNE.length] as number) / 12),
        0.2,
        0.7,
        0.42 + 0.16 * (k % 2),
      );
      if (k % 6 === 0)
        note(
          from + k * 0.3,
          130.81 * 2 ** (([0, 9, 5, 7][(k / 6) % 4] as number) / 12),
          0.22,
          1.3,
          0.5,
        );
    }
  };
  if (!f.shows.length) play(0.5, sec);
  const music = spans.filter((x) => x.s.kind !== 'still');
  if (music.length) play((music[0] as { from: number }).from, sec);
  for (const { s, from, to } of spans) {
    if (s.kind !== 'still') continue;
    if (s.ear)
      for (let at = from + 0.3; at < to - 0.4; at += 0.6)
        note(at, s.ear === 'left' ? 440 : 660, 0.5, 0.25, s.ear === 'left' ? 0 : 1);
    if (s.flash) for (let at = from; at < to - 0.05; at++) note(at, 1000, 0.6, 0.05, 0.5, 0.12);
  }
  return { left, right };
}

export function wav({ left, right }: { left: Float64Array; right: Float64Array }): Buffer {
  const b = Buffer.alloc(44 + left.length * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(b.length - 44, 40);
  const put = (v: number, at: number) =>
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), at);
  for (let i = 0; i < left.length; i++) {
    put(left[i] as number, 44 + i * 4);
    put(right[i] as number, 46 + i * 4);
  }
  return b;
}
