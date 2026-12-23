# The microphone: what was measured

For milestone 3b of [`phase-3.md`](../phases/phase-3.md), "Leave a message", on 2026-12-23. The scripts are in
[`spikes/microphone/`](../../spikes/microphone/). **The PC's own microphone was never opened.** Edge pretends to have
one, and hears a file: a voice made by Windows' own speech, 20 seconds, never played aloud.

## In short

- **The page can do it**, so nothing has to be written in Rust for the microphone. The app answers Edge's question
  itself, and nothing pops up.
- **A soft voice is brought up; the hiss stays in.** Taking the hiss away took weak syllables with it, and what isn't
  recorded can't be brought back. The hiss can still be taken out of a copy later.
- **Without care, sound is lost on a busy PC.** With half a second to spare, none is.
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

A noise that is nowhere the same went in for 55 seconds, by five ways at once, while the PC was busy building. Each
moment that came out says where in the noise it is from.

| | Lost |
|---|---|
| Worklet, no speakers opened | 14 gaps, 0.22 s (in an earlier run 41 gaps) |
| **Worklet, no speakers opened, half a second to spare** | **Nothing** |
| Worklet, speakers opened | Nothing |
| Worklet, speakers opened, `latencyHint: 'playback'` | Nothing, two unsteady places |
| The track itself (`MediaStreamTrackProcessor`) | Nothing |

Chosen: the worklet with half a second to spare. It opens no speakers, which a PC may not have. The track itself does
as well, but only Edge and Chrome have it, and not by any standard for sound.

A real microphone goes by a clock of its own, which may differ from the PC's by some hundredths of a second in ten
minutes. Whether that is heard in a long recording couldn't be tried.

## 3. In the app itself

In the app's own window (WebView2, Edge 159), without the switch that makes Edge say yes by itself:

- The app's own page gets the microphone at once, and a page from anywhere else is refused. Nothing is shown.
- Edge doesn't write the answer down, so a "no" from Windows today doesn't count tomorrow.
