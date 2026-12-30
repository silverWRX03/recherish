# Zooming up to a home movie and back

Measured 2026-12-29 on a PC with a graphics card and a screen of 144 pictures a second, 1920 x 1080.

## What was wrong

While the camera looks straight down, Edge draws every layer again at each new size, so in every single picture of a zoom.
Beside a playing movie that was too much. As soon as anything leans a little, Edge keeps what it has drawn and only moves
and enlarges it.

## What it does now

Everything in Watch leans by at least 0.01 degrees, which nobody can see. What the camera will stop at is drawn half as
large again as it is looked at, before the camera gets there; the table's own prints are drawn at a few sizes, each a
step of 1.41 apart. The print of a movie is lifted from outside, so that it isn't drawn again either.

## In the real program

A story with 10 photos and 9 movies as a phone takes them (3840 x 2160, 60 a second, HEVC, 10 bit), while copies of
them were being made.

| | Before | Now |
|---|---|---|
| Pictures a second, camera moving | 106 | 142 |
| Pictures a second, camera moving beside a playing movie | 75 | 144 |
| 95 in 100 pictures stood no longer than, beside a movie | 21 ms | 7 ms |
| Movie pictures left out | 37 of 485 | 0 of 486 |

Pieces drawn again in 40 pictures on the way up to a movie (`apps/desktop/e2e/zoom.spec.ts` keeps watch):

| Look | Without the lean | Now |
|---|---|---|
| Family Table | 848 | 67 to 81 |
| Remembrance | 1,014 | 141 to 199 |
| Celebration, soccer | 1,443 | 0 |

## Not measured

A PC without a graphics card, a laptop on its battery, and a real box of 38 GB. That is what the new part of
"Save report" is for.
