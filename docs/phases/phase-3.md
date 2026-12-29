# Phase 3 — Music and voices

**Status:** Approved on 2026-12-23 (Decided #33), with everything marked *Proposed* and the recommended answer to each
of the four questions at the end. Any of it can change after the feel check.
**Comes after:** Phase 4 (Decided #30), and is built beside the three looks (Decided #34). Nothing here waits for the stick (4d) or for iPhone photos (2.4).
**Runs in:** the Windows app. A keepsake folder and a TV video carry all of it along.

## Words used here

- **Part**: a chapter of the story. **Scene**: the few seconds of a home movie that are shown.
- **Message**: a voice, recorded on the back of a photo. **Dip**: the music going down for a voice, and coming back.
- **Set**: two or three songs that belong together, one for each stretch of a story.

## What you'll see at the end of Phase 3

- **Press Watch, and there is music**, without anybody choosing it. It starts light, grows, goes quiet near the end, and
  its last note falls as the picture comes to rest.
- **The music makes room for every voice.** It is down before the first word, and comes back after the last.
- **Turn a photo over and leave a message** in your own voice. Listen to it, and do it again as often as you like.
- **Choose the scene of a home movie**: the first step, not the eight seconds before it.
- **They grow up in seconds:** every birthday, one after another, in the same spot.
- **Watch, the keepsake folder and the TV video sound the same.** And "None" is one press away.

## What is already there

| Already built | Where |
|---|---|
| A place in the box's file for a message, a scene, a sound file, a series of photos and a pair | `packages/schema/src/project.ts` |
| Which scene of a movie plays, and when: today 8 seconds, from one second in | `packages/engine/src/movies.ts` |
| Every part has a mood: playful, building or quiet | `packages/autobuilder/src/retell.ts` (`arc`) |
| The sound of the TV video, mixed by our own FFmpeg, once or round and round | `apps/desktop/src-tauri/src/pressing.rs` (`mixed`) |
| Sound without a press in the app; a keepsake folder waits for "Play" | `window.rs`, `packages/keepsake/src/Player.tsx` |
| Free songs to listen to, with where each says it is free | [`docs/music.md`](../music.md) |

## The milestones

In build order. Each is one pull request, and the app is whole after each one.

**Voices come before music**, for two reasons. The songs wait for your ears, and voices wait for nothing. And music
can be added to a keepsake any year; a grandmother's voice can't. Music (3d) needs only 3a, so it moves up on the day
your songs are chosen.

### 3a The same sound everywhere

*You'd see:* nothing new. *You'd hear:* home movies about equally loud, so nobody reaches for the remote.

- **One list says what is heard, when and how loud**, worked out from the story alone, like the pictures. Watch, the
  folder and the video all follow it. Today they differ a little: in the video each movie dies away softly at its
  end, in Watch only while it keeps playing.
- **Each movie is measured once.** Loud ones are turned down, and one that is far too quiet gets a louder copy, by 12 dB
  at most. A door that bangs no longer keeps a whole movie quiet, and one where nobody talks isn't made louder. The
  hiss of an old tape stays: what takes hiss away can take a voice with it. *Proposed.*
- **A movie from an older camera, with one channel of sound, is as loud as it was.** Our copies and the TV video make it a
  little quieter today (3 dB).
- All new fields in the box's file are added here, in one go (see "The box's file").

### 3b Leave a message

*You'd see:* turn a photo over, press "Leave a message", and talk. *All proposed:*

- **A moment to get ready.** A thin line moves with your voice, so you see that it hears you. Nothing is kept yet.
  "Start" when you are ready, "Done" when you are through. No countdown and no clock.
- **Then "Listen", "Again" and "Remove".** Undo brings back the one before. What was replaced or removed goes to the
  Recycle Bin when the box is closed.
- **It is safe while you speak.** Every second goes into the box at once. After a power cut, what was said lies on its
  photo the next time the box is opened.
- **In the story**, the photo stays face up while the voice is heard. If there are words on its back too, it turns over
  as it does now. The camera waits until the voice is done. A message is never cut short.
- **One tick, "In the story"**, for the words and the voice together, beside "Listen". Without it, both stay in the box.
  For a message meant for one person only: save their keepsake folder with the tick, and the party's video without it.
- **A recording you already have**, such as a saved voicemail from someone who is gone, can be dropped on a photo.
- When the microphone doesn't work, the app says one thing:

  | What happened | What it says |
  |---|---|
  | No microphone | "No microphone found. Plug one in." |
  | Windows doesn't allow it | "Windows has the microphone turned off." and "Open Settings" |
  | It hears nothing | "We can't hear anything yet." |
  | It is pulled out halfway | "The microphone is gone." What was said is kept |

### 3c The right scene

*You'd see:* pick up a home movie, press "Choose scene", and a strip of its pictures lies under it. *All proposed:*

- **One strip with two ends to drag.** The print shows the moment under your finger; let go, and the scene plays.
- **A two-hour tape:** press near the place, and the strip opens up around it.
- Beside the strip, **"Sound off"** for one movie (only wind, or words that are nobody's business), and **"Another
  scene"**, which makes a second print from the same movie.
- **A home movie gets a back**, with "When was this?", words and a message. In Watch the movie plays first, and then
  turns over.
- A scene can be up to ten minutes. The first dance may be the whole dance; the story is that much longer.

### 3d Music

*You'd see:* four words in the gear menu, under "Music": Warm, Bright, Quiet, None. Each look brings its own, and what
you choose by hand stays when the look changes. *All proposed:*

| The story, for example 6½ minutes | The music |
|---|---|
| The name, and the early years | Light. The first song, from its beginning |
| The school years | It grows, and is at its fullest. If the set has a third song, it comes in here |
| The last part, the letting go | Softer: a quiet song, sometimes only just there. Room for a voice |
| The ending | That song's own ending. Its last note falls as the camera comes to rest, and dies away with the light |

- **Songs change where one part turns to the next.** ~~One dies away, a breath, the other begins; never two at once.~~
  Changed 2026-12-28 (Decided #52): the new song's first beat falls where the old one's next would have, and the old one
  fades away beneath it. Where a home movie is near, they change under it, and the next photo comes with the new song. A song
  that is too short goes round again, one that is too long leaves early, always at the end of a tune. A story of
  two minutes has one song.
- **At a memorial** the music is quiet at both ends and never playful, like the pictures.
- **Voices always win.** Under a message the music goes down to about a fifth. Under a home movie with sound it goes down
  to almost nothing, as there is often other music in it. A movie without sound doesn't hush it.
- **"None"** leaves the movies and the messages. Boxes you already have get music too, until you press it.
- **"Keep playing" and "About an hour"** play the same songs in every round, with quiet in between, where the song is
  set back unheard. A story of
  7 minutes comes round eight times an hour, and so do its songs. Taking turns would need more songs than we have.
- **Building it doesn't wait for the songs.** It is built and tested with made-up tones. Until yours are chosen, the menu
  doesn't show "Music" and keepsakes sound as before. A song then goes in as a file and a sheet of facts, without code.

*Changed 2026-12-25 (Decided #41):* the songs aren't tied to the looks. Under "Music" there is one entry, "Choose
songs", and it opens a list of them all, with a number for each that plays, in its order, and "Listen". People pick any,
in any order, their own among ours; the last one ends the story. The looks only suggest three, until somebody picks, and
"Suggested" brings those back. "None" is now "No music". Everything else above stands. What somebody picked is played
in their order whatever the stretch, also at a memorial, and a song the story has no room for says so in the list.
"Add song" on it opens Windows' chooser for one of their own, which until then could only be dropped on the table.
Several songs dropped at once all come in. In a folder of photos songs stay where they are, as such a folder may hold
hundreds, and one line says where songs go in.

### 3e Growing up in seconds

*You'd see:* one to eighteen in about twenty seconds, just before the quiet last part. *All proposed:*

- **It finds one photo for each birthday**, when the birthday is on the lid and five or more have a photo. "Show
  longer" on another photo of that day puts that one in. Not at a memorial.
- **Each lands on the one before**, and the camera holds still. About a second each, long enough to know a face, and
  on the beat when there is music.
- **Then and now:** at the end the first and the last lie side by side.
- First days of school and marks on the doorframe aren't found: we'd have to guess what is in a picture.

*Built 2026-12-23,* but for the beat, which comes with the music. Chosen while building it: the pile has a place of its
own on the canvas, so the photos also stay where they belong in their years, and in the last view then and now still lie
there side by side. It takes at most twenty birthdays, spread over the years when there are more. In the looks that
write an age under a photo, the ages count up. Eighteen birthdays take 26 seconds with then and now, not twenty.

### 3f On the beat (stretch)

*You'd see:* in Celebration the camera arrives when the music does, and the ball bounces in time.

- A photo is held up to half a second longer to meet the beat, never shorter. The quiet looks don't do this.
- The kick, the strum and the net can be heard, softly: at the start, as a part begins, and at the finish.
- **Only after you have heard 3d with real songs.** If it feels like a trick, it is left out, and nothing is missing.

*Built 2026-12-28 (Decided #49)*, for any song and not only for ours: the owner asked for it before anybody had listened to
the 14. Chosen while building it:

- **The app finds the beat itself**, once for each song, in the background after it has been added; it takes some seconds.
  Until then the story plays as it did before. A box from before gets its beats when it is opened.
- **Every look comes to its photos in time**, the quiet ones too: nobody notices why, it only feels right. A photo is held
  up to 0.6 seconds longer, a flight takes up to a second longer, and before a new part up to 1.6. Party used to cut on a
  beat of its own, every half second; now it takes the song's.
- ~~The picture nods as a beat falls.~~ Taken out the same day (Decided #50): the owner saw it in a film and it would make
  people queasy. So did the camera's rocking in time along the line, from Phase 1c. **The camera never moves with the music**;
  it only comes to a photo on a beat.
- What waits at the start hops in time, the drawings sway in time, and Party's big figures land in time.
- **Where a song has no beat, nothing waits for one.** That is so in long stretches of a freely played piano piece.
- The last note still falls with the last picture. How long a story is now hangs on its songs, by about 7%.
- Left out: the kick, the strum and the net as sounds. They would lie on top of the family's own song.

### 3g Talk over the show

*Asked for by the owner on 2026-12-25: "you should be able to add a voice over at any part of the show. It should lower
the music volume and feature your voice."*

*You'd see:* in Watch, stop anywhere and press "Add voice", then "Start". The show goes on while you talk. When you press
"Done", it plays from just before your first word, and the music is down under your voice.

- **A message belongs to a photo, and the show waits for it. A voice over the show doesn't stop it:** it goes on under
  the voice, over as many photos as they like. Two voices never talk at once, and a message on a photo waits until the
  voice before it is done. After the last picture they can talk on, and the show then lasts until their last word.
- **While they talk the show has no sound**, or the microphone would hear the music from the speakers too.
- **The music goes down to a fifth, as under a message, and a home movie's own sound with it.** Both come back after the
  last word.
- **It goes with its photo.** It is kept as "so many seconds after this photo came", so it stays with what they were
  talking about when photos are added or a look is changed. Its photo always has its moment in the show. If that photo is
  put away or thrown away, the voice stays, with the photo told before it.
- **Within a voice the button says "Change voice":** "Listen", "Again" and "Remove", as on a back. Undo brings it back.
- **It is as safe as a message:** every second goes into the box at once, with its place in the show. After a power cut
  it lies over the show again.
- **The folder and the video have it too.** The folder's own page has no such button: it has no microphone.
- No line of voices along the show, and nothing to drag: that would be the editor this isn't.

## What keeps this from becoming a video editor

- The top bar stays as it is. The gear menu gets four words; a movie in the hand gets two, a photo none.
- No volume sliders, no tracks, no picture of the sound, and nowhere to say when a song starts. The story decides.
- The strip shows one movie, lies under that print, and is gone when you put it down.

## The hard parts

**1. One list for three players.** For each sound: which file, from where in it, when, how long, and a row of points
("this loud at this moment") with straight lines between. It is a pure function of the story, in `packages/engine`,
and takes the place of `loudnessAt` and of the times `packages/keepsake/src/video.ts` gives FFmpeg. As the list knows
what is coming, the dip can begin before the voice does. The page sets each player's volume from it. For the video it is
written out as a track of 1,000 numbers a second that FFmpeg multiplies in: within 0.2 dB and a thousandth of a second,
with no limit on how many voices ([measured](../measurements/keepsake-sound.md)).

**2. A page opened from the disk (O12).** Web Audio is silent there in Edge and Chrome, so every sound is a plain player
with its own volume, set anew with each picture, in the folder and in Watch alike. Tried in Edge, Chrome and Firefox
([measured](../measurements/keepsake-sound.md)): a song and a voice play side by side, and one press on "Play" allows
every later sound. *Not known:* real Safari, and whether the steps of a dip are heard in a real song; both are listened
for in 3a. *If not:* FFmpeg mixes the whole story into one file for the folder, as it does for the video, and the movies
there are silent.
Such a volume only goes down. So everything is set to meet the quieter movies, and what is quieter still gets a louder
copy, made the way old movies already get one (`movies.rs`).

**3. The clock leads, and sound follows.** A song a tenth of a second off is not heard, but one that speeds up is. So
music is never hurried: it is put right only in a dip or between two songs. In Edge, Chrome and Firefox it drifts by less
than a twentieth of a second in 8 minutes, but on a very busy PC it can be held up
([measured](../measurements/keepsake-sound.md)). When the story waits for a movie, the music fades and waits too. That
happens as a movie begins, where it is going down anyway. When nobody sees the page, song and story both stop, and go on
from there without another press.

**4. Songs of 3 to 4 minutes, stories of 5 to 8.** Each song has a sheet, made once: its beats, its last note, how loud
it is, and its "doors", the places where a tune ends and one can come in or go out. The first songs are fitted from the
front, the last one from its last note backwards. What doesn't come out even goes into the fade. Since 2026-12-28 songs
overlap there for a second or three (Decided #52), so a sheet also says when a song is first really heard and after when it
is only a trace of itself; of a family's own song the app measures both. The program can check
that a join is on the beat, but not that it sounds right, so the doors are chosen by ear and joins are kept few.

**5. The microphone: the page or Rust?** Decided #4 says Rust, for fear of recordings that play on one PC and not on
another, and of questions popping up from Edge. Weighed again with the app as it is:

| | The page (WebView2) | Rust (`cpal`) |
|---|---|---|
| Plays everywhere | Yes, if we take the plain sound and not Edge's own kind of recording | Yes |
| A clear voice from a laptop | Edge evens it out and takes away echo and noise | Ours to write |
| Permission | The app can answer Edge's question itself, for the microphone only. Windows can still say no | Windows can still say no |
| Tests without a microphone | Edge has a pretend one | Ours to write |
| New code from others | None | `cpal` (Apache-2.0) |

*Proposed:* the page. It sends plain sound to Rust, which writes it into the box as a WAV (about 6 MB a minute).
*Not tried yet*, so the first thing built in 3b is one minute recorded in the finished app, also to hear whether
taking away noise eats a soft voice; it can be turned off. If it fails, Rust, as decided.

**6. Looking through an old tape.** The window can't play many old movies, and only the scene gets a copy. So FFmpeg
makes small stills for the strip, which fills up as they come, and the copy when you let go. In Phase 2 the copy of a
scene took 0.7 to 5.7 seconds here. Discs have to be read from the start, and will be slower. Measured in 3c.

**7. How loud is right.** Starting values, to be set by ear: the music sinks for about 2 seconds, as the camera sets off to
a home movie, and comes back in 2 to 4, whole again as the camera reaches the next photo. It swells and sinks in a curve, not a
straight line. When the next voice is less than 6 seconds away it only half comes back (Decided #52; it was 0.8 and 2 seconds,
in straight lines). Against its fullest, the music is at 80% in the
light stretch, 55% in the quiet one and 70% at the end.

## What this settles in the decision log

| Item | Proposed |
|---|---|
| #4, the microphone in Rust | **Changed:** in the page, if the first try in 3b works (hard part 5) |
| #17, our songs only | Stays, and a family's own song beside them if you say yes (question 2) |
| #22, a home movie stays face up | **Changed:** it plays, then turns over if there are words on its back |
| O8, finding the beat | Not in the app. A small script finds it once per song, and it is checked by hand. No aubio **Changed 2026-12-28 (#49): in the app, for any song** |
| O12, sound in a keepsake folder | Plain players, turned up and down. Measured, but for real Safari (hard part 2) |
| V1, picking the part | 3c. On screen it says "Choose scene" |
| V5, evening out | One number for each movie, measured once. Nothing done to the sound within it |
| TH5, songs | Two for each look at least, six in all; three are better |
| ST1, the arc | The table in 3d |
| ST2, moments | Birthdays, and then and now, by themselves (3e). A last message is one on the last photo (3b) |
| S2, precious files | Messages are originals: in the box, never in the cache |

## The box's file

A message, a scene, a back on a movie, the birthdays (`seriesId`) and then and now (`pairId`) already have their place.
New, all optional, all added in 3a but the last:

| Field | For |
|---|---|
| `assets[].loud` | how loud a movie, a message or a song is, measured once |
| `nodes[].silent` | "Sound off" |
| `theme.music` | the set chosen by hand, or none; empty means the look's own |
| `theme.songs` | songs of their own (only if you say yes to question 2) |
| `voiceOvers` | voices over the show: which recording, after which photo came, and how many seconds after (3g) |

Boxes made before open unchanged. The other way round, today's app says that a box with these fields is from a newer
Recherish and leaves it as it is (built in 2.5a). Nothing is published, so that hurts nobody. A song we have shipped is
never swapped for another under the same name, so a box sounds the same years later.

**New dependencies:** none, unless the microphone goes to Rust. Songs are CC0, about 5 MB each, so nine add some 45 MB
to the app and at most 15 MB to a folder.

## Tests

- **The list**, for all the made-up lives of Phase 2.5: one song fades into the next in step and without a hole, the last note before the last picture,
  the music down under every voice, and the same moment always the same.
- **The same sound three times:** each stand-in song has a tone of its own and a tick on every beat, so a test knows
  which song it hears and where in it. Fifty moments of the TV video, of Watch and of the folder against the list.
- **The folder**, from the disk, in Edge, Chrome, Firefox and Playwright's WebKit (O5).
- **Private stays private:** without the tick, a message is in neither the folder nor the video.
- **Messages**, with Edge's pretend microphone: again, undo, remove; the app ended halfway; no microphone, not allowed,
  pulled out; a full disk.
- **Scenes:** a two-hour tape, an old kind of movie, a disc, two scenes of one movie, sound off.
- **Hours:** 20 rounds with music, sped up; no more memory than two. No test makes a sound or opens a window.

## Done when

1. At any moment Watch, the folder and the video are within a tenth of a second of the list, and about as loud (1 dB).
2. In every test story of two minutes or more the last note ends with the picture, and no song stops within a tune.
3. No word of a message or a home movie is cut off, or has the music at full height over it.
4. A power cut during a message costs its last second at most.
5. Someone who has never seen the app leaves a message without help.
6. Music makes a TV video take no more than half a minute longer to make.
7. "Keep playing" runs four hours with music, without a gap.
8. No original is changed, and nothing marked private leaves the box.
9. The UI Audit Gate in `AGENTS.md` passes for every milestone.

*Checked 2026-12-24, with made-up songs and voices.* Number 1 is proven for the video: the tests hold it to 0.2 dB,
and to a thousandth of a second. For Watch and the folder it isn't: in Edge songs began within 0.06 s of their place
even on a slowed page, but on a full PC one was up to 0.7 s out for a while, and 1.3 s in Firefox, and the tests allow
0.3 s for a message and 0.6 s for a song (`docs/measurements/keepsake-sound.md`). Number 2 is in the tests, with 400
stories of up to 15 minutes. Number 3 is in the tests for messages. For home movies the music goes down under them, and
the part that plays by itself ends where whoever talks stops for a moment. Where nobody stops within two seconds, or
the wind is as loud as the voice, it can still end in a word (`docs/measurements/keepsake-sound.md`). Number 4: ended
by force in the middle of a word, the app had all but the last second of it the next time; nobody has pulled the plug.
Number 6: over whole videos of 3 min 35 s on a quiet PC, songs took 14 to 18 seconds more. For 8 minutes of story they
are 9 seconds more work. On a PC full of other programs that was almost three minutes by the clock, until the sound
stopped letting all of them go first; whole videos weren't timed again on a full one
(`docs/measurements/tv-video.md`). Number 8 is in the tests. So is number 9, and it was gone through in every
pull request. Numbers 5 and 7 need a person and an evening.

## Your check

1. Watch a real box. Did you notice where one song became another? You shouldn't.
2. Leave a message on a photo that matters. Was there a moment when you didn't dare press?
3. Hand the PC to someone else and say nothing. Do they leave one?
4. Play the video in a room full of people talking. Can you follow the voices?

## Not in Phase 3

| What | Where it goes |
|---|---|
| Words on the front of a photo | Only if people ask. Words have one place, the back, and Watch shows them |
| Putting photos in an order by hand | Only if people ask. A date written on the back moves a photo |
| Photo finishes and crops, from the spec | No phase. Never anything that changes a face |
| Picked-out photos | Built already: "Show longer" (2.5e) |
| Flip-throughs put together by hand | Only if people ask |
| Party, Golden Hour and Postcards | No phase yet. Each will need songs of its own |
| Music from Spotify, YouTube or Apple | Never: it can't be put into a video |

## What the owner decided

Yes to all four as recommended (2026-12-23): the plan, voices first; a song of their own, quietly; a message is heard
unless someone takes the tick away; no musician is paid yet.

1. **Do you approve this plan, with voices before music?** Recommended: yes.
2. **May a family use a song file of its own?** Decided #17 says ours only; #10 and `AGENTS.md` speak of a family's music
   on the PC. *For:* the song they danced to says more than any we could ship. *Against:* most families own no song files;
   a video with a bought song may be muted or blocked online; and we can't choose its doors by ear. Recommended: **yes,
   quietly.** A song dropped on the table is copied into the box and plays last, with ours leading up to it. One line
   says "Online, this song may be muted." No button asks for one, and our songs stay what everybody gets.
3. **Is a message heard in the story unless someone takes the tick away?** Recommended: yes, as with written words. A
   message that starts out private might never be heard by anyone.
4. **May we pay a musician?** [`docs/music.md`](../music.md) guesses $3,000 to $6,000 for five songs: sports, a joyful party
   and graduation have few good free ones. Recommended: not yet. First hear whole keepsakes with the free ones.

**And one thing only you can do:** listen to the ten safest songs in [`docs/music.md`](../music.md), about 40 minutes, and
keep at least six that move you, two for each look. Then put a private test video with each on YouTube, to see whether
anyone claims it. Only hearing real music in 3d waits for this.
