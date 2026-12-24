# The same moment, to the pixel: what was measured

On 2026-12-23, on this PC (RTX 2080 Ti, i7-9700K, Edge). It answers why "the same moment looks the same, to the
pixel" began to fail here, and never on GitHub, once a story had its birthdays in it.

## In short

- **What `seekTo` gives holds.** While a moment is held the page is the same to the letter, no layer is painted
  again, and with nobody taking a picture nothing is drawn at all.
- **The graphics card rounds a few dots differently each time it draws.** In the pile of birthdays, 1 to 14 dots
  of 1.3 million went one step (of 255) up or down from one picture to the next. Nobody can see it.
- **Windows' own drawing never does.** So the test runs there, and still allows not one dot. It passed ten times in a
  row, in Celebration, Family Table and Remembrance.
  Each look's test that holds a moment to the dot runs there too (`still` in `apps/desktop/e2e/helpers.ts`).

## With the card and without

The same story (80 photos, 2 movies, Celebration), held at two moments in the pile and one before it. Twelve pictures
in a row each time, each compared with the one before. Four fresh starts of each kind, by turns. Edge took the same
road in both; only what drew at the end was another: the card, or Windows' own (`--use-angle=d3d11-warp`).

| | In the pile (138.95 and 139.95 s) | Without a pile (60 s) |
|---|---|---|
| The graphics card | 82 of 132 changed, at most 7 dots, by 1 | 0 of 44 |
| Windows' own drawing | **0 of 132** | 0 of 44 |

- **It comes and goes.** One start of the card stood still at 139.95 s, both times it was held there, and moved a
  second earlier. So one good run proves nothing.
- **It came with the pile, not with the looks.** By turns, the old test failed at 139.95 s in 4 of 4 runs before the
  looks were merged, and in 5 of 5 after.
- **GitHub's PCs for the tests** (`windows-latest`) have no such card, which fits that it never showed there.
- **Not found:** what inside the card or its driver does it. One lifted print over the tilted ground is enough.

## Coming back to a moment

Added on 2026-12-24, when a test at GitHub passed only the second time because of one dot. Windows' own drawing holds
a moment to the dot, but not once something else was shown in between. 47 moments in nine made-up stories, left and
come back to:

- **The page was the same to the letter, all 47 times.** That is what is ours.
- **Its picture was not.** In 41 of them some dots had changed, most by a step or two. In 7 some were further off
  than that: 1 to 1,974 of 1.3 million, by up to 40 of 255, with nothing out of its place. In a later run it was 3,763,
  all along the lines in one photo: the first time it was drawn from another size than each of the ten times after.
- **One picture later (1/60 s) is always another page:** at all 28 moments tried, in Celebration, Party, Golden Hour and
  Postcards.

So the page has to be the same, piece by piece, and up to 0.5 % of the dots may differ (`sameAgain` in
`apps/desktop/e2e/helpers.ts`). `same-page.spec.ts` also sees to it that one picture later is told apart.

## The TV video

Its pictures are taken in the real program, so with the card. It can carry the same single steps. They can't be seen,
and are far below what pressing the video changes anyway. Not measured in a finished video.

## The pile's layers

| | Layers | Megapixels |
|---|---|---|
| In the pile, at 139.95 s (11 prints) | 97 | 66.9 |
| Without it, at 100 s | 77 | 47.8 |

The last view has to stay under 80. The prints of the pile are 16 of the 66.9, and a full pile has 14 of them.

Of the 11 prints only three can really be seen: the one on top and the edges of two more. The other eight show 8 to
172 dots each. But each still casts its shadow, and about 26,000 dots change visibly without it. So leaving them out
would save about 12 megapixels and make the shadow under the pile lighter: a choice about the look, not made here.
