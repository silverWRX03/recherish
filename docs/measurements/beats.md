# The beat of any song: how well it is found, and what a story does with it

Phase 3, 3f, on 2026-12-28 (Decided #49). The app listens to each song once and notes when somebody would tap along, and
which taps begin a bar. The camera comes to the photos by it.

## In short

- **98 of 100 of its beats are right**, on 71 real recordings with known beats, 40 of which nobody had looked at before.
- **It is ahead of our own finder of 2026-12-23, and level with the model ten times its size.**
- **A beat is about 8 thousandths of a second off**, a quarter of one picture of a film. Nobody sees that.
- **Four songs of the 71 are partly wrong**: fast punk and hard rock, one of them live. Photos there come beside the beat
  for a while. Nothing else goes wrong.
- **Of the photos, 99 of 100 come in time** wherever the song has a beat. A story gets about 7% longer.
- **Mostly rock was tried.** Of quiet and classical music there was little with known beats. In a freely played piano
  piece it often finds none, and then nothing waits for one.

## The finder

The first two minutes of each recording, against beats somebody had set by hand. A beat is right within 0.07 seconds.
"Good" is a song with 90 of 100 beats right.

| | Beats right | Songs good | Bars right |
|---|---|---|---|
| Our own finder of 2026-12-23, 32 songs | 91% | 81% | knows none |
| The small model, tried first in Python, the same 32 | 96% | 97% | 91% |
| The big model, ten times the size, the same 32 | 96% | 94% | 89% |
| **The app's own, 31 of these songs** | **99%** | **all with a beat** | **94%** |
| **The app's own, 40 songs never looked at before** | **98%** | **90%** | **95%** |

- The app uses the small model with a search of its own for the steadiest way through; that is what the last two rows add.
- Of the true beats it finds 96% and 93%. Some it leaves out where a song pauses, or it taps half as fast.
- One of the 31 has no beat to tap along with. It says so, and gives none.
- Two minutes of music took about 7 seconds on two cores, with the PC busy. It waits for everything else.
- The recordings belong to somebody and aren't in the repo.

## The story

162 made-up stories in all six looks, with 12, 60 and 200 photos: 90 with our own songs, 72 with made-up ones.

| | |
|---|---|
| Arrivals on a beat, or halfway between two that are far apart | 83% and 6% |
| Where no beat is near: between two songs, or in one played freely | 11% |
| New parts that begin on the first of a bar | 77% |
| Longer than without beats | 7% in the middle, 12% at the most |
| Holds that got shorter | none; Party isn't counted, its own beat of half a second gave way to the song's |
| The ending waits longer for the last note | 1 second in the middle, 3.3 at the most |
| Time to work it out | 2 thousandths of a second, 34 at the most |

The first photo comes 0 to 3.4 seconds later than before, because the first words, the way and the first part each wait for a
beat: after about 12 seconds in Celebration, 14 in Party, 17 in Golden Hour and 18 to 21 in Remembrance.
