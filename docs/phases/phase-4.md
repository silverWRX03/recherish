# Phase 4 — Sharing a keepsake

**Status:** Approved by the owner 2026-12-22 (Decided #32), with yes to the license exception. Being built, milestone by
milestone. Choices marked *Proposed* are what is built; any can change after the feel check.
**Comes after:** Phase 2.5 (Decided #30), and before Phase 3 (music and voices).
**Runs in:** the Windows app. The browser version, which is for development, gets no Save & Share.

## Words used here

- **TV video**: the keepsake as one ordinary video file (`.mp4`), for a TV, a phone, a tablet or a computer.
- **Keepsake folder**: a folder with a page in it that plays the keepsake in a browser, on any computer, without us.
- **Stick**: a USB stick. **Piece**: about a minute of the TV video, made by itself.

## What you'll see at the end of Phase 4

- **One new button, "Save & Share"**, the fifth and last on the top bar. It asks one thing, on two cards (and of a very
  full box it says under them how many of its photos are in the keepsake: Decided #38):

  | Card | What it says under it | Who it is for |
  |---|---|---|
  | **TV video** | Plays on a TV, phone or computer. | The party, and relatives far away |
  | **Keepsake folder** | Opens on a computer. The sharpest. | The person it is about, to keep |

- **Put in a stick, press "TV video", go and make coffee.** The app says about how long it takes, lets you go on
  working, writes the video on the stick, checks it, and says "Safe to unplug."
- **"Try 20 seconds"** puts a short piece on the stick first, so you can test the TV days before the party.
- **"About an hour"** makes one long video that goes round and round, for a TV that can't repeat by itself.
- **Nothing in it says Recherish** (Decided #18), and nothing private goes along: no note kept private, no photo
  left out, no place where a photo was taken.

**What you won't get yet: music.** It comes in Phase 3. Until then a keepsake is quiet except for the home movies'
own sound. A video made now can be made again, with music, later.

## What is already there

| Already built | Where |
|---|---|
| Writing a keepsake folder: the page, the photos, the part of each movie that plays; whole or not at all. Its button came with 4a | `apps/desktop/src-tauri/src/keepsakes.rs`, `packages/keepsake/src/folder.ts` |
| The page such a folder opens, which waits for "Play" and also has "Keep playing" | `packages/keepsake/player/` |
| Every moment drawn from `t` alone, a photo turning over to its note included | `packages/engine/src/timeline.ts`, `packages/keepsake/src/KeepsakeView.tsx` |
| Going round and round, worked out from `t` alone | `packages/engine/src/rounds.ts` |
| Our own FFmpeg, which can make the TV's kind of video | `ffmpeg/`, `crates/ffmpeg` |
| A window that draws while nobody sees it (for the tests), and keeping the PC awake | `window.rs`, `showing.rs` in `apps/desktop/src-tauri/src/` |
| How fast pictures can be made, measured | [`docs/measurements/tv-video.md`](../measurements/tv-video.md) |

## The milestones

In build order. Each is one pull request, and the app is whole after each one.

### 4a Save & Share, and the keepsake folder

*You'd see:* the button, the two cards ("TV video" says "Not yet"), and a folder you can open on another computer.

- The player page goes along inside the app and is read only when needed (it is 2.4 MB).
- **Photos go in at most 2560 dots long**, pressed afresh. *Proposed.* That is as sharp as a 4K screen can show one,
  and makes a folder of 240 photos a few hundred MB instead of a gigabyte or more (an estimate; measured here). The
  box keeps every photo as it was.
- That also closes a gap: today only JPEGs leave behind where they were taken. PNG, WebP, GIF and AVIF go as they
  are, with whatever they say. Pressed afresh, none of them says anything.
- While it is written, one quiet line at the bottom, as when adding photos: "Saving the keepsake…" and "Stop". Then
  "The keepsake is saved." and "Show me", which opens the folder.
- The licenses of the free code and fonts in the page go into the page, where nobody sees them. Today's page leaves
  them out, and MIT asks for them.

*Built 2026-12-22.*
- **The page is called after the keepsake**: `For Emma/For Emma.html`, with everything else in `media` beside it. The
  spec said `index.html`, a name that tells a parent nothing.
- 240 made-up photos of 12 megapixels went from 998 MB to 287 MB, pressed in 18 seconds on this PC with half its
  cores, so the table stays quick. Real photos will differ.
- A JPEG that is small enough already isn't pressed a second time, which would only make it worse. It still leaves
  behind everything but the picture. A moving GIF becomes a still, as it already is on its print.
- Every photo goes as a JPEG. The tests save a PNG, a JPEG, a TIFF and an AVIF through the app, and look for where they
  were taken in every file of the folder.
- A photo that has gone missing from the box goes along as the small copy the table still shows. If that is gone too,
  the app says "A photo in the story couldn't be found."
- Stop, closing the window and throwing the box away each leave nothing half made. Going back to the boxes or
  watching doesn't stop it. One keepsake is saved at a time.
- Closing the window asks once, as it does for a video: "The keepsake isn't saved yet." **"Keep going"** or **"Close"**.
  With many home movies a folder takes minutes, and it used to be gone without a word (2026-12-23).
- From 20 pieces up, the line also counts them ("12 of 240"), as it does when adding photos.
- The five buttons and the gear still fit the smallest window (640 dots wide).

### 4b The TV video

*You'd see:* press "TV video", choose "This PC", and get `Emma.mp4`, with the home movies' sound.

- The whole chain, as measured in 2.8: home movies first copied to exact pictures, then each moment drawn in a window
  of its own that is never seen, handed to FFmpeg through shared memory, and pressed.
- **First thing built: the chain by itself, in the app.** Its parts were measured one by one, never together. If it
  can't be made to work, the slower way (screenshots, about 11 pictures a second here) takes its place, and the owner
  hears about it before anything else is built on it.
- Before starting, one picture is taken both ways and compared, as 2.8 advises, so that a change in Edge can never
  quietly spoil a family's video.
- **It is the box as it was when you pressed.** You can go on sorting; it changes nothing in the video.

*Built 2026-12-22.*

- The chain works in the app (`filming.rs`, `src/film/`). What it draws is made ready by the same code that fills a
  keepsake folder. The file is called after the person, not the keepsake: `Emma.mp4`, then `Emma 2.mp4`.
- Eight moments are taken both ways before starting, not one, as a single one can miss it. Where to draw the line was
  measured (`docs/measurements/tv-video.md`). Without the faster way, the app goes over to the slower one by itself.
- Every picture of a home movie is the right one and its sound is in its place, both ways, tested with a movie that
  counts its pictures and beeps.
- 240 photos over 18 years: 4 min 16 s of story took 7 minutes here. The line says "Making the video…" and offers
  "Stop"; how long it takes comes with 4c.
- A laptop set to 150% would have made no video at all; it does now (imitated, not tried on one).
- The window nobody sees is left out of Alt+Tab, and goes back beyond the screens when a TV is plugged in where it
  stands.
- **Not known yet:** whether it goes on while the PC is locked. Until 4c the PC may also go to sleep on it.

### 4c Leave it alone

*You'd see:* "About 9 minutes", and a video that gets finished whatever happens to the PC.

- **An honest time**, from timing a few pictures all over the story first, the slow last one included. It is put
  right as it goes. In words, never a percentage or a bar (AGENTS.md: no percent-complete meters).
- **Made in pieces.** Stop, a crash, a flat battery or a Windows update costs one piece at most.
- Closing Recherish asks once: "The video isn't finished." **"Keep going"** or **"Close"**. The next time the box
  is opened: "Finish the video?" *Proposed.*
- The PC doesn't go to sleep meanwhile. The screen may. FFmpeg already runs behind everything else.
- Room on the disk is checked before starting: about twice the size of the video.

*Built 2026-12-22.*

- **The time**: 240 photos over 18 years said "About 6 minutes" when 6.3 were left, and took 6 min 52 s in all
  (`docs/measurements/tv-video.md`).
- **Stop keeps what there is, too.** Press "TV video" again and it goes on from there. "No thanks", or a finished
  video, lets it go.
- **It is gone on with only for the very same story**, made by the very same Recherish. The box's story gets a
  fingerprint: a note, a photo turned or left out, another look or another date make it another story. When it was last
  saved, and what the app found out about a photo by itself, don't. A story that has changed isn't asked about.
- **What there is of it lies in the app's own cache**, never beside the family's files. The place that was chosen sees
  the video only when it is whole; it is copied there under another name first, and half a copy left by a power cut is
  cleared away the next time.
- An unfinished video nobody comes back to is let go after 30 days, and at once when a newer Recherish can't go on with
  it, as the app starts (2026-12-23).
- The pieces hold only pictures. The sound is made once, for all of it, when they are joined, so there is no seam in it.
- **Asked once:** pressing the X a second time while "The video isn't finished." is up closes the app.
- **While the PC sleeps or is locked, no patience runs out.** After a sleep the piece being made is begun again in a new
  window, as the graphics card may have lost what it held. If drawing stops while the PC is locked, it waits and tries again.
- Room is looked for before starting and before each piece, reckoned at the most the recipe allows. "This PC is too full.
  Make some room." is said about the PC itself, "That place is too full. Choose another." about the place that was chosen.
- **Not known yet:** a real night's sleep, a locked PC, a flat battery, shutting down and a Windows update were only
  imitated in the tests. Closing a laptop's lid puts it to sleep whatever an app asks for; the video should go on when
  it is opened.

*For who starts it late and goes to bed, 2026-12-24.*

- **It broke off in the night:** a slip of paper stays until it is answered, where one line used to go after six seconds.
  What is good comes first: "What's made so far is kept.", and then why. "Try again" goes on from there, and asks for
  another place only when that one was full. "Not now" leaves what there is for the next time the box is opened.
- **While it is made** a second quiet line says "Leave the PC on. It finishes by itself.", from the first moment, as many
  go to bed at once. It goes when the time turns out to be under ten minutes. A laptop has to stay open and plugged in,
  and is told so: on its battery, newer ones go to sleep whatever an app asks for. When it isn't certain that it is a
  laptop (a lid, and a battery that isn't only for power cuts), it says "PC".
- **Shutting the PC down before bed, out of habit:** while a video or a keepsake folder is being written, Windows gives the
  reason on its own screen, "The video isn't finished.", and waits for their answer. They can always shut down all the
  same, and what was made is kept. When Windows says that it is critical, nothing is in the way.
- **How long:** nothing is said for the first half minute, as nobody can know yet how busy the PC is. Then rather too long
  than too short. It runs down with the clock, and is put right only when it is clearly wrong: when the PC gets busy,
  "About 25 minutes" may turn into "About 40 minutes" (`docs/measurements/tv-video.md`).
- **All went well:** in the morning it says "The video is saved.", not only "Saved."
- **The PC restarted:** "Finish the video?" says too that what was made is kept, if some of it is.

### 4d Onto the stick

*You'd see:* "On the stick" as the first choice when one is in, and at the end "Safe to unplug."

- One stick in: it is offered by its name. Several, or a drive Windows doesn't call removable: choose the place.
- **Written, then read back from the stick itself and compared**, then ejected. If something else is using it:
  "Something is still using the stick."
- The file lies at the top, with a plain name: `Emma.mp4`, then `Emma 2.mp4`. Nothing already there is touched.
- **Recherish never erases or formats a stick.** *Proposed.* If it is full, locked, or of a kind many TVs can't read,
  it says so in a few words, and offers "This PC".
- **"Try 20 seconds"**: the opening, a home movie with sound, and the last view. It is made of two pieces joined, on
  purpose, so that a seam gets tried on a real TV too.
- **Waits for the TV test** (below), which decides what kind of video this is.

### 4e For the whole evening

*You'd see:* "Once" or "About an hour" on the TV card.

- As many whole rounds as fit in an hour and in one file, with the same rest between them as "Keep playing". The
  pieces are used again, not made again, so it takes hardly any longer.
- **If the TV test shows that older TVs need a lighter video**, both go on the stick, "Emma" and "Emma (older TVs)",
  and nobody has to choose. That one is also the easier one to send to someone.

*Built 2026-12-23*, before 4d, which waits for the TV test. So does the lighter video for older TVs.

- **Two small buttons on the TV card, "Once" and "About an hour".** The card itself still makes it once, so that nobody
  has to choose. The long one is called `Emma (about an hour).mp4`.
- **One more piece is made for it, the rest**: seven seconds in which the finished name stays up, the light goes down
  and the story begins again, as in "Keep playing". The last round has none, so the video ends as the story does.
- At least one round, and as many whole ones as fit in an hour and in 4 GB. The joined round's real size decides that.
- **A video begun as one kind goes on as the other.** Stop "Once" halfway, press "About an hour", and the pieces there
  are get used. "Finish the video?" finishes the kind it was begun as.
- A made-up box of 90 photos and one movie: a story of 1 min 54 s became 29 rounds, 58 minutes and 1.7 GB, in just under
  three minutes. Every one of its 104,973 pictures is as long after the one before as all the others.
- **Not known yet:** whether a real TV plays an hour of it without a hitch. That is for the TV test.

## The hard parts

**1. Joining pieces without a seam.** *Tried while writing this plan, 2026-12-22,* with our own FFmpeg: 9 seconds
made as one piece, and as three joined. Joined the plain way, the first piece slips by two pictures and two of them land
on one moment. With every piece's clock starting from the same later moment (`-output_ts_offset 10`, and 10 plus where
it begins for the rest), written as `mpegts` and joined with `concat:`, all 270 pictures come out evenly spaced and as
good as in one piece. *Not known:* whether a TV minds a seam. The 20-second try finds out.
*Built so in 4c.* A test joins pieces of 30, 39 and 1 pictures and finds every picture in its place, and the sound too.

**2. A window nobody sees.** Edge stops drawing a window that is hidden, so ours stands beyond the edge of every
screen, as in the tests. It needs settings of its own (the older way of drawing), and Edge allows those only with a data
folder of its own. *To find out in 4b:* whether it goes on drawing while the PC is locked, and whether a laptop set to
150% still gives exactly 1920 x 1080.

**3. Photos the canvas may take.** From another address, a photo is left out of the drawing without a word unless the
page asks for it in a certain way (`crossorigin`). The app already allows it; the page doesn't ask yet. It must ask
**only in this window**: in a keepsake folder the same word keeps every photo from loading (tried in Edge).

**4. Every photo sharp.** Watch shows a smaller copy until the right one is there. The video waits for the right one,
every time.

**5. Sound.** One list says what is heard, when and how loud, worked out from the story alone like the pictures.
FFmpeg mixes from that list. In this phase it holds only home movies, each dying away at its end (`loudnessAt`).
Phase 3 adds music and voices to the same list, and the video needs no second way of mixing.

**6. The 4 GB limit.** Older kinds of stick (FAT32) hold no file over 4 GB. The videos made in 2.8 came to 69 to 89 MB
a minute, and T1's ceiling of 12 Mbps would reach 4 GB at about 47 minutes. Stories are 5 to 8 minutes, so only "About
an hour" comes near: it stops at the last whole round that fits. Splitting into numbered parts (T2) isn't needed.

**7. An ordinary laptop.** On this PC, which has a fast graphics card, a story of 5 to 8 minutes should take about 5 to 10.
On a laptop nobody knows. With no graphics help at all, 8 minutes would take 2 hours. The design is the same either way,
because the app times itself and can carry on later; only the waiting differs.

## What this settles in the decision log

All approved with the plan (Decided #32).

| Open item | Proposed |
|---|---|
| T1, the recipe | 1080p, 30 a second, H.264 High 4.0, quality 20 with a ceiling of 12 Mbps, a whole picture every 2 seconds, BT.709 labels put in with `setparams`, AAC stereo. It is test video 2. **The TV test has the last word** |
| T2, the stick | As in 4d. No formatting, no splitting |
| T3, looping | "About an hour" (4e), from `roundAt` |
| T5, notes in the video | Already so: a note marked for the story turns over in the video as in Watch. One kept private is in neither |
| T7, 60 a second | No, unless test video 4 is clearly better: it doubles the making |
| T8 and T9, time and trying | 4c and "Try 20 seconds" (4d) |
| TH6, another look for each copy | No question about it. Change the look, save again |
| V4, exact pictures of movies | FFmpeg's own copy first, as measured |
| V5, evening out loudness | Phase 3, with the music, so that Watch and the video always sound the same |
| O11, getting pictures out | The canvas, with screenshots as the fallback |
| O12, sound in the folder | Nothing to solve until there is music. Moves to Phase 3 |
| O13, sound needs a press | Built: a keepsake folder waits for "Play" |
| O14, iPads and phones | They get the TV video. An iPad can't be counted on to open a folder like ours, and the card says "computer" |

**The box's file doesn't change.** Nothing about a saved video or folder is kept in it.

**New dependencies:** none new to us. Shared memory needs `webview2-com` and `windows`, which Tauri already brings along
(MIT, or MIT and Apache-2.0); the stick needs more of `windows-sys` switched on. The code goes in `crates/export`.

## Tests

- **Same picture:** twelve moments of the video, in each of the three looks and with a favorite, against the page.
- **Pieces:** a video stopped and carried on is the same length, evenly spaced, with every movie's sound within one
  picture of its place.
- **Movies:** stand-ins with a number in each picture, uneven phone movies and old tapes among them. Every number right.
- **The file:** `ffprobe` reads back exactly T1's recipe. Nothing in it or in the folder says Recherish, a file's
  name or a place, for every kind of photo.
- **The stick:** full, locked, pulled out halfway, already holding an `Emma.mp4`. A made-up drive in the tests; a real
  stick by hand.
- **The folder:** opened from the disk in Edge, Chrome and Firefox, and in Playwright's WebKit in place of Safari (O5).
- **GitHub's machines have no graphics card**, so there the videos are a few seconds long.
- The audit test stays as it is: at most five on the top bar. No test opens a window on screen.

## Done when

1. A story of 5 to 8 minutes becomes a video on this PC in no more than twice the time it plays.
2. The time it says at the start is right to within a quarter.
3. The video plays from a stick, whole and with sound, on at least three TVs, one of them older than about eight years.
4. Ended in Task Manager halfway, it is finished after opening Recherish again, with at most one piece made twice.
5. Everyday work at the table stays smooth while a video is being made.
6. A keepsake folder opens with a double-click on a computer that has never seen Recherish.
7. No original is changed, and nothing on a stick or in a folder is ever written over.
8. The UI Audit Gate in `AGENTS.md` passes for every milestone.

*Checked 2026-12-24, with made-up photos.* Number 1: with nothing else running, a story of 4 min 16 s with 240 photos
took 1.7 times as long as it plays, and 5 min 7 s with 300 photos 2.01 times, after the video was made three times as
fast that day. On a PC kept busy by other programs it had been 8.1 times before that. Number 2 isn't met on a full PC,
where the first word was less than half of what it took, nor for short videos, where it errs on the long side; on a
quiet PC the first word for those 300 photos was a fifth too long
(`docs/measurements/tv-video.md`). Number 4 is in the tests. Number 5: with 300 photos the table was as smooth during
a video as without one, but for a single frame of about a fifth of a second, on a full PC and on a quiet one. Number 6: the tests open a folder from the disk in Edge, and in Firefox for
its sound; nobody has tried a computer that never saw Recherish. Number 7: a second video or folder of the same name
is called "Emma 2", and the tests compare the originals before and after a folder is saved. Number 8 is in the tests
and was gone through in every pull request. Number 3 waits for the TV test.

## Your check

1. Save a TV video of a real box. Was the time about right? Could you go on working?
2. Put it on a stick and play it on the TV in the living room. Then on the oldest TV you can find.
3. Give someone the keepsake folder on a stick and say nothing. Do they get it open?
4. Send the video to someone far away, the way you'd send any large file. Did it arrive, and play on their phone?

## Not in Phase 4

| What | Where it goes |
|---|---|
| Music, recorded voices, evening out loudness | Phase 3 |
| Sending it for you: links, email, uploads, accounts | Never in v1 (local-first). You send the file yourself |
| Discs, 4K, 60 a second | Only if the TV test or people ask |
| Guests exploring the folder by hand | Only if people ask, as in Phase 2.5 |
| iPhone photos (2.4) | Waits for sample files. They go into both by themselves once they can be added |
| An installer to download, signing, updates (D1 to D3) | A plan of its own, after this. With Phase 4 done, this is the smallest version a family could use (O18) |

## Only the owner can decide

Answered 2026-12-22: yes to both (Decided #32). The exception is [`LICENSE-KEEPSAKES.md`](../../LICENSE-KEEPSAKES.md).

1. **Do you approve this plan?**
2. **May keepsakes be free of our license?** (L1) The page inside every keepsake folder contains some of our code, and
   the GPL would, on paper, put duties on a family that passes it on. Recommended: yes, by adding a short exception to
   the license: a saved keepsake, with the player inside it, may be shared on any terms. The app itself stays GPL. Needed
   before the first real folder is given away.

**And two things only you can do.** Neither holds up 4a to 4c:

- **The TV test**, about six minutes a TV, with the stick you already have ([`phase-0.md`](phase-0.md)). 4d waits for it.
- **An ordinary laptop** to try 4b on, for the real making time. This plan no longer waits for that, as
  `docs/measurements/tv-video.md` first said, because the answer changes the wait and not the design.
