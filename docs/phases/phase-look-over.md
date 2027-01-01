# Look it over: back and forth, leave out, and a video down to its one moment

**Status:** asked for by the owner on 2026-12-30, to come right after the nine stages of the
[little details](phase-little-details.md). Approved 2026-12-31 (Decided #59); being built. What was built and measured stands step by step at the end.

The owner's words: "we need a way to preview and move through back and forth, pause, reject a photo or video, there also needs
to be a simple way for people to edit video length to focus on say one moment. put this as a step after the details plan".

## What is there today, and why it isn't enough

| They want to | Today | What is missing |
|---|---|---|
| See it before it is done | "Watch" plays the keepsake from the beginning | One can't get to the photo one is thinking of, except by waiting for it |
| Go back and forth | In "Look through", on the table: "Keep" and "Another", only forward | While watching: one photo back, one photo on |
| Pause | Space, or a small button that hides itself | A button that is there and says so |
| Turn a photo or video down | "Leave out" under a print in the hand, on the table; "Another" in "Look through" | To do it where one notices it: while watching. Today one has to stop, find the photo on the table and start again |
| Shorten a video to one moment | The strip of pictures under a home movie in the hand, with an end on each side to drag | Hardly anybody finds it, and it can't be reached from where the video plays |

## What we would build

1. **"Back", "Pause" and "Next" while watching.** Three buttons with their names on them, at the bottom, there as soon as the mouse moves or the
   screen is touched, and gone again while it plays. "Back" and "Next" go to the photo or video before and after, quickly and softly, not in a
   jump. The arrow keys do the same.
2. **"Leave out" while watching.** Paused at a photo or video, it can be left out right there. The story closes the gap by itself and goes on from
   that place; "Undo" brings it back. Nothing is deleted: it lies with the others in "Left out".
3. **"Another" beside it,** as in "Look through": a different photo of the same time.
4. **"Shorten" on a video, while watching and on the table.** The video plays large, its pictures lie in a strip under it, and a bright frame lies on
   the part that will be shown. One drags the frame to the moment, or an end of it to make it longer or shorter, and it plays again at once. "Whole video"
   takes it back. The file itself is never changed.
5. **"The best moment" as a start.** The frame lies on a likely moment already: where something moves, somebody speaks or laughs, or it gets loud.
   Whoever likes it presses nothing.

## Small steps

| Step | What | Done when |
|---|---|---|
| 1 | "Back", "Pause", "Next" | One gets to any photo of a 45-minute story in a few presses, and nothing jerks |
| 2 | "Leave out", "Another" and "Undo" while watching | The story goes on from the same place, in every look and favorite |
| 3 | "Shorten": one frame to drag, in both places | Somebody who has never seen it cuts a 3-minute video to 10 seconds in under a minute |
| 4 | Where the frame lies at first | Tried on real home movies, honestly judged; if it is no better than today, it stays out |

## What has to be thought through

- **A story is laid out as a whole.** Leaving one photo out can move all the others. What has been seen has to stay where it was, and so
  does the moment one is at; otherwise "Leave out" feels like losing one's place.
- **While watching, the screen belongs to the photos** (AGENTS.md). The buttons come only when asked for, and never over the words under a photo.
- **A saved keepsake is a present.** Whoever gets one can go back and forth and pause, but not leave anything out.
- **After a jump nothing is made ahead yet.** A story played in a row makes its next things in the pauses between two pictures. Right after a jump
  they are made at once: in a long story with five favorites, on a slow PC, that was a stop of up to a second and a half (2026-12-31). "Back" and
  "Next" need a way round that, such as a soft fade that lasts until all of it is there.
- **At a party nobody should stop it by accident.** "Keep playing" stays as it is, without the new buttons.

## What was built and measured

### Step 1: "Back", "Pause" and "Next" (2026-12-31)

- **Three buttons with their names on them, at the bottom on the left,** where no words of a photo ever are. What is about the whole show ("Back
  to the table", "Keep playing", "Add voice") stands along the top. All of them come when the mouse moves, the screen is touched or a key is pressed,
  and go by themselves; while the mouse rests on one of them they stay longer.
- **One press is one photo or home movie.** The opening and the ending are places of their own, a part's card is none. Playing, the story goes on
  from there; paused, it stays there. The arrow keys do the same, and so do the little clickers people hold when they show slides.
- **Held down, the photos go by** as small prints over the picture that stands still, slowly first and then faster, and where it is let go of the
  story goes to that one. Several quick presses in a row do the same. So any photo of a 45-minute story is a few presses away.
- **Every press counts** (mended 2027-01-01). Pressed on while the picture of the first press was just coming, the story forgot the presses
  in between and stopped a photo or more short; pressed once more than there are photos, it never got to the ending or the opening, and the
  small print stayed on the screen. Now it only forgets where somebody wanted to go once it is there. The same holds for a held arrow, for a
  press on a part of the story with "Next" right after it, and for "Leave out" with "Next" right after it.
- **Paused, the parts of the story stand along the top** by their names, and one of them can be pressed. No timeline (UI rule 7).
- **One picture goes over into the other.** The old one stands still until all of the new one is made and its photo is there, however long a slow PC
  takes; then it goes over in 0.4 seconds. The browser does that itself (View Transitions). The sound of a home movie goes down just before
  its picture leaves, and the story's clock stands until the new picture is seen.
- **A saved keepsake has them too,** and nothing with which anything could be changed. "Keep playing" at a party is as it was: no new buttons.
- What draws the TV video has not changed.

Measured on a production build at half speed, 1920 by 1080, from the press until the new picture begins to be seen:

| Story | To the next photo or back | Held down, far away | A part far away |
|---|---|---|---|
| Five favorites in Paper, 17 minutes | 0.03 to 0.08 s | 0.2 to 0.7 s | 0.4 to 0.6 s |
| Five favorites in Watercolor, 35 minutes | 0.03 to 0.1 s | 0.1 to 0.4 s | 0.2 to 1.3 s |
| Three favorites in Real, 9 minutes | 0.03 to 0.14 s | 0.2 to 0.5 s | 0.2 s |

Playing without any press there are no more stops than in 0.0.12: in 35 seconds of Guitar in Paper at half speed 8 and 10 of 40 ms and more
in 0.0.12, and 2 and none now.

### Step 2: "Leave out", "Another" and "Undo" (2026-12-31)

- **At the bottom on the right, and only while the story is paused at a photo or home movie.** So nobody takes away the wrong one because it has
  just moved on. On the way from one to the next they are about the one that is nearer. The opening, the ending and a part's card have none.
- **"Leave out" is always in the same place,** whatever else stands beside it, so that somebody can go through many with it. A second press in a
  hurry, before the new picture is there, does nothing: nobody loses two photos by being impatient. The keys Delete and Ctrl+Z do the same.
- **The photo fades away at once,** and the next one comes as soon as the story is laid out anew. It stays paused there. Nothing is deleted: on the
  table it lies with the others in "Left out".
- **"Another"** puts a different photo of the same time in its place. It isn't there where there is no other, nor for a photo somebody wrote or
  spoke on or picked: that one always has its moment, and can only be left out. The other one comes where its own date says, so in a part with
  many photos it may be one place earlier or later.
- **"Undo"** is for all that was done in this Watch, the last first, and goes back to that photo. What somebody said over the show since comes
  first then, and the button says so: "Undo voice" (2027-01-01; until then there was no "Undo" any more once somebody had talked).
- **All the others stay.** A look has time for only so many photos and picks them evenly over the whole box, so one photo less had it pick many others
  too. Now the box remembers what somebody saw who changed something (`camera.told`: in which look, which had a moment and which only
  lay there). Nobody comes in place of the one left out either, unless its part has nobody else. Another length, or more photos, and it is chosen afresh.
  Tested in every look, with 40 and 700 photos.
- **A saved keepsake can't do any of it.** Only the app hands these buttons to the player.

How long it takes from the press until the next photo begins to be seen, on a production build at half speed, 1920 by 1080:

| Story | "Leave out" | "Undo" | "Another" |
|---|---|---|---|
| Soccer in Paper, 3 and a half minutes | 0.6 s | 0.6 s | 0.7 s |
| Guitar in Real, 7 minutes | 1.3 s | 1.3 s | 1.4 s |
| Soccer in Paper, 47 minutes | 1.9 s | 2.1 s | |
| Soccer and Guitar in Watercolor, 47 minutes | 3.6 s | 3.5 s | |

The first try took 5 and 11 seconds in the two long ones. Every piece of ground was handed its pictures anew, a hundred times the same few, 190
megabytes of text. Now each kind is handed over once (`show/pictures.ts`), and that makes a long story open sooner as well: the one in Paper,
from pressing "Watch", in 2.7 to 4.2 seconds instead of 5.8 to 8.1 in 0.0.12.

### Step 3: "Shorten" (2026-12-31)

- **In both places, under one name.** On the table it is under a home movie in the hand, where "Choose scene" was, a name nobody looked for. While
  watching, paused at a home movie, it stands beside "Another" and "Leave out"; a photo has none.
- **While watching, the movie lies there large,** with its pictures in a strip under it, and the story waits dark behind it. It plays at once, and a
  thin line on the strip says where it is.
- **One bright frame lies on what will be told,** and above it stands how long that is. Dragged by its middle it goes to another moment and stays as long; an end
  of it makes it longer or shorter; a press anywhere else brings it there. Let go, it plays. The first time, a line of a few words says so.
- **"Whole video"** has all of it told, up to ten minutes, and pressed again the piece from before is back. A longer one, such as a tape of two hours,
  hasn't got that button: it lies there small first, one presses near the moment, and the strip opens up around it. "Other moment" goes back.
- **"Done" puts it in the box,** and so does Escape. Before that nothing changes in the story. All of it is one step for "Undo", and the story goes on
  from the beginning of that movie, every other photo as it was. Looked at and left as it is, nothing happens at all.
- **The file is never touched.** What is kept is where the piece begins and ends (`videoPart`) and whether it is heard, as before.
- "Another", where there is no other, is pale now instead of gone: there was a hole in the row.

Tried with a video of three minutes, an upright one, and a tape of two hours, in a large and a small window, and in the real program with an old `.avi` the
window can't play by itself.
