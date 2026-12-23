# Choosing a scene: how fast a strip of pictures comes

Milestone 3c of Phase 3, on 2026-12-23. "Choose scene" lays a home movie on the table as a strip of its
pictures. FFmpeg makes them, for every movie, also the old ones that the window can't play.

## In short

- **A two-hour tape has its strip in a few seconds.** The pictures come one by one, the middle and both ends
  first, so there is something to look at long before the last one.
- **Opened up around a place, it is quicker still**: two minutes of a movie take about half a second, in one go.
- **A disc is the slow one.** Its clock starts again at every recording, so it has to be read from the beginning:
  about nine seconds for two hours. The app goes through it once and keeps enough for every later strip.
- **They hardly take room.** One picture is about 4.6 KB, a whole strip 110 KB.
- **These are best cases.** No real tape, no slow stick and no ordinary laptop was tried.

## What was measured

Made-up moving pictures with noise, two minutes of them repeated to fill the length. Pictures 160 dots high, as
JPEG. Our own FFmpeg, each once.

| Movie | Length | Size | One, in the middle | One, near the end | 24 over all of it | 24 of two minutes |
|---|---|---|---|---|---|---|
| MP4, H.264, 640 × 480 | 2 h | 1.9 GB | 0.95 s | 0.14 s | 3.0 s | 0.45 s |
| Old AVI, XVID, 640 × 480 | 2 h | 1.5 GB | 0.45 s | 0.18 s | 4.7 s | 0.41 s |
| A tape as it was copied, DV, 720 × 576 | 30 min | 6.7 GB | 0.27 s | 0.18 s | 2.8 s | 0.78 s |

- The 24 over all of it are 24 runs of FFmpeg, one after the other. The 24 of two minutes are one run.
- The DV tape is half an hour long, not two.
- 0.95 s was the very first run of all.

A disc (MPEG-2, 720 × 576, 5 Mbit/s, two hours, 4.7 GB), read from the beginning:

| What | Took |
|---|---|
| Counting its pictures, as the app does with every disc to know how long it is | 4.3 s |
| 24 over all of it, only pictures that are whole in themselves | 8.6 s |
| Two minutes at one hour in, only whole pictures | 4.5 s |
| One exact picture at one hour, with every picture before it worked out | 25.9 s |

## How far to trust this

- The files had just been written on a PC with 32 GB of memory, so they may have been read from memory and not
  from the drive.
- The processor was about 69% busy with other work. In the app FFmpeg runs behind everything else, which is
  slower on a busy PC.
- How long it takes in the app itself, from the press to the last picture, was not measured.

## What came of it

- **A long movie is looked into moment by moment, a short stretch is gone through once.** One run for a stretch
  of ten minutes at most, if its pictures are small enough to be quick.
- **A disc is gone through once**, with one picture for every two seconds, and only whole pictures. An opened
  strip then takes the nearest one that is there. Its print shows the small picture while a finger is on the
  strip, because an exact one would take half a minute. The still of the scene that was chosen is made afterwards.
- **Whole pictures only is for discs.** Looking into a movie at a moment and asking for whole pictures is hardly
  quicker, it can be ten seconds late, and near the end it finds none at all.
- **One picture that hangs doesn't hold up the others.** It is given up on after 15 seconds (75 when other
  programs take the processor), and after three in a row nothing more is asked of that movie for this strip.
  The strip can be used without them: its ends move, and an empty place stays paper.
- **On a disc a moment may be one picture off.** A disc doesn't say of every picture when it is. The one that
  FFmpeg called 8.00 seconds was the one of 7.96.
- **Names after moments.** FFmpeg names each picture after its moment in thousandths. Its clock has to be set to
  thousandths first: a movie's own clock rounds 10.5 seconds to the nearest picture, 10.48.
- **100 MB for all strips of a box.** After that the ones nobody has wanted for longest go. The still of a
  chosen scene stays.
