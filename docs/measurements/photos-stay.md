# What it takes when photos stay where they are

Steps 1 to 4 of `docs/phases/phase-photos-stay.md`, in the night to 2027-01-02. Before (0.0.16) everything tipped onto the table was copied whole.

## In short

- **13,000 photos and movies take 377 MB instead of 15,111** until the story is copied in.
- **They are on the table in a little over half the time:** 4 min 26 s instead of 7 min 48 s.
- **A story doesn't wait for copying,** and its photos are as sharp as before.
- **Made with files that were made up, on a fast PC, most of it once.** No real USB drive was tried.

## A very full box

12,600 made-up photos and 400 short movies, 12.7 GB, in year folders. One run each, the finished program.

| | 0.0.16 | Photos stay |
|---|---|---|
| Until the last file was in | 468 s | 266 s |
| Until every print was there | 496 s | 285 s |
| Room taken by then | 15,111 MB | 377 MB |
| Room once the story is copied in, after 400 s | | 3,079 MB |
| The same with "Copy every photo in" | | 13,052 MB |

**Most of those 3,079 MB were movies nobody would see move.** The story held 204 movies. 24 of them play, the other 180 lie beside the line as a
still, and yet all were copied whole. Since then only the still of such a movie goes in, into a saved keepsake too. The box wasn't
measured again after that.

## An ordinary box

300 photos, 647 MB.

| | 0.0.16 | Photos stay |
|---|---|---|
| All on the table | 11.9 s | 7.9 s |
| The story there after the press on Watch | 2.5 s | 1.5 s |
| Photos that were unsharp while shown | | 0 of 11 looked at |

The short stops while it played were at the same places in both, so they don't come from copying.

## What was proven by taking the folder away

`apps/desktop/e2e-app/staying.spec.ts`, with the real program: the family's folder is gone, and the story still plays and is saved as a folder and
as a video. Added again from elsewhere, each photo is whole in its old place and none is there twice.

## How far to trust this

- **One run each** for the very full box. Other work on the PC at that time wasn't written down.
- **No real USB drive or camera card.** A drive of this PC was asked how it is joined to it, and answered. That one on a USB cable
  says so is taken from Windows' own description.
- **The Recycle Bin** is covered by a test of the one function that knows it, not by the whole program.
- **The test of the TV video failed once** in between (one picture 48 of 255 apart, 12 are allowed) and then passed four times. Why isn't known.
