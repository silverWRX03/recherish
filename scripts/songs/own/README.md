# Our own piano pieces

Six pieces written for Recherish, one for each look, and "Happy Birthday". They are ours, and like everything in
`songs/` they are given away with nothing asked (CC0), so a keepsake with one of them in it can go anywhere.

| Piece | Written for | About |
|---|---|---|
| Window Light | Family Table | 3:43, 76 beats a minute |
| Last of the Sun | Golden Hour | 3:04, six short beats in a bar |
| The Long Way Home | Postcards | 3:01, 104 |
| Here’s to You | Celebration | 2:56, 116, with a big finish |
| Kitchen Dancing | Party | 2:33, 144, swinging |
| Always Here | Remembrance | 2:56, 60 |
| Happy Birthday | whoever picks it | 1:49; the first verse is plain, for singing along |

Anybody can pick any of them for any look. The tune of "Happy Birthday" is from 1893 and free (in the United States
by a court's word of 2016, in Europe since 2017); how it is played here is ours.

## How they are made

- `pieces.ts` is the sheet music: for each bar its chords and its tune, `['F', 'a4:1 c5:1 f5:1.5 e5:.5']`.
- `score.ts` reads it and plays it as a pianist would: what the left hand does, how hard each key is struck, where
  time is taken. Nothing in it is left to chance, so a piece is the same every time.
- `piano.ts` strikes the keys of a real piano, one recorded note at a time, and puts it in a small room.
- `new.ts` makes the songs in `songs/ours/`.

Nothing here was made by a music generator, and no other recording is in it.

## The piano's notes

They are the "Upright Piano" of **Versilian Community Sample Library / VSCO 2 Community Edition**, at
<https://github.com/sgossner/VSCO-2-CE>, given away under CC0. Its makers ask for no credit; they are named here
gladly. The 69 sound files (243 MB) aren't in this repository, as only somebody who changes a piece needs them:
the files `Player_dyn{1,2,3}_rr1_*.wav` from its folder `Keys/Upright Piano`, in a folder of their own.

## Changing one

```
node scripts/songs/own/new.ts "<folder of the piano's notes>" window-light
```

It takes about ten seconds a piece, writes `songs/ours/window-light.{m4a,json}`, and puts short sounds to check into
`songs-to-hear/`. A piece that was made anew has to be listened to anew (`docs/music.md`).
