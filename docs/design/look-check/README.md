# Look check (Phase 1b, milestone 1b.0)

Still pictures of the first two looks, so the owner can pick and adjust before any motion is built.
They come from a box of 240 stand-in photos drawn in code (never anyone's real photos), at TV size
(1920 × 1080).

These stills were made on 2026-12-20 and 2026-12-21. The grain over them was a mistake and is gone
(`docs/phases/phase-2.md`, 2.9), and the stand-in photos have been drawn again since.
Before and now, side by side: [clear-picture.jpg](clear-picture.jpg).

| | Family Table | Celebration |
|---|---|---|
| The opening | [table-opening.jpg](table-opening.jpg) | [celebration-opening.jpg](celebration-opening.jpg) |
| One chapter | [table-chapter.jpg](table-chapter.jpg) | [celebration-chapter.jpg](celebration-chapter.jpg) |
| A photo up close | [table-closeup.jpg](table-closeup.jpg), [table-back.jpg](table-back.jpg) | [celebration-closeup.jpg](celebration-closeup.jpg) |

## Family Table

Today's Watch. The prints lie on the wooden table in window light, and the camera leans back when it
is far away, as if seen from a chair. The opening is the name spelled in photos. A chapter is its pile
on the table. A photo with words on its back turns over to show them.

## Celebration

One big sheet of hand-made paper in bright, even light, seen from a little above.

- The opening is the name spelled in photos, with the years lettered underneath.
- Each chapter is a spread: its title on a pasted paper label, then the photos left to right in the
  order they were taken. (Chosen since: the title lettered straight onto the paper.)
- Every print is held by black photo corners.
- Photos with something written on the back, and each birthday, are twice the size.
- Paper confetti lies in small handfuls on the page.

## What was only a sketch

- **The spread layout.** A development sketch laid out the Celebration chapter so the look could be
  judged. The real layout now comes from the theme, in `packages/themes`.
- **Motion.** Movement and confetti falling at chapter turns were built after these stills.
- **The stand-in photos.** They are drawn figures with a film, early digital or phone finish by year.
  Real photos will carry either look much further.

## What was picked (Decided #20)

Both looks, in plan order. Celebration: black corners, titles lettered onto the paper, a few handfuls
of confetti on the page and a fresh throw at each chapter, picked-out photos about twice the size.

## Remembrance (milestone 1b.6)

Built after the other two, from the same box of 240 stand-ins switched to Remembrance in the gear menu.

| | Remembrance |
|---|---|
| The opening | [remembrance-opening.jpg](remembrance-opening.jpg) |
| One chapter | [remembrance-chapter.jpg](remembrance-chapter.jpg) |
| A photo up close | [remembrance-closeup.jpg](remembrance-closeup.jpg), [remembrance-back.jpg](remembrance-back.jpg) |
| The ending | [remembrance-ending.jpg](remembrance-ending.jpg) |

The same hand-made paper as Celebration, made into a quiet album (Decided #21):

- Soft, low light from a window on the left; the edges of the picture fall into warm shade, and each
  print casts a longer, softer shadow away from the window.
- The name and the years lettered above everything, in a lighter hand; chapter titles lettered onto the
  paper in quieter ink.
- Pale photo corners, prints laid down neatly, no confetti.
- Every hold 1.6 times as long as the Family Table's, every flight 1.4 times.
- The ending settles back over the whole page while the light slowly goes down, whatever the occasion.

The stand-in box is Emma's graduation, so these stills show a memorial look over a child's photos and
dates. A real memorial box starts in Remembrance by itself.

## Home movies (milestone 1.8)

From the same box of 240 stand-ins with three stand-in home movies, recorded in the browser (never
anyone's real movies), at TV size. The box is a graduation, so Watch is in Celebration.

| | |
|---|---|
| A movie print on the table, among its chapter | [movie-table.jpg](movie-table.jpg) |
| The same print picked up, playing in place with its sound | [movie-playing.jpg](movie-playing.jpg) |
| Watch holding on it, halfway through its part | [movie-watch.jpg](movie-watch.jpg) |

- On the table a movie is a print of a still from it, with a small "Movie" label in its corner.
- Picked up, it comes close and plays its part over and over, with its sound; the label goes while it
  plays. Put down, it stops.
- In Watch it is picked out like a photo with words on its back, and the camera holds on it while its
  part plays: 8 seconds here, 12 in Remembrance (Decided #22).

## Party, Golden Hour and Postcards (a draft, 2026-12-23)

Stills of the three looks that aren't built yet, so that they can be judged before any app code is written
(`docs/phases/phase-looks.md`). They come from the playable samples in
[`docs/design/concepts/`](../concepts/README.md), not from the app, and so do their drawn photos.

| | Party | Golden Hour | Postcards |
|---|---|---|---|
| The opening | [party-opening.jpg](party-opening.jpg) | [golden-hour-opening.jpg](golden-hour-opening.jpg) | [postcards-opening.jpg](postcards-opening.jpg) |
| One chapter | [party-chapter.jpg](party-chapter.jpg) | [golden-hour-chapter.jpg](golden-hour-chapter.jpg) | [postcards-chapter.jpg](postcards-chapter.jpg) |
| A photo or movie up close | [party-closeup.jpg](party-closeup.jpg) | [golden-hour-closeup.jpg](golden-hour-closeup.jpg) | [postcards-closeup.jpg](postcards-closeup.jpg) |
| A note on a back | [party-back.jpg](party-back.jpg) | [golden-hour-back.jpg](golden-hour-back.jpg) | [postcards-back.jpg](postcards-back.jpg) |
| The ending | [party-ending.jpg](party-ending.jpg) | [golden-hour-ending.jpg](golden-hour-ending.jpg) | [postcards-ending.jpg](postcards-ending.jpg) |

## Asked of the owner at the time

- Which look comes first in full, or both as planned.
- Celebration:
  - the paper's color and texture;
  - the photo corners: black, white, gold, or none;
  - the chapter titles: on a pasted label, or lettered straight onto the paper;
  - how much confetti;
  - how much bigger the picked-out photos are.
- Family Table: anything about the wood, the light or the lean.

## Seeing it live (development only)

Run `npm run dev`, open `http://localhost:5173/?standins=240` and press Watch. The stand-in box is
for a graduation, so it starts in Celebration; Settings → Look switches to the Family Table or
Remembrance, and Settings → Spell Emma turns on the name made of photos.
