# The microphone: what was measured

For milestone 3b of [`phase-3.md`](../phases/phase-3.md), "Leave a message", on 2026-12-23. The scripts are in
[`spikes/microphone/`](../../spikes/microphone/). **The PC's own microphone was never opened.** Edge pretends to have
one, and hears a file: a voice made by Windows' own speech, 20 seconds, never played aloud.

## In short

- **The page can do it**, so nothing has to be written in Rust for the microphone. The app answers Edge's question
  itself, and nobody is asked.
- **A soft voice is brought up; the hiss stays in.** Taking the hiss away took weak syllables with it, and what isn't
  recorded can't be brought back. The hiss can still be taken out of a copy later.
- **Without care, sound is lost on a busy PC,** and the last word with it. The first way did lose some, in the app
  itself. Now the microphone's own track is read: on a full PC it comes later, and all of it comes.
- **Not known:** how it does with a real microphone in a real room, and how any of it sounds. Nothing was listened to.

## 1. What Edge does to a soft voice

Six recordings, each made with every setting: the voice as it is, 20 dB softer and 32 dB softer, each in a very quiet
room and with the hiss of a cheap microphone. Every hundredth of a second of the made-up voice is a strong syllable, a
weak one (15 to 35 dB softer) or a pause; the numbers are the middle of each, in dB. "Lost" is how much of the weak
syllables came out more than 10 dB further below the strong ones than they went in.

| Soft voice (-20 dB), hiss | Strong | Weak | Pause | Lost |
|---|---|---|---|---|
| As it went in | -37.8 | -54.5 | -65.3 | |
| Nothing | -37.9 | -54.3 | -65.5 | 1% |
| Echo taken away | -38.3 | -54.8 | -67.5 | 2% |
| Noise taken away | -38.9 | -57.2 | -84.2 | **10%** |
| **Loudness evened out** | **-22.9** | **-39.5** | **-50.1** | **1%** |
| Noise and loudness | -22.0 | -40.0 | -67.3 | **10%** |
| All three | -21.9 | -39.3 | -67.2 | **11%** |

What was lost in all six:

| | Nothing | Echo | Noise | Loudness | Noise and loudness | All three |
|---|---|---|---|---|---|---|
| As it is, quiet | 2% | 3% | 3% | 1% | 3% | 1% |
| As it is, hiss | 2% | 2% | 7% | 1% | 5% | 3% |
| Soft, quiet | 2% | 2% | 4% | 2% | 4% | 4% |
| Soft, hiss | 1% | 2% | 10% | 1% | 10% | 11% |
| Very soft, quiet | 2% | 2% | 6% | 1% | 13% | 15% |
| Very soft, hiss | 1% | 1% | **45%** | 1% | **45%** | **41%** |

- **Loudness evened out:** a soft voice comes up by 15 dB, a very soft one by 18 to 27, and one that is loud enough
  stays. Weak syllables keep their place under the strong ones. The hiss comes up along with it, to about -50 dB.
- **Noise taken away:** 19 dB less hiss, and it eats soft voices, the softer the more. That is what the plan feared.
- **Echo taken away** changes little here. It is for calls, where the other side is heard in the room. Nothing plays
  while a message is left.

**Chosen: loudness on, noise and echo off.** (`HOW` in `apps/desktop/src/app/recorder.ts`)

One made-up voice, once each: a percent or two says nothing, the tens do. With a real microphone Edge may also turn up
Windows' own slider for it, as it does in calls; a pretend one has no slider.

## 2. Whether all of it arrives

A noise that is nowhere the same goes in, so each moment that comes out says where in the noise it is from. "Behind"
is what has been heard and has not reached the page yet: whoever presses "Done" then has said it already.

**The first way, given up.** The microphone went through a worklet, in a place for sound that opens no speakers, with
0.2 s to spare. In 45 seconds on a busy PC it lost nothing and was 0.19 s behind at most, so it was chosen, with 0.3 s
more after "Done". Then the app itself was measured, while the PC was full:

- A minute of noise lost 1.0 s, all of it between second 4 and second 17. A very soft voice lost 0.07 s.
- In another run it was up to 0.74 s behind. "Done" waited only 0.3 s, so the last word would have been cut off.

The reason was found by holding up the thread the sound is made on, on purpose (`held-up.mjs`). Whenever that place
misses its turn, the sound waits inside Edge, and **it never catches up**. Edge keeps about a second for it. When that
is full, what comes next is thrown away.

| In plain Edge, over 22 seconds | Lost | Behind at the end |
|---|---|---|
| Worklet, no speakers, 0.2 s: not held up on purpose | Nothing | 0.34 s |
| The same, held up once for 0.5 s | Nothing | 0.39 s |
| The same, three times | **0.27 s** | **1.13 s** |
| The same, once for 2 s | **1.30 s** | **0.91 s** |
| Worklet, no speakers, nothing to spare: not held up on purpose | **4.2 s** | 0.05 s |
| Worklet, speakers opened, 0.2 s: once for 2 s | **0.90 s** | 0.06 s |
| **The track itself, beside all sixteen of these** | **Nothing** | |

The PC was full anyway, so some were held up for longer than was asked.

**Chosen: the track itself** (`MediaStreamTrackProcessor`). In the app's own window, three times 55 seconds with the PC
at 100%, it lost nothing. In plain Edge each piece was there after a few thousandths of a second, and when the page
itself was held up for 8 seconds, all of it still came, and it caught up. Its times keep step with what comes, so the
recorder knows when it has everything that was said before "Done", and whether something never came.

- **Only Edge and Chrome have it,** and not by any standard for sound. Where it is missing or gives nothing, the
  worklet is used, and now waits after "Done" for as long as it is behind.
- **It is read whatever its rate,** and brought to 48,000 by ourselves (`ourRate.ts`). At first any other rate went to
  the worklet, and there a gap is never known: while nothing comes, Edge gives the worklet zeros, so the message is as
  long as it was and nobody is told. The tests at GitHub showed it: that PC has no sound device, and by Chromium's source
  it then makes its sound at 44,100. By the same source a microphone whose loudness is evened out comes at 48,000 whatever its own rate, so a
  real one should seldom have been hit.
- **What never comes is silence,** as long as it was (`unbroken.ts`). Otherwise two words would run into one. The
  worklet can't tell exactly: of 0.36 s that were lost, it noticed 0.22, and of a microphone that itself stands still
  it notices little or nothing.
- **What the person is told:** from a quarter of a second missing, one line on the back once the message is kept: "A
  moment is missing. Listen to it once." It goes when they have listened, when they say it again, or when the photo is
  put down. Of less than that nothing is said, and none of it is kept in the box.
- `recorder.spec.ts` holds both ways up, three times and six times. The recorder as it was fails there: the last half
  second before "Done" is missing. A microphone at 16,000, 44,100 and 96,000 is held up there too.

A real microphone goes by a clock of its own, which may differ from the PC's by some hundredths of a second in ten
minutes. That isn't taken for a gap, but it was tried only with made-up times. No real microphone was tried; the other
rates are a made-up tone's.

## 3. In the app itself

In the app's own window (WebView2, Edge 159), without the switch that makes Edge say yes by itself:

- The app's own page gets the microphone without anybody answering, and a page from anywhere else is refused.
- The app tells Edge not to remember the answer, so that a "no" from today can't still count tomorrow.
