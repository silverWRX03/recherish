/**
 * Fitting songs to a story (Phase 3, `docs/phases/phase-3.md`, 3d): which song plays when, where it comes
 * in and where it leaves. Pure, and worked out from the story and the songs' own sheets.
 */
import type { LoudPoint } from './sound.ts';

/** What is known about a song, found once and checked by ear. Times are seconds into its file. */
export interface SongSheet {
  id: string;
  /** Its length, and its last note: after that it only dies away. */
  length: number;
  lastNote: number;
  /** Where a tune ends, and the song can come in or leave. In order; the beginning is always one. */
  doors: readonly number[];
  /** Its beats, in order. */
  beats: readonly number[];
  /** Its loudness as TV stations measure it. */
  lufs: number;
}

/** A stretch of the story that wants a song of its own, in order. */
export interface Stretch {
  start: number;
  end: number;
  mood: 'light' | 'full' | 'quiet';
}

/** A song in the story, as loud as it would be if nobody spoke. */
export interface PlacedSong {
  song: string;
  start: number;
  end: number;
  /** Where in the song it begins. */
  from: number;
  loud: readonly LoudPoint[];
}
