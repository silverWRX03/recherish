# Music and voices: what was measured

For the plan of Phase 3, on the night of 2026-12-23. It answers O12 (sound in a keepsake folder), and gives V5
(evening out loudness) and "Sound" under the hard parts of [`phase-4.md`](../phases/phase-4.md) their facts. Nothing
here is part of the app. The scripts are in [`spikes/keepsake-sound/`](../../spikes/keepsake-sound/README.md).

## In short

- **A keepsake folder can have music and voices with plain means:** a file beside the page for each, played by an
  `<audio>` element of its own, its `volume` set with every picture. One press is enough for the whole evening.
- **Web Audio is no way:** in Edge and Chrome a file beside the page gives only silence there.
- **A page can turn sound down but never up.** A tape that is too quiet has to be made louder by FFmpeg, in the copy
  we make of it anyway.
- **While nobody sees the page, stop the song.** The page can't turn it down then, and it falls behind. It goes on
  without another press.
- **Each round begins the song again, in the quiet between two rounds.** Set back while it is heard, it clicks.
- **In the video the loudness comes out as asked**, within 0.2 dB and a thousandth of a second, if it is given as a
  small track of its own that is multiplied in. The obvious way, `volume` with a formula, is 11 to 43 ms late and goes
  in steps.
- **One number for each movie evens them out**, measured once. FFmpeg can do it, and so can 40 lines of ours.
- **Not known:** real Safari, real speakers, and how any of it sounds. Nothing was listened to.

## How it was tried

Edge 159, Chrome 159, and the Firefox (155) and WebKit (26.6) that Playwright brings, all without a window. **WebKit
on Windows only stands in for Safari, and poorly for sound:** it has no Web Audio at all, and plays sound with
Windows' own means, not Apple's.

It was night, so nothing could be heard: Edge, Chrome and Firefox were muted, WebKit's sounds peaked at -50 dB. The PC
was busy with other work, so no speeds are given here. Gaps and places in the song were counted on the sound's own
clock instead. All sounds were made up.

## 1. A page opened from the disk

| | Edge | Chrome | Firefox | WebKit on Windows |
|---|---|---|---|---|
| Song and voice at once, after one press | Yes | Yes | Yes | Yes |
| A new voice 12 s later, without a press | Yes | Yes | Yes | Yes |
| `volume` set with every picture | Taken exactly | Taken exactly | Taken exactly | Taken exactly |
| `volume` over 1 | Refused | Refused | Refused | Refused |
| Song against the page's clock, over 2 min | +0.2 ms a minute | +0.2 ms a minute | +5.6 ms a minute | Held up: 0.4 s behind in one run, 1.5 s in another |
| Web Audio, the song a file beside the page | **Silence** | **Silence** | Works | There is none |
| Web Audio, the song written into the page | Works | Works | Works | There is none |

- **How smooth:** from full to a quarter in 0.4 s goes in steps of about 0.03 at 60 pictures a second. On an even, low
  tone, where every step shows, the largest jump was 2.5 times the tone's own in Edge and Chrome, and 4 times in
  Firefox, which drew only half as many pictures. A hard cut is about 60 times. Whether 2.5 can be heard in a real
  song has to be listened to.
- **Drift is no matter.** But a song that was held up, as WebKit's was in leaps of up to 0.2 s while the PC was very
  busy, stays behind until somebody puts it right. Setting the volume doesn't seem to be what held it up: tried by hand
  for 40 seconds at a time in quieter minutes, it kept time with it and without.
- Edge and Chrome were muted and may have gone by the PC's clock, not a sound card's. Firefox also says only now and
  then where the song is, up to 0.1 s off, so for it only the steady change counts.
- **The silence** is a rule of Edge and Chrome, which they also say: every file on the disk counts as from elsewhere.

**The song written into the page** (as a `data:` address, or as text made into a blob, in the page or in a script file
beside it) takes a third more room: 4 minutes at 160 kbit/s are 4.7 MB as a file and 6.3 MB as text. Edge, Chrome and
Firefox played all three, also through Web Audio. WebKit on Windows played none of them, while it played the file. How
much later it starts can't be said from a busy PC. Nothing needs it, as long as `volume` is enough.

**A hidden page** (another tab in front; only Edge and Chrome could be tried):

- No pictures are drawn, and a timer comes once a second at best. So nothing turns the song down under a voice.
- The song goes on, but on this busy PC it falls behind: Edge lost between nothing and 2.3 s in five tries of 5 to 60
  s, Chrome at most 0.2 s in three. While the page was seen, neither lost anything in two minutes.
- Stopped the moment the page is hidden, and played when it is back: both work, the second without a press.

**Why the first go hung in Edge.** It wasn't Edge. The script worked out the volume from the moment that comes with
each picture, and that moment is the picture's own: up to 14 ms *before* the moment the page had just asked for. So
the way down began at 1.002 or 1.03 instead of 1, the browser refused it, the loop broke without a word, and the page
waited for it for ever. Edge and Chrome did it 9 times out of 10, Firefox 5. Any volume must be held between 0 and 1,
as `loudnessAt` already does.

## 2. Beginning again

What the song gave was written down number for number and looked up in the song itself. In Edge and Chrome that is
only possible with the song written into the page.

| | m4a | wav |
|---|---|---|
| Set back to 0 while it plays | 5 to 16 ms missing | No gap |
| `loop`, over its own end | 19 ms of silence | 11 ms; none in Firefox |
| Played again when it has `ended` | 19 ms; 35 in Firefox | 11 ms; 19 in Firefox |
| Set back while stopped, then played | Sets in 5 to 8 ms late | At once |
| Asked for 7.3217 s | Begins at 7.324 to 7.327 | Begins at 7.319 to 7.322 |

- **The place is exact to about 5 ms**, far finer than an eye or ear could tell against a picture.
- **There is a click.** Cut off in the middle of a wave, the tone jumped by 80 to 96% of its loudest at once. Turned
  down to nothing first, set back, and turned up again over 0.25 s: 7 to 8% in Edge and Chrome and 18% in Firefox,
  about what turning up that fast gives by itself (a fifteenth with each picture, or an eighth when only half are
  drawn).
- A song of 4 minutes from its file, set back from 200 s, was playing again at once in Edge and Chrome, and within 0.3
  s in Firefox and WebKit on this busy PC.
- **Nothing is seamless in every browser.** A song shorter than the story can't simply go round; it needs an end that
  dies away and a new beginning.

**The rest between two rounds solves it.** It lasts 7 seconds and is dark in the middle (`REST` in `rounds.ts`): the
song dies away, is set back in the quiet, and begins with the opening. Running on instead would make every round
different, and "About an hour" is made of one round's sound used over and over (`over_and_over` in `pressing.rs`). So
the song's place must come from `at`, the moment in the story, never from `t`.

## 3. The same in the video

A story of 8 minutes with 20 voices. The song goes down to a quarter (-12 dB) in 0.4 s before each and comes up in 0.8
s after it: 80 moments with a loudness each. The sound was put into a real video with the app's own recipe (AAC, 192
kbit/s), read back, and held against song and list.

| Way of asking | Off where level | Off on the way down or up | Late by |
|---|---|---|---|
| Nothing asked (what the recipe itself changes) | 0.17 dB | | |
| `volume` with a formula, song from a wav | 2.6 dB | 3.6 dB | **43 ms** |
| `volume` with a formula, song from an m4a | 0.2 dB | 1.2 dB | **11 ms** |
| `volume`, in portions of a thousandth of a second (`asetnsamples=n=48`) | 0.14 dB | 0.2 dB | 0.5 ms |
| `asendcmd`, once a picture | 0.3 dB | 1.5 dB | 17 ms |
| `aeval`, each number by itself | 0.14 dB | 0.2 dB | 0 |
| **A second track, 1,000 numbers a second, multiplied in (`amultiply`)** | 0.18 dB | 0.2 dB | 0 |
| A second track, 48,000 numbers a second | 0.18 dB | 0.2 dB | 0 |
| The numbers mixed by ourselves, FFmpeg only presses | 0.18 dB | 0.2 dB | 0 |

The sound was as long as the song to the last number every time.

**What each costs:**

- **`volume` with a formula** works in whole portions, whose size depends on the file. That is why it is late, and why
  it goes in steps (up to 0.16 of full at once from a wav). Finer portions cure both. But the formula has an end: 95
  voices work, with 96 FFmpeg gives up, also when it reads the formula from a file.
- **`asendcmd`** needs a file of orders (one for each picture on the way down or up). With a thousand orders a second
  FFmpeg was still at it after minutes, so that was stopped.
- **`aeval`** is exact, but works the whole formula out 48,000 times a second for each ear, and has the same end.
- **A second track** at 1,000 a second is a file of 3.7 MB for 8 minutes, thrown away afterwards. It has no end and no
  formula. At 48,000 it is 176 MB and no better.
- **Mixing ourselves** is just as exact, and then cutting, fading, placing and adding up are ours to write too, which
  FFmpeg does today (`mixed` in `pressing.rs`).

**Best: the second track.** The page works out the list of moments, Rust draws the straight lines between them as
numbers, and `mixed` gets one more input.

**One trap:** FFmpeg makes one channel into two by making it 3 dB quieter. A loudness track for one ear took 3 dB off
the whole song. It has to be written for both.

**Too loud together:** a voice and a song that both peak at -1 dB make 3.5 dB more than fits. With the song at a
quarter it fits (one number in 960,000 was over). So the dip also keeps the sound whole, as long as no two voices play
at once.

**What our FFmpeg has:** FFmpeg's own sound filters, about 125 of them. `build.sh` leaves out ways to write and to
reach the network, not filters. The ones that matter here: `volume`, `amultiply`, `asetnsamples`, `aeval`, `asendcmd`,
`amix`, `afade`, `adelay`, `aresample`, `pan`, `alimiter`, `ebur128`, `loudnorm`, `volumedetect`, `dynaudnorm`,
`speechnorm`. It opens MP3, FLAC, Vorbis and Opus, but writes none of them: songs we ship go in as they are or as AAC,
and that only when told `-f mp4`, as it doesn't know the ending `.m4a`.

## 4. Evening out loudness

Made-up movies of 40 seconds: something that talks in words and rests, with more or less hiss. **One number for
each**, aiming at -20 LUFS (loudness as TV stations measure it), at most 12 dB louder, and never so loud that the peak
passes -1 dB:

| Movie | Loudness | Its number | Then | Hiss in the rests |
|---|---|---|---|---|
| Normal | -21.0 | +1.0 dB | -20.0 | -68 to -67 dB |
| Loud phone | -7.1 | -12.9 dB | -20.0 | -56 to -69 dB |
| Old tape, far too quiet | -38.9 | +12 dB (it would need 18.9) | -26.9 | -58 to -46 dB |
| Quiet, with one bang | -32.3 | +0.9 dB | -31.5 | |
| The same, with a limiter on the bang | -32.3 | +12 dB | -24.3 | |
| Nobody talks, only hiss | -48.4 | +12 dB | -36.4 | -52 to -40 dB |
| Silence | none | none | | |

- **Measuring:** `ebur128` says it on FFmpeg's ordinary output (`ebur128=metadata=1,ametadata=print:file=-`), so the
  app can read it as it runs FFmpeg now, with only errors allowed. 40 lines of our own (`measure` in `loud.mjs`) came
  within 0.01 of it on every movie with sound. `loudnorm` was off by 0.1 to 0.5. `volumedetect` gives a plain average,
  rests included: a tape where nobody talks for 20 seconds comes out 3.7 dB quieter than the same tape without that
  rest, against 0.3 with `ebur128`.
- **One bang** (a door, a clap) keeps a whole movie quiet, because its peak leaves no room. A limiter (`alimiter`)
  held down the bang alone: it changed 0.13 of 40 seconds.
- **Only hiss** can be told apart: its loud stretches lie 0.1 dB above its quiet ones, against 17 to 47 where somebody
  talks. It should not be made louder.
- **Leave alone:** tools that change the loudness all along. In 20 seconds without a word they turned the hiss up: the
  voice stood 19.8 dB above it before, 13.5 after `loudnorm` and 11.1 after `dynaudnorm`. One number keeps the 19.8.
  (`speechnorm` kept it here too.) Taking out hiss was not tried; it can take some of the voice with it.
- **The whole movie or the part that plays?** Parts of 8 seconds came out within 1 dB of the whole, for a voice that
  is even. A real tape may not be.

**It can't be done by the page alone.** `volume` goes no higher than 1, and Web Audio is silent in a folder. So louder
has to be in the file. The folder always gets a copy that FFmpeg makes (`cut` in `movies.rs`), and the number can go
in there. In the app a movie that plays as it is has no copy: one that is too quiet would need one.

**Found on the way:** a movie with one channel, as older cameras make them, comes out 3 dB quieter on each side in our
working copies (`-ac 2`) and in the TV video (`amix`). `pan=stereo|c0=c0|c1=c0` keeps it as it was. How loud browsers
play the original was not measured.

### Where somebody stops for a moment (2026-12-24)

The part of a home movie that plays by itself ended eight seconds on, whatever was being said. So the app now listens
for the pauses when it measures a movie, and the part ends in the nearest one, up to two seconds earlier or later (a
quarter of the part, if that is less).

**Tried on speech:** three texts, spoken into files by Windows' own two voices at three speeds, never played aloud. Each
as it is, with hiss over it, and with a rumble as low as wind, 54 movies in all, measured by the app's own code
(`loud.rs`). For parts of 8, 10 and 12 seconds, where the speech was long enough:

| | It ended in a word before | A pause is near | Of those, in a word |
|---|---|---|---|
| As spoken | 34 of 44 | 36 | 0 |
| With hiss | 34 of 44 | 36 | 0 |
| With a rumble | 34 of 44 | 36 | 0 |

- **A pause** is a fifth of a second, 15 dB quieter than the loud moments within a second and a half on either side.
  At 12 dB some were found inside words. Everything under 150 Hz is left out first: with the rumble in, there were no
  pauses at all.
- **"In a word"** means that the voice alone, without what was laid over it, is heard on both sides of the moment a tenth
  of a second into the pause. The sound dies away over a quarter of a second from where the pause begins, so the next
  word can begin very faintly.
- **Where nobody stops within reach** (8 of the 44: one text is a single breathless sentence), or where the wind or a song
  is as loud as the voice, the part ends where it always did, and that can be in a word.
- **Measuring one of these short movies,** its loudness and its pauses together, took one to two seconds on this full PC.
  In a long one the pauses are looked for in the first 34 seconds only.
- **Not known:** real people in real rooms. Several talking at once, simulated beforehand with a second voice behind the
  first, left fewer pauses to find.

## 5. When a picture comes late

Added the same evening, with the player as it is built. A saved folder (a minute with two songs and a message) was
played while the PC was busy to the full, and its page was held up on purpose: three times for 0.9 s, once for 0.4 s.

- **A page draws first and tells the sounds of it afterwards.** When that took over half a second, the player thought
  that somebody had leapt, or that the song was out of place. It was neither: the song had played on, 0.04 to 0.07 s
  from where it belonged. But it was turned down and put right, the message fell silent for a moment, and at the end the
  song stopped in its last note.
- **So each moment is told together with when it was true,** and the sounds reckon from that. Held up in the same
  places, nothing fell silent in Edge any more, and the last note rang on for 1.9 s.
- **Firefox tells an old place.** After it was held up it says for one or two more pictures where a sound was before
  that, so a song seems to be behind by all that time. After a late picture its place is therefore doubted until it has
  moved, and for a second at most, as a song can really stand still. While the pictures come in time nothing is
  doubted.
- **Edge's sound falls asleep.** After some six seconds of silence the next song set off, stood still at its first note
  and needed 0.7 to 1.4 s to wake, on the full PC. It is put right as soon as that is seen.
- **A late picture can swallow a song's first note.** When it comes more than 0.25 s after it, the story goes back to
  that note, so that the song begins at its beginning.
- **Where pictures are far apart, every song was late** (found on 2026-12-24). A song can only begin with a picture, and
  it began with the first one after its time. At GitHub, where no graphics card draws them, it was 0.03 to 0.17 s behind
  in each of 23 rounds; on a page slowed 6 and 14 times on this PC, up to 0.20 s behind. Now it begins with the picture
  nearest to its first note, and on the same slowed page 18 songs were at most 0.06 s out, some early and some late.
- **The first song after a silence was late too** (2026-12-24, Edge). The PC's own sound falls asleep after some
  seconds, and the next song set off 0.12 to 0.16 s after it was asked for in three of six runs, every later one within
  0.05 s. In an evening of rounds it was up to 0.2 s behind. Now such a song is played for a moment between three
  seconds and one before its time, and set back: in four rounds after a silence, two of them on a slowed page, it was
  at most 0.05 s from its place. That moment is played at 0.0001 of full (-80 dB), far too low to hear. At 0 it would be
  no use: by its source, Chromium leaves the PC's sound alone then. Not tried by ear. A song in the first second after
  Watch is pressed has no moment before it, and may still be late.
- **In Firefox that waking brings nothing that could be measured, but it could keep the story waiting.** (2026-12-24,
  a saved folder, three runs with it and three without by turns, the processor at 72 to 100%.) After a silence a song
  was first heard 0.07, 0.17 and 0.11 s after its place with it, and 0.09, 0.10 and 0.09 s without; at a door 0.20,
  0.79 and 0.20 s with it, and 0.61 and 0.27 s without. In one more run without it Firefox took six seconds to set off
  at the door, and the song was heard ten seconds late. But on the fullest PC the waking itself could take more than
  two seconds, with the next picture a second after that: then the song was set back only as its turn came, and the
  story stood for two seconds and waited for it. Now a clock of its own sets it back in time. Three runs with that:
  first heard 0.07 to 0.14 s after its place after a silence, and 0.12 to 0.19 s at a door. In Edge, in the same three
  runs, 0.08 s and 0.02 to 0.05 s.
- **A song that comes in at a door has no time to lose.** (Found on 2026-12-24, when a test at GitHub passed only the
  second time.) It begins at once with a beat, in the middle of its file, as the last song nearly always does. A song
  that took 0.28 s to set off, and as long again wherever it was sent, was first heard 0.65 s after its place, when
  its first beat was over. Now it sets off up to 2 s sooner, unheard, and is put right by then: heard from 0.1 s on,
  within 0.02 s of its place. (Edge, a saved folder, each sound held up on purpose.) A song that begins at the very
  beginning of its file can't set off sooner, and may still lose its first note.

**On a full PC.** The processor stood at 100% all the while, with two of these pages and other tests at once. The
folder was played three times in each browser with nothing held up on purpose. How far each sound was from its place
while it was heard:

| | Latest picture | Message | First song | Second song |
|---|---|---|---|---|
| Edge, 1 | 0.52 s | 0.01 s | 0.45 s | 0.43 s |
| Edge, 2 | 0.33 s | 0.05 s | 0.10 s | 0.71 s, over 0.45 s for 2.6 s |
| Edge, 3 | 0.18 s | 0.02 s | 0.10 s | 0.07 s |
| Firefox, 1 | 0.95 s | 0.21 s | 0.77 s, over 0.45 s for 3.6 s | 0.60 s, over 0.45 s for 0.7 s |
| Firefox, 2 | 0.85 s | 0.16 s | 1.34 s, over 0.45 s for 4.7 s | 0.42 s |
| Firefox, 3 | 0.25 s | 0.26 s | 0.33 s | 0.12 s |

- The message was never further out than 0.26 s, and it was never cut off.
- In the second round of Edge the sound took 1.4 s to wake, so putting the song right at once didn't help; it was put
  right again 3 s later, and fell silent for a moment both times.
- In the second round of Firefox the song itself stood still twice near its end, for up to 2.1 s.
- In Firefox the song also falls silent for 0.3 to 0.7 s as the message begins. That is meant: more than 0.1 s out, it is
  put right while it is quiet under a voice.
- In a round with the four hold-ups Firefox was once held up by the PC itself, for 9.3 s. The story waited, the song
  played on, and was put right within 2 s.

## 6. Small sounds under the story

Measured on 2026-12-31, for stage 8 of [`phase-little-details.md`](../phases/phase-little-details.md). A ball that comes down is another matter than a
song: a tenth of a second late is worse than none. In Edge without a window, with an ear of our own on the page's sound, in a
story of Tennis:

| | The sound, after the story's moment |
|---|---|
| Watch | 0.040 s, give or take 0.002 |
| Watch, at a quarter of the processor's speed | from 0.062 before to 0.035 after |
| The picture of the same bounce, for comparison | 0.016 to 0.033 s |

- **Web Audio is right for these, though it was no way for songs:** that was about files beside the page. These have no files. The page makes them
  itself, so they are heard from the disk as well (`folder-sounds.spec.ts`).
- **Handed over 0.45 s ahead,** each with the moment it is meant for on the sound's own clock. A page that is busy for a moment doesn't
  delay them.
- **When the story waits or is moved** they fall silent within 0.05 s, and are handed over anew.
- **Making them takes no time that is missed:** a ball 5 to 12 ms, a pencil 40, in steps of less than 10 at half speed, before they are needed.
- **In the video** they are in their places to the very number: `video.spec.ts` lays what should be heard beside what is.

## What this means for Phase 3

1. **One `<audio>` element for each song and voice**, files beside the page, `volume` with every picture, in the app
   and in the folder alike. No Web Audio, nothing written into the page.
2. **One list, worked out from `at`:** what is heard, from where in its file, and how loud. The page sets `volume`
   from it; for the video Rust writes it as a track of 1,000 numbers a second. Both hold it between 0 and 1.
3. **The song is left alone while it plays.** It is only put right when it is far off, and best while it is quiet. No
   nudging of its speed.
4. **It dies away in the rest between rounds** and begins again with the opening. Ways up and down take 0.4 s or more.
5. **Hidden page: song and story both stop.** "Keep playing" does that for the story already; "Play" lets its clock
   run on and leaps ahead when it is seen again (`running` in `Player.tsx`; read there, not tried).
6. **When the story waits for a home movie,** the song has to do something. Not tried; the plan must say what.
7. **Loudness: one number for each movie, voice and song,** measured once with `ebur128`, written into the copy.
   Louder by 12 dB at most, with a limiter for bangs, and not at all where there is only hiss. The songs we ship are
   measured by us beforehand.

## Not known yet

- **Real Safari,** on a Mac: all of it. That iPhones and iPads take no notice of `volume` is said in O12, and was not
  tried.
- **How it sounds.** Whether the steps of a dip are heard, whether -12 dB is enough under a voice, whether +12 dB of
  hiss disturbs, whether -20 LUFS is right on a TV. Somebody has to listen.
- **Real speakers and sound cards.** Wireless speakers play late, a tenth of a second or more; nothing here shows it.
- **Edge and Chrome with their sound on.** Muted, they may treat a hidden page more harshly than one that is heard.
- **A hidden page in Firefox:** Playwright's own takes every page for seen, and there is no other on this PC.
- **Real songs, tapes and phone movies.** Everything was made up, and the made-up voice is more even than a real one.
- **Other and slower PCs,** and how long any of this takes. For the video see
  [`tv-video.md`](tv-video.md), "What music adds".
