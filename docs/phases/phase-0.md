# Phase 0: which videos play on real TVs

Status: the owner gave a USB stick for this on 2026-12-22; the test videos are made. What's left is trying
them on TVs. The answers go in [`docs/tv-compatibility.md`](../tv-compatibility.md).

## Why

Most guests will only ever see a keepsake on a TV, from a USB stick. TVs are fussy: one plays a file that
the next one won't open, or plays it with no sound, washed-out colors, or the edges cut off. Phase 4 makes
that video. Before any of it is written, a handful of short test videos on real TVs settles what the video
should be: T1 (the recipe) and T2 (the stick) in the decision log.

It is a test, not part of the app. Nothing here changes Recherish or goes into a keepsake.

## What it asks of the owner

About six minutes a TV. Plug in the stick, open the folder "TV test", play each video, and say what
happened. Every video starts with a card that says its number and what to look for. Notes can be as short
as "living room, Samsung, about 2019: all play, 5 flickers, 10 loses the red line".

More kinds of TV matter more than more TVs: an old one, a cheap one, a new one, someone else's.

## The videos

Most of them show the same 40 seconds of a made-up keepsake (soccer, stand-in photos), so they can be compared:
the title, a flight between photos, a home movie, and the pull-back to the whole name.

| Number | What it is | What it settles |
|---|---|---|
| 1 First try | T1's recipe: 1080p, 30 pictures a second, 10 Mbps, H.264 Main 4.0 | Whether the plan is right; what the TV does when a video ends (T3) |
| 2 Lighter | The same, spending less where the picture is calm: High 4.0, quality 20, at most 12 Mbps | Smaller files that look as good |
| 3 Older TVs | 720p, Main 3.1, 4 Mbps | What to fall back on |
| 4 Smoother | 60 pictures a second, High 4.2, 16 Mbps | Whether 60 is worth twice the work (T7) |
| 5 Pull-back | The hardest picture, at 10 Mbps | Blocks and shimmer (R5) |
| 6 Pull-back, finer | The same at 20 Mbps | Whether more helps |
| 7 Old tape | An old camcorder's movie, half-pictures and all, in a video of 30 a second: one picture for each two halves | How to treat old tapes (V2) |
| 8 Old tape, second way | One picture for each half | Whether that is smoother |
| 9 Old tape, own speed | A video of 25 a second | Whether TVs here play 25 at all |
| 10 Edges and sound | Marks at the edges, dark and light steps, left and right, a flash with a beep | Safe edges, colors, sound in step |
| 11 Very sharp | 4K, 30 a second, High 5.1, 35 Mbps | Whether 4K from a stick is worth offering |
| Parts | Three short videos in a folder, numbered | Whether a TV goes on to the next by itself (T2) |

## The stick

- FAT32, 1 GB: the kind every TV should read. The videos go in one folder and nothing else is touched.
- After copying, every file is read back from the stick and compared with the one on the PC.
- **Not covered yet: exFAT**, how most sticks of 64 GB and up come. That takes a second stick with the same
  files. It matters only for keepsakes of about an hour or longer, so it can wait.

## Afterward

1. The answers go in `docs/tv-compatibility.md`: the TV's make and rough age, never whose it is.
2. T1 and T2 are settled in the decision log from what the TVs did.
3. The test videos can be made again with [`spikes/tv-test/`](../../spikes/tv-test/README.md).

**Done when** at least three different TVs have been tried, one of them older than about eight years, and T1
has an answer.
