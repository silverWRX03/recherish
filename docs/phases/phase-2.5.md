# Phase 2.5 — The story it finds by itself, and the party

**Status:** Approved by the owner 2026-12-22 (Decided #30), with yes to all three questions at the end. Built,
and merged the same day (PR #26 to #33). Choices marked *Proposed* are what is built; any can change after the feel check.
**Comes after:** Phase 2 (`phase-2.md`). Nothing here waits for its milestone 2.4 (iPhone photos).
**Runs in:** the Windows app. The browser version gets everything except the TV parts of "Keep playing".
**A note on names:** Phase 2 has a milestone called 2.5 ("Every home movie"). The milestones here have
letters, 2.5a to 2.5h, so the two can't be mixed up.

## Words used here

- **Part**: a chapter of the story; on the table, a pile with its card. **Hold**: the camera resting on a photo.
- **Undated photo**: one with no date we trust, usually a scan or a photo sent through a chat app.
- **Burst**: photos of one moment, seconds apart. **Look-alike**: the same picture saved twice.

## What you'll see at the end of Phase 2.5

- **Drop in a whole life and the first Watch is already good.** The parts fit the person: a baby's first
  year, a couple's fifty years, a working life, a long life remembered.
- **The camera stops on good photos.** Not on the blurry one when a sharp one lies beside it, and not ten
  times on one busy afternoon.
- **Ten shots of the same smile are one print**, with the others tucked under it. Nothing is deleted.
- **Undated photos are quick to sort.** Pick one up, press the part of life it belongs to, and the next one
  comes to your hand. Or take a whole bundle at once.
- **You can write when it was** on the back: "summer 1994", or "age 5".
- **At the party, it keeps playing.** Laptop on the TV, press "Keep playing", walk away.

## What is already there

The auto-builder is not new work. It has been in the app since Phase 1. This plan only adds to it.

| Already built | Where |
|---|---|
| Parts by age when there is a birthday, by years when there isn't; same photos, same story, every time | `packages/autobuilder/src/build.ts`, `piles.ts` |
| Which photos get a hold, how long, and the mood of each part | `packages/autobuilder/src/retell.ts` |
| "Not sure when" and "Left out" piles, out of the story; "Leave out" and "Put back" | `build.ts`, `moves.ts`, `apps/desktop/src/screens/TableScreen.tsx` |
| Dragging one print onto a pile; it stays there for as long as that pile exists | `moves.ts` (`putIn`), `keepHandWork` in `build.ts` |
| Dates from the camera, then the file name; the file's own date noted, not trusted; exact copies added once | `crates/indexer` (`dates.rs`) |
| Full screen, screen kept awake, Space to pause, buttons that fade | `packages/keepsake/src/Player.tsx`, `useAwake.ts`, `apps/desktop/src/app/wholeScreen.ts` |
| Party settings in every box (`partyMode`: go on after 60 seconds, loop) | `packages/schema/src/project.ts`. **Nothing reads them yet** |

## What one click can't do well yet

Tried on 2026-12-22 with made-up boxes (dates only, no pictures), on the code as it stands:

| Box | What happens today |
|---|---|
| Retirement, age 65, 800 photos | 705 of them land in one part, "These last years", ages 14 to 65. The whole story is 27 holds, 3.2 minutes |
| Memorial, age 84, 300 photos | 268 in "These last years", ages 14 to 84. The first part is played "playful" |
| First birthday, 400 photos | One part, "The early years", 12 holds, 1.4 minutes |
| Ten-day trip, 500 photos | One part, "2026", 12 holds, 1.4 minutes |
| Graduation, 1,000 photos, 600 from one day | 10 of the last part's 12 holds are that one day |
| Graduation, 60 photos and 60 movies | 11.2 minutes; movies crowd out photos |
| Graduation, 2,000 photos and 40 movies | 11.0 minutes |

The same trial turned up five faults. They were mended the same day, in Phase 2 (2.10):

- Hand sorting was lost in a box without a birthday when more photos came in, and so was a part's own name.
- An undated photo put into a part came last in it.
- Watch took most of a minute to start with 2,000 photos. It takes a second or two now.
- With 1,000 photos on the table, hundreds weren't drawn.

## The milestones

In build order. Each is one pull request, and the app is whole after each one.

### 2.5a Getting ready

*You'd see:* nothing new yet, except that a part's card can be given another name.

*Built 2026-12-22.* The camera comes close, the old name is taken by the first letter, Enter or a press anywhere else
keeps it, and Esc leaves it as it was. A long name is written smaller, so it always fits its card.

- **A part can be renamed** by pressing the words on its card. The name stays with its part when more photos
  come in (that much is built, in 2.10). *Proposed.*
- All new fields in the box's file are added here, in one go (see "The box's file").

### 2.5b The right parts for every life

*You'd see:* the seven boxes in the table above, each with parts that make sense. *All proposed:*

- **A long life:** more ages after 18. Starting out (19 to 29), then 30 to 49, 50 to 69, and 70 on. At most six
  parts. A part with fewer than three photos joins its neighbor.
- **A first year or a short life:** by months. The titles promise nothing: "The first days", "Spring",
  "Summer". Never "early" or "last" at a memorial for a child.
- **A couple:** the lid's date line reads "Their wedding day". Parts: before, the wedding, the first years, then
  by decades.
- **A retirement:** the line reads "Their first day" at work. Photos from before it make one part.
- **A trip or a single day:** by days, or by the longest pauses between photos.
- **No date on the lid:** as now, but a new part begins at a real gap in the photos near the even split.
- **A memorial** is quiet at both ends. "Playful" is not used at all.

The lid keeps its one date line; only the words change. A memorial may get a second one (owner question 1).

*Built 2026-12-22.*
- How long the photos span comes first: one evening goes by its pauses, up to two months by days, anything longer by
  the day on the lid. One or two stray dates (a camera whose clock had stopped) don't make a trip twenty years long.
- The lid asks for no day for a trip, because the photos know which days it was. A birthday already written stays.
- A date of death before the birthday is kept as written, with a quiet "before their birthday" beside it, and
  nothing is made of it.
- A first year goes by seasons with the months under them: "Spring 2025", "2 to 5 months old". A couple's story goes
  before the wedding, the wedding, the first years, then decades. A working life goes the same way from its first day.
- In a life of more than twenty years a part with over half of the story is cut in two, at a round age if it can be.
  A day counts for ten photos at most, so one busy wedding isn't half a life.
- A part someone named, gave a favorite or put a photo in keeps its stretch of time when photos are added, unless it
  has grown to 2.5 times its share.
- **How many years.** "Fifty years" is counted from the day on the lid to the day the keepsake is for, not to its
  newest photo: made in February for a wedding day in June, a golden wedding still says fifty. A round year counts
  from eight months ahead, any other from three. With no day on the lid no number is said. A memorial counts whole
  years between the two written days.
- Stand-in lives to look at in development: `?standins=90&life=baby|work|couple|long|trip|day`.

### 2.5c Looking at the photos

*You'd see:* screenshots waiting in "Left out", and the camera stopping on the sharp photo of the three.

Done while the small copies are made, when the picture is already open (`crates/indexer/src/pictures.rs`; the
browser version does the same in `apps/desktop/src/app/smallCopies.ts`). Kept for each photo:

- **How sharp it is.** A blurry photo is **never left out**. It is only passed over for a hold when a sharper
  one was taken near it. A soft old scan among soft old scans loses nothing.
- **What it looks like**, as a 64-bit mark, to find bursts and look-alikes.
- **Whether it is a screenshot.** Those start in "Left out", with one line: "Screenshots are in Left out."
  "Put back" brings one back, and it is never moved again. *Proposed.*

A scan whose date is only the day it was scanned counts as undated (left open in `phase-2.md`, 2.3).
*Proposed:* when the file says a scanner made it, its date is not trusted.

*Built 2026-12-22.*
- Looking takes about 2 ms of the 150 ms of processor time a 12-megapixel photo needs: 1.3% on top, not 5%.
- The app and the browser do the same sums in whole numbers and are tested with the same made-up pictures, so
  they agree to the last digit. A picture with nothing in it to compare (a snowy field) gets no mark.
- A good photo comes out at about 500 to 600 and a blurred one at 150 to 250. These numbers, and how alike two
  marks must be, still have to be tried on real photos.
- Only new photos are judged. Screenshots already in a box from before stay where they are.
- Undated photos that came together get a number, so 2.5f can sort them all at once. The name of their folder is
  read for its year ("Summer 1994") and is never kept.
- A box with no dates at all stays in the order of its files' names until half of its photos have a date.
  Otherwise the first folder with a year on it would turn the whole table around.

### 2.5d Stacks

*You'd see:* a burst as one print with corners showing under it.

- Pick it up and one word more is under it: **"Others"**. They fan out on the table. Click one to put it on
  top. Drag one away and it is a print of its own, for good.
- On top: the one the person chose or wrote on; for look-alikes, the one with the most pixels and a camera
  date; for bursts, the sharpest. *Proposed.*
- A stack is one photo in the story. This settles G6 in the decision log.

*Built 2026-12-22.*
- At most two corners show, however many photos lie under. Fanned out, they all lie side by side, the light goes down
  over the rest of the table, and one line says "Press the one you like best." Esc, or a press beside them, lays them
  together again.
- A stack is picked up, moved, sorted and left out as one print.
- Another photo put on top takes along what was said about the one before: "Show longer", and the words on its back,
  unless it has words of its own. The story then stops at it instead.
- A photo dragged away has its own moment in the story, and is never stacked again. Let go of among the others, it goes
  back.
- Only photos that have just been added start a stack or join one. One that was written on, picked or put somewhere by
  hand never goes under another by itself, and a photo with a date never goes under one without.
- Two photos whose cameras give two different days are never copies, however alike they look.
- Still to try on real photos: school portraits, which have the same backdrop and pose every year, and how alike a
  burst of a moving child is.

### 2.5e Choosing what is shown

*You'd see:* 2,000 photos in, and a story of 5 to 8 minutes that opens in a few seconds. *All proposed:*

- **About 60 holds in the whole story, about 45 in the slow looks**, shared between the parts. In the trial,
  40 holds made 4.1 minutes, and 49 made 7.4 in the slow memorial look.
- **Spread over time as well as over count**, so one busy day can't take a part over.
- **Best first in each stretch:** has words or was picked; near a birthday; sharp; not like the one before.
  A tie is settled by the box's stored seed.
- **About 24 movies play.** The others are in the keepsake as stills. A movie the person picked always plays.
  This changes Decided #22, "Every movie is in the story".
- **About 240 photos and movies in the keepsake** (owner question 2). The rest stay on the table, in their
  piles. Anything picked or written on is always in, even past 240.
- **One more word under a held print: "Show longer"**, which picks it. Press again to undo.

*Built 2026-12-22.*
- 2,000 photos and 60 movies make 5 to 8 minutes in every look. Of the 25 test lives, every one with 100 photos or
  more comes out between 3 and 8.1 minutes; without that being asked for, two of about a hundred photos came to
  2.3 and 2.7. So a story has at least 28 holds from 100 photos on, and fewer, step by step, down to 40 photos.
- The slow looks have 42 holds, not 45, and 14 movies play in them, not 24. More came out over 8 minutes.
- No part of three or more has over 45% of the holds.
- A photo that is picked is held 2.5 seconds longer. It is also bigger on the page, for at least three in each
  part. It stays picked when photos are added.
- The camera's stops are kept in the box. One change by hand (a note, a photo left out) changes that stop only and
  never shuffles the others; adding photos chooses afresh.
- Which 240 are shown is chosen as the keepsake is laid out, so the box itself still holds every photo.
- *Since 2026-12-24:* what is asked for ("Show longer", a note, a message, a movie's chosen scene) comes on top of the
  240, with a moment of its own, and moves nobody else, neither when it is brought in nor when it is taken back.
  Before, one photo brought in made 3 to 33 others leave. The camera's stop remembers that it is only there because
  somebody asked (`asked`).

### 2.5f Sorting "Not sure when"

*You'd see:* a hundred scans sorted in a few minutes, without zooming in and out. *All proposed:*

- **A pill at the end of the row**, "Not sure when", while that pile has anything in it. No number on it.
  Press it and the table glides there, with the prints spread so each can be seen.
- **One at a time.** With an undated print in the hand, the row of parts stays visible. Press a part; the
  print flies there and the next one comes to the hand. "Later" skips one. Esc stops. Undo takes back one.
  At about two seconds each, 100 photos take under four minutes.
- **Drag works too.** A print can be dropped on a pill as well as on a pile.
- **Many at once.** Photos that came together (the same folder, or scanned within half an hour) lie as a
  bundle with a slip of paper on it. Drag the slip and they all go. One Undo brings them all back.
- **A pile's card moves its whole pile** when dropped on another pile, on a pill or on "Left out".

*Built 2026-12-22.*
- The next print is in the hand about half a second after a part is pressed. A second press may come sooner: each
  print goes where its own press said.
- An undated print comes to the hand picture side up, to be looked at. "Turn over" gives its back, with the line
  "When was this?" ready to write on. Enter sends the print to that date's place and the next one comes; words with
  no date in them stay on its back, and it waits for later.
- If a part is pressed after a date was written, the part counts. What a person said last wins.
- A print that was put off with "Later" comes round again once the others have been seen. Undo brings its print
  back to the hand.
- For whoever finds them there are keys: 1 to 9 for the parts, the arrows for the next and the one before, Delete to
  leave a photo out.
- The pile is now laid in rows, with nothing on anything else. In a box made before, it is laid out that way when
  photos are next added.
- Moving a whole pile, or a bundle, needs the mouse. One print at a time can be done from the keyboard.

### 2.5g "When was this?" on the back

*You'd see:* turn a photo over, write "summer 1994", and it finds its place.

- One faint line above the note: "When was this?" It is gone as soon as you write. Home movies get it when
  they get a back (Phase 3); until then they are sorted with 2.5f.
- It understands "1994", "summer 1994", "July 94", "7/4/1994", "age 5", "Christmas 2001" and "the 90s". Words it
  can't read stay as written and change nothing. No red, no message. *Proposed.*
- What a person writes wins over the camera, whose date is kept underneath. This also mends a camera whose
  clock was wrong.
- A folder called "1994" or "Summer 1994" dates the undated photos in it, unless that year is also the year
  of the files themselves, which is probably when they were scanned. *Proposed.*

*Built 2026-12-22.*
- The words are kept as soon as the line is left. The photo goes to its place when it leaves the hand, so nothing
  moves under someone still writing. All that was written on one back, and the move, is one step for Undo.
- A photo whose date is known shows it faintly on the line ("July 4, 2014"), so a wrong clock can be seen and
  written over. Rubbing the words out brings the camera's date back.
- Also read: "6 months old", "3rd grade", "5th birthday", "Thanksgiving 2010", "1994 to 1996", "summer, age 7", and
  "7/4/1994" the way this PC writes dates. Not read: "before 1994", "July 12" with no year, "route 66", and two dates
  that don't fit together. About 140 phrases are in the tests.
- In a box where no photo has a date the parts are only the order of the files' names, so there is no place to go
  to. The photos stay where they lie until every one has a date.
- "Age 5" and "3rd grade" are read again when the birthday on the lid changes. School is taken to start in the
  September after they turn five.
- The words are for the table. They are not shown when a back is turned over in Watch.

### 2.5h Keep playing

*You'd see:* the keepsake on the TV, going round all evening, and nobody can break it. On screen it is called
**"Keep playing"**, because "Party Mode" is the wrong word at a memorial. *All proposed:*

- **Where:** inside Watch, beside Pause when the mouse moves, and at the end beside "Watch again". The top bar
  gets nothing new.
- **Full screen on the TV.** If exactly one other screen is connected, the window goes there and comes back
  afterwards. Otherwise it stays where it is.
- **Round and round.** The ending goes quiet, rests for a few seconds, and the opening begins again.
- **Awake, with sound.** The PC won't sleep or dim, and sound needs no press to start (O13).
- **A bumped key or mouse does nothing**, and no buttons appear. Space or a click pauses. It goes on by itself
  after a minute (`partyMode.idleReturnSeconds`).
- **To stop:** hold Esc for two seconds. While paused, there is also a "Stop" button. No PIN (the spec had one):
  a forgotten PIN at a party is worse than a curious guest.
- **One box.** Playing every box in turn could show guests a surprise meant for someone else, or a memorial.

*Built 2026-12-22.*
- The rest between two rounds is 7 seconds, in the dark. Which moment is shown is worked out from the time alone
  (`packages/engine/src/rounds.ts`), so every round is the same as the first.
- A tap on Esc says how to stop. A pause nobody ends goes on by itself after a minute.
- A home movie that isn't ready within 10 seconds shows its still for that round, so one bad file can't stop the
  evening. After the PC has slept, the story goes on from where it was.
- The app looks every 2 seconds whether the TV is still there. With its cable pulled, the window comes back to
  the PC's own screen and plays on.
- F5, printing and the browser's other keys do nothing in the built app.
- "Keep playing" is on a keepsake folder's own page too, for a party without the app. There the browser may still
  want one press before it gives sound.
- Twenty rounds take no more memory than two.
- Not tried yet: a real TV cable pulled out and put back, and a second screen that is scaled differently.

*Since 2026-12-25* it is on the table too, because nobody found it inside Watch: a small arrow joined to the Watch
button opens "Watch" and "Keep playing". It is one split control, so the bar still has five.

## The hard parts

**1. Judging sharpness fairly.** The usual measure (how much each pixel differs from its neighbors) calls a
portrait with a soft background blurry. So the photo is cut into tiles and only its sharpest tiles count,
adjusted for contrast. It is measured on the 1280-pixel copy, about what a TV shows. It is only ever compared
with photos taken near it. It can't see closed eyes. That would need face reading, and we don't do that.

**2. Speed for 2,000 photos.** Trial: sharpness and mark together took about 1 ms a photo on a 480 x 360
picture, in one thread of plain JavaScript. The 1280 copy has seven times the pixels: about 14 seconds of
processor time for 2,000, shared between the cores, and less in Rust. Adding 2,000 photos takes about 50
seconds today. Target: no more than 5% on top. *This is an estimate; 2.5c measures it.*

**3. Look-alikes without mistakes.** The mark is a 9 x 8 gray picture turned into 64 yes-or-no answers (is this
square lighter than the next?). Starting values, to be tuned on real photos:
- Burst: at most 10 answers differ, and taken within 10 seconds of the one before.
- Look-alike: at most 3 differ, the same shape, any date.
- Plain pictures (a snowy field, a dark room) give marks that say little. Those are never stacked by mark alone.
- A wrong stack takes one drag to undo, and it stays undone.

**4. Screenshots.** Either the file's name says so, or it has no camera's name in it and is exactly the size of a
phone's or tablet's screen. A photo sent through a chat app also has no camera's name, but almost never that
exact size. When in doubt it stays in.

**5. The same story on every PC.** What was found about a photo is stored in the box and never worked out again,
so a box moved to another PC tells the same story, even if a later version judges better.

**6. Boxes that already exist.** A story the person has worked on must not change under their hands. New rules
apply when photos are added or the lid changes, as today, and never undo hand work. Undo brings back the
story as it was.

**7. Looping and `seekTo(t)`.** The round is worked out from `t` alone: which round, and where in it. No second
clock. The TV video's long version (T3, Phase 4) can use the same seam.

**8. Holding on to the screen.** The page's own full screen always ends on Esc, so in the app the window itself
goes full screen (`apps/desktop/src-tauri/src/window.rs`). Staying awake asks Windows directly
(`SetThreadExecutionState`). If the TV is unplugged, the keepsake moves to the laptop and goes on.

**9. What we can't stop:** closing the laptop's lid, an empty battery, a Windows restart, and Windows playing the
sound through the laptop instead of the TV. The help says so in four short lines (G1, when it comes).

## The box's file

New fields, all optional, all added in 2.5a (`packages/schema/src/project.ts`):

| Field | For |
|---|---|
| `meta.since` | the wedding day, or the first day at work |
| `meta.until` | the day they died (only if the owner says yes to question 1) |
| `assets[].when` | from and to, as the person said it; the camera's date stays beside it |
| `assets[].look` | how sharp, its mark, screenshot or not |
| `assets[].bundle` | which undated photos came together: a number, never the folder's name |
| `nodes[].under` | which print it lies under in a stack, or that it was taken out by hand |
| `nodes[].picked` | "Show longer" |
| `chapters[].named` | the part's name is a person's own words, so the builder never writes over it (found while building 2.5a) |

As built, `when` holds the words as written and, when they could be read, the days they mean; a photo dated by its
folder's name has only the days. `look.mark` is missing when the picture is too plain to say anything, and `under` is
empty (`null`) for a print taken out of a stack by hand.

Boxes made before open unchanged. The other way round is the reason to do it once and early: an app from
before this change would call such a box damaged, not "newer" (`crates/boxes/src/check.rs`). Nothing is
published yet, so today that hurts nobody. 2.5a also makes that message right for next time: a box with nothing wrong
but keys the app has never heard of is from a newer Recherish, and is left exactly as it is.

## Tests

- **Story:** the seven boxes above, plus 8 photos, no dates at all, and a memorial for a child. Each checks the
  parts, the number of holds, the length, and that the same box gives the same story twice.
- **Hand work:** place, rename, pick, unstack and leave out; then add 100 photos, with and without a birthday.
  Nothing moves.
- **Looking:** made-up pictures with known blur, bursts, re-saved copies, screenshots and plain scenes. Rust and
  the browser version agree on which is sharper and what is stacked.
- **Dates:** a table of about 60 things people write, including nonsense.
- **Table:** Playwright sorts 20 undated photos by pill, by drag and by bundle, and undoes each. The audit test
  stays as it is: at most five controls in the top bar, chrome under 15%.
- **Keep playing:** a minute of random keys (not Space or Esc) changes nothing; holding Esc leaves; a pause goes on
  by itself; every round shows the same frame at the same moment.
- **Hours:** 20 rounds sped up; memory after round 20 within 10% of round 2. No test opens a window on screen.

**New dependencies:** none. Sharpness and marks are a little code on top of the `image` crate we have. Staying
awake needs one more feature switched on in `windows-sys`, which we also have (MIT or Apache-2.0).

## Done when

1. A folder of 2,000 photos becomes a whole keepsake, ready to Watch, within 60 seconds of dropping it on the
   owner's PC (the spec's own goal). Laying it out takes under 3 of those. Movies may still be getting ready.
2. No test box of 100 photos or more gives a story under 3 minutes or over 10, unless the person picked more.
3. In every test box over 20 years long, no part has more than half the holds.
4. 100 undated photos can be sorted in under four minutes.
5. Nothing done by hand is lost by adding photos.
6. Keep playing runs four hours on a real TV without a stutter, a dark screen or a stuck movie.
7. No photo is deleted, changed or sent anywhere. Every photo the app sets aside can be put back in one move.
8. The UI Audit Gate in `AGENTS.md` passes for every milestone.

*Checked 2026-12-22, with made-up photos.* Number 1: 2,000 photos of 12 megapixels (2.5 GB) were on the table 49
seconds after the folder was dropped on the built app, and Watch was open at 53. That is on the owner's PC, from its
own drive. Numbers 2, 3, 5 and 8 are in the tests. Number 4 follows from half a second between two photos; nobody has
timed a person yet. Number 7: a photo set aside comes back with "Put back", or by dragging it out from "Others", and
no code writes to an original. Number 6 still needs a real TV and an evening.

## Your check

About half an hour, with real photos:

1. Drop in a real, messy folder. Press Watch before touching anything. Did it stop on photos you'd have picked?
2. Look in "Left out" and under two or three stacks. Is anything there that shouldn't be?
3. Sort ten undated photos. Did you ever have to think about how?
4. Plug the laptop into the TV, press "Keep playing" and leave it on through dinner. Let someone bump the keys.

## Not in Phase 2.5

| What | Where it goes |
|---|---|
| Birthday flip-throughs, then and now (ST2) | Phase 3, with the music they are cut to |
| Music, recorded voices, choosing the part of a movie (V1), writing on a movie | Phase 3 |
| Save & Share, the TV video, its hour-long version (T3) | Phase 4 |
| The other three starter looks: Party, Golden Hour, Postcards (Decided #12) | No phase yet; needs one |
| Help for getting photos out of Google and Apple (G1, G4) | No phase yet; best before the first release |
| Guests exploring the keepsake by hand; several boxes in turn | Only if people ask |

## Only the owner can decide

Answered 2026-12-22: yes to all three (Decided #30).

1. **May the lid of a memorial ask, if the family likes, for the day they died?** Recommended: yes. The years are
   then shown only when both dates are written, never guessed from the newest photo (ST4).
2. **When a box holds thousands of photos, may the keepsake show about 240, the rest staying on the table?**
   Recommended: yes. Anything you pick or write on is always in.
3. **After this, go straight to Phase 4 (sharing), and do music and voices after it?** Recommended: yes. Families
   could then use a first version sooner (O18).
