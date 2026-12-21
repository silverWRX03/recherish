# Look check (Phase 1b, milestone 1b.0)

Still pictures of the first two looks, so the owner can pick and adjust before any motion is built.
They come from a box of 240 stand-in photos drawn in code (never anyone's real photos), at TV size
(1920 × 1080).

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
  order they were taken.
- Every print is held by black photo corners.
- Photos with something written on the back, and each birthday, are twice the size.
- Paper confetti lies in small handfuls on the page.

## What is only a sketch

- **The spread layout.** A development sketch (`apps/desktop/src/dev/lookCheck.ts`) lays out the
  Celebration chapter so the look can be judged. The real layout comes from the theme, in
  `packages/themes` (milestones 1b.3 and 1b.4).
- **Motion and the stretch goal.** Movement, confetti falling at chapter turns and the Remembrance
  look all come later in Phase 1b.
- **The stand-in photos.** They are drawn figures with a film, early digital or phone finish by year.
  Real photos will carry either look much further.

## For the owner to pick or adjust

- Which look comes first in full, or both as planned.
- Celebration:
  - the paper's color and texture;
  - the photo corners: black, white, gold, or none;
  - the chapter titles: on a pasted label, or lettered straight onto the paper;
  - how much confetti;
  - how much bigger the picked-out photos are.
- Family Table: anything about the wood, the light or the lean.

## Seeing it live (development only)

Run `npm run dev`, then open these addresses:

- `http://localhost:5173/?standins=240` for the Family Table;
- `http://localhost:5173/?standins=240&look=celebration` for Celebration.

Turn on Settings → Spell Emma, then press Watch. To hold Watch on the spread, add `&still=chapter`
or `&still=closeup` to the Celebration address before pressing Watch.
