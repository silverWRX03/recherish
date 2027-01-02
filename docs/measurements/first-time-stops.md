# Stops that come only the first time

Measured 2027-01-01 on the PC with the RTX 2080 Ti, 1920 x 1080, 24 photos, production build, each story in a freshly started Edge.

## What it was

What the graphics card paints for the first time it has to get ready for. That took 0.07 to 0.12 s each time, in the middle of a way to a photo, while
our own code did nothing at all: a trace shows one long job on the card (`RasterDecoderImpl::DoEndRasterCHROMIUM`, `FinishPaintRenderPass`).

| What was new to the card | When | In which stories |
|---|---|---|
| What is behind a held photo goes out of focus (`.show-dim`, `backdrop-filter`) | as the camera reaches the first photo, 9 to 17 s | every one that was tried |
| What passes close by is a little out of focus (`.show-pass`, `filter`) | 21 to 23 s | those where somebody passes |
| A stroke of chalk that grows, and one cut to a shape (`.show-piece`, `.show-mark`) | 4 and 7 to 10 s | chalk lines in Paper: tennis, hockey, gymnastics |

Played a second time in the same Edge, none of them comes back. The program keeps what the card has learned, so the blur and the growing stroke cost it once
per PC; the stroke that is cut to a shape came back at every start.

## The mend

`readied.ts`: a little of each is in the very first picture already, for half a second, where nothing moves yet: eight dots out of focus in a corner at a
hundredth of their strength, and one of each kind of stroke, as large as it is, under the ground. `same-moment.spec.ts` holds that nobody sees it.

- **How little it takes was tried out.** One dot out of focus wasn't enough, eight were. For what passes by, the softened box needs two layers in it. A stroke
  made for the purpose didn't help with the one cut to a shape, a true copy did.
- **The copy has to be built as the drawing is** (`sized` in `draw.ts`): half as large and enlarged, with the speck in its middle. Without the speck, or without
  the enlarging, it is another kind of picture to the card, and the stop comes all the same. Both are set to fixed numbers, so that the opening looks the same
  however one got there.
- **It costs nothing at the opening**, by turns, five times each (middle of five): basketball in Paper 587 ms without and 584 with, football in Clay 2,412
  and 2,419, soccer in Watercolor 1,836 and 1,872.

## Stops of more than 45 ms in the first 22 to 24 s, at full speed

| | Without | With |
|---|---|---|
| Tennis, Paper | 4: 0.78, 4.10, 7.42, 13.29 | 2, both about 0.05 s |
| Hockey, Paper | 5 | 2, both about 0.05 s |
| Basketball, Paper | 3 | 1 or 2 |
| Football, Clay | 4, two of them 0.1 s | 4 or 5, each about 0.05 s |
| Soccer, Watercolor | 3, two of them 0.1 s | 1 |

## An activity that comes later in a life (2027-01-02)

Since an activity can stand in one stage only (Decided #61), its ball is new to the card in the middle of the story. Whole stories were played from the
start at full speed, 24 photos, each in a freshly started Edge: all at 143 or 144 pictures a second, and with one stop that is seen, as the camera comes
to the field.

| Longest job on the card on the way to the field, Family Table around it | Without | With |
|---|---|---|
| Soccer | 216 ms | none over 30 ms |
| Basketball | 223 ms | 96 ms |
| Dance | not measured | 77 ms |

- **It was the shadow under the ball,** and only as it lies there: see-through, and painted in one go with the ball over it. A copy of the shadow by itself
  changed nothing; the whole ball with its shadow did.
- **The rest was the pattern on the ball.** A plain triangle in its place still left 92 ms; patches and lines as a football has them left nothing.
- **In Remembrance** it went from 204 to 51 ms. **In Celebration** it stayed at some 90 ms: that one has another cause, which was not looked for.

## Something else that was seen

With the processor at half its speed, swimming in Clay comes at about 65 pictures a second in its first 11 s, in 0.0.12 as now. That is steady work of our own
code (the line of clay is rolled anew in each picture), and the first thing to look at for weaker PCs (`two-cards.md`).
