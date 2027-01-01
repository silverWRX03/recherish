# How a keepsake plays: zooming, reveals and home movies

A keepsake is not a slideshow. It is one big world, and the camera travels across it, zooming in to a
face and out to a whole chapter, past photos, home movies, notes and voices, each in its place. It's the
zooming style Prezi made familiar; the app never uses that name.

## Made at the table, shown in its own world (Decided #19)

- **The table is where the work happens.** Photos are sorted by date into chapters, turned over and
  written on, and chosen for the story. The table is laid out for working, never for showing.
- **The keepsake is its own world, and the theme builds it** from that work: which photos are in the
  story, their chapters and order, the notes, the name on the lid. A Family Table keepsake is a table
  laid fresh for the story; a Celebration keepsake might be one big paper page; a Remembrance keepsake,
  pools of soft light. The photos live in that world, not in the piles they were sorted in.
- **Nobody lays the keepsake out by hand.** The parent's choices are the look and the reveal. Everything
  else they change at the table, and the keepsake follows.
- **Watch plays the keepsake,** the same one that is saved for the TV and the keepsake folder.

## One big world, not slides

- **Everything has a place and a size.** Photos, home movies and notes sit on one canvas, placed by the
  theme. The camera moves between them: closer to see a face, farther to see a chapter.
- **Zooming is the main move.** Zooming in and out reads well on a TV; fast side-to-side pans judder at
  30 fps (T7). Lively themes zoom further out between two photos; gentle themes drift. No look swaps one
  photo for the next with a hard cut: that is a slideshow (Decided #60).
- **Groups inside groups.** A chapter can sit inside a letter, and a whole keepsake can sit inside a dot.
  That's what makes reveals possible.

## Reveals

Optional, and always one plain choice for the parent, never Prezi-style frame editing.

1. **A name made of photos.** The keepsake opens on a word, usually the name from "Who is it for?",
   lettered in the theme's font. As the camera moves in, the letters turn out to be made of photos. The
   chapters live inside the letters in reading order: the E holds the baby years, the M school, and so on.
   It can run the other way too: the last chapter pulls back until the whole name appears.
2. **The dot of the i.** You watch the whole keepsake up close. At the end the camera pulls back, and
   back, and everything you just watched turns out to be the dot of the i in their name. No i? The period
   after the name, the 0 in "50", or a small heart.

3. **The line that writes their name** (approved, Decided #23, `docs/phases/phase-1c.md`). One line runs through the whole
   keepsake, drawn by something they love: a soccer ball laying chalk, a pick pulling guitar strings. The
   camera follows it from memory to memory. The last pull-back shows that the line has written their name.
   Playable sample: `docs/design/concepts/one-line.html`.

Later: other shapes, such as a heart, a number (18, 50, a class year) or a phrase ("Thank you", "Welcome
home").

**Rules for reveals**
- Photos in the letters are cropped to fit, never recolored or tinted to make a picture. Faces stay whole
  where possible. Crops are stored in `project.json`; originals are untouched.
- Too few photos for a long name: use the first name only, or suggest the dot of the i instead. Photos
  may repeat only where they're too small to tell apart.
- The reveal fits the theme. Party: a quick zoom into the name on the beat. Remembrance: a slow, quiet
  pull-back at the end.
- It's the same reveal in Watch, the TV video and the keepsake folder. In the keepsake, guests can zoom
  into the letters themselves and find every photo.

## Home movies

Home movies are equals to photos, not an add-on.

- **On the table.** A home movie is a print that moves: a still frame with a small "film" label. It plays
  silently when the pointer rests on it. It can be turned over for a note like any photo.
- **Pick the part.** Home movies are long; a converted tape can run two hours. "Pick the part" works on
  the print itself: a single strip of frames with a start and an end handle. No timeline. The auto-builder
  picks a short part to begin with, and "Use another part" makes a second print from the same movie.
- **In Watch.** The camera arrives, the part plays, and the camera waits for it to finish before moving
  on. The movie's own sound plays, and the music dips under it, just as it does for a voice.
- **Up close.** As it plays, the camera comes slowly nearer until the movie nearly fills the screen, and stands
  still. As it ends the camera goes back out, the music returns, and the story goes on (Decided #51). The music sinks as
  the camera sets off for the movie, and is whole again as it comes to the next photo (Decided #52).
- **Long parts are fine.** A chapter can be mostly one movie: the first dance, the school play.
- **Zoomed out, they hold still.** Far away, movies show a still frame; only the ones up close play.
- **Every kind of old file.** Families have tapes converted years ago, DVDs they burned, old phone clips
  and new iPhone videos. Recherish quietly makes a smooth working copy of each, so nobody needs to know
  what format anything is (details: V2 in the decision log).

## Words on a back

The photo is turned over, and its words stay in sight for as long as a room full of people takes to read them: 14 letters a
second. A long letter is on several sheets, one after the other, each with 16 lines at most, so that it can be read from the
sofa. Whoever is in such a letter reads on as in a book: the longer it is, the nearer the pace comes to 22 letters a second,
230 words a minute. So the longest a back holds, 4,000 letters, is there for a little over three minutes, and all of it is
told (chosen 2027-01-01; before, it was on one sheet for 292 seconds, in letters ten dots high). Only in Chinese, Japanese or
Korean can one be longer to read than that. Then the story shows the beginning, and says so, on the table as well.

## In the saved keepsakes

- **TV video:** the chosen parts are re-made to the TV recipe and mixed with the music and voices.
- **Keepsake folder:** carries only the chosen parts, as copies any browser can play, so it stays a
  sensible size.
