/** A piece of ours as a sound file: played, in its room, and as loud as it can be. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { finished, fromTheSofa, inRoom, type Piano, RATE, type Stereo } from './piano.ts';
import { type Performed, type Piece, perform } from './score.ts';

/** A plain sound file, with 24 bits for each number. */
function wav([l, r]: Stereo): Buffer {
  const size = l.length * 6;
  const out = Buffer.alloc(44 + size);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(36 + size, 4);
  out.write('WAVEfmt ', 8, 'latin1');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 6, 28);
  out.writeUInt16LE(6, 32);
  out.writeUInt16LE(24, 34);
  out.write('data', 36, 'latin1');
  out.writeUInt32LE(size, 40);
  l.forEach((v, i) => {
    out.writeIntLE(Math.round(v * (2 ** 23 - 1)), 44 + i * 6, 3);
    out.writeIntLE(Math.round((r[i] as number) * (2 ** 23 - 1)), 47 + i * 6, 3);
  });
  return out;
}

/** How it sounds, and what the page knows of it: its beats, its parts and its last note. */
export function sounded(piece: Piece, piano: Piano): { performed: Performed; sound: Stereo } {
  const performed = perform(piece);
  return { performed, sound: finished(inRoom(fromTheSofa(piano.play(performed.notes)))) };
}

export function write(sound: Stereo, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, wav(sound));
}
