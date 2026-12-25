/**
 * The pieces that were written for Recherish, one for each look, and "Happy Birthday". They are ours, and given away
 * with nothing asked (CC0), so that a keepsake can go anywhere. How they are written down: `score.ts`.
 *
 * The tune of "Happy Birthday" is Mildred and Patty Hill's, of 1893, and free everywhere since 2017.
 */
import type { Bar, Piece } from './score.ts';

// ---- Family Table -----------------------------------------------------------------------------------

/** Someone sits down at the piano in the next room. */
const light1: Bar[] = [
  ['F', 'a4:1 c5:1 f5:1.5 e5:.5'],
  ['C/E', 'e5:1 d5:.5 c5:.5 g4:2'],
  ['Dm7', 'a4:1 c5:1 d5:1.5 c5:.5'],
  ['F/C', 'c5:3 r:1'],
  ['Bb', 'bb4:1 d5:1 f5:1.5 d5:.5'],
  ['F/A', 'c5:1.5 a4:.5 f4:2'],
];
const light2: Bar[] = [...light1, ['Gm7 C7', 'g4:1 bb4:1 a4:1 g4:1'], ['F', 'f4:3 r:1']];
const light3: Bar[] = [
  ...light1.slice(0, 4),
  ['Bbmaj7', 'd5:1 f5:1 a5:1.5 g5:.5'],
  ['F/A', 'f5:1 c5:1 a4:2'],
  ['Gm7 C7', 'bb4:1.5 a4:.5 g4:1 e4:1'],
  ['F', 'f4:3 r:1'],
];
const windowLight: Piece = {
  id: 'window-light',
  title: 'Window Light',
  words: 'Warm piano, unhurried',
  place: 8,
  inBar: 4,
  pace: 76,
  free: 0.8,
  sections: [
    {
      feel: 'flow',
      loud: 0.2,
      ease: 1.06,
      bars: [
        ['F', ''],
        ['C/E', 'r:2 g4:1 c5:1'],
        ['Dm7', 'a4:4'],
        ['Bbmaj7 C7', 'r:2 g4:2'],
      ],
    },
    { feel: 'flow', loud: 0.3, ease: 1.1, on: true, bars: light2 },
    { feel: 'flow', loud: 0.4, ease: 1.1, with: 'under', bars: light3 },
    {
      feel: 'flow',
      loud: 0.52,
      ease: 1.14,
      with: 'under',
      bars: [
        ['Bb', 'f5:2 d5:1 bb4:1'],
        ['C7/Bb', 'e5:1.5 d5:.5 c5:2'],
        ['Am7', 'c5:1 e5:1 g5:1.5 e5:.5'],
        ['Dm', 'f5:1.5 e5:.5 d5:2'],
        ['Gm7', 'bb4:1 d5:1 f5:1.5 d5:.5'],
        ['C7', 'e5:1.5 d5:.5 c5:1 bb4:1'],
        ['F/A Bb', 'a4:1 c5:1 d5:1 f5:1'],
        ['Gm7/C C7', 'g5:2 e5:1 r:1'],
      ],
    },
    { feel: 'flow', loud: 0.44, ease: 1.12, on: true, with: 'under', bars: light3 },
    {
      feel: 'open',
      loud: 0.22,
      pace: 0.94,
      ease: 1.2,
      bars: [
        ['Dm', 'd5:3 e5:1'],
        ['Am/C', 'c5:3 a4:1'],
        ['Bbmaj7', 'd5:2 a4:1 bb4:1'],
        ['F/A', 'a4:3 c5:1'],
        ['Gm7', 'bb4:2 g4:1 a4:1'],
        ['Dm/F', 'a4:2 f4:2'],
        ['Eb', 'g4:2 bb4:1 eb5:1'],
        ['Csus C7', 'c5:2 bb4:1 g4:1'],
      ],
    },
    { feel: 'flow', loud: 0.36, ease: 1.08, on: true, bars: light2 },
    { feel: 'flow', loud: 0.62, ease: 1.12, with: 'both', bars: light3 },
    {
      feel: 'flow',
      loud: 0.4,
      pace: 0.95,
      ease: 1.9,
      with: 'under',
      bars: [
        ['Bb', 'd5:1 f5:1 bb5:1.5 a5:.5'],
        ['Bbm6', 'g5:.5 f5:.5 db5:1 bb4:2'],
        ['F/C', 'a4:1 c5:1 f5:2'],
        ['C7sus C7', 'bb4:1 c5:1 g4:2'],
        ['Bb/F', 'f4:1 bb4:1 d5:2'],
        ['F', 'c5:1 a4:1 f4:2'],
        ['F', 'c5+f5+a5:4'],
      ],
    },
  ],
};

// ---- Golden Hour ------------------------------------------------------------------------------------

/** Six short beats in a bar: it glides, as the camera does there. */
const sun1: Bar[] = [
  ['D', 'f#5:3 e5:2 d5:1'],
  ['Gmaj7', 'b4:3 d5:3'],
  ['D/F#', 'a4:4 d5:1 e5:1'],
  ['Asus A', 'e5:3 c#5:3'],
  ['Bm7', 'd5:3 f#5:2 e5:1'],
  ['G', 'd5:3 b4:3'],
  ['Em7 A7', 'b4:2 d5:1 c#5:2 e5:1'],
  ['D', 'd5:6'],
];
const sun2: Bar[] = [
  ...sun1.slice(0, 4),
  ['Bm7', 'd5:3 f#5:2 a5:1'],
  ['G', 'b5:3 a5:2 g5:1'],
  ['Em9 A7', 'f#5:2 e5:1 c#5:2 e5:1'],
  ['D', 'd5:6'],
];
const sun3: Bar[] = [
  ['G', 'b5:3 a5:2 g5:1'],
  ['A/G', 'a5:3 e5:3'],
  ['F#m7', 'a5:3 f#5:2 e5:1'],
  ['Bm7', 'd5:3 f#5:3'],
  ['Em7', 'g5:3 f#5:2 e5:1'],
  ['A7', 'e5:3 c#5:3'],
  ['D/F# G', 'd5:2 a4:1 b4:2 d5:1'],
  ['Asus A', 'd5:3 c#5:3'],
];
const lastOfTheSun: Piece = {
  id: 'last-of-the-sun',
  title: 'Last of the Sun',
  words: 'Slow, golden piano',
  place: 9,
  inBar: 6,
  pace: 126,
  free: 1,
  sections: [
    {
      feel: 'glide',
      loud: 0.18,
      ease: 1.05,
      bars: [
        ['D', ''],
        ['Gmaj7/D', ''],
        ['D', 'r:3 a4:3'],
        ['Gmaj7/D', 'b4:4 a4:2'],
      ],
    },
    { feel: 'glide', loud: 0.3, ease: 1.12, on: true, bars: sun1 },
    { feel: 'glide', loud: 0.4, ease: 1.14, with: 'under', bars: sun2 },
    { feel: 'glide', loud: 0.54, ease: 1.12, with: 'under', bars: sun3 },
    { feel: 'glide', loud: 0.46, ease: 1.16, on: true, with: 'under', bars: sun2 },
    {
      feel: 'still',
      loud: 0.2,
      pace: 0.9,
      ease: 1.25,
      bars: [
        ['Bm', 'd5:3 c#5:2 b4:1'],
        ['F#m/A', 'a4:4 c#5:2'],
        ['G', 'b4+d5:3 a4:2 g4:1'],
        ['D/F#', 'f#4+a4:6'],
        ['Em7', 'g4:3 b4:2 d5:1'],
        ['Bm/D', 'd5:4 f#5:2'],
        ['C', 'e5:3 g5:3'],
        ['Asus A7', 'e5:3 c#5:2 r:1'],
      ],
    },
    { feel: 'glide', loud: 0.6, ease: 1.12, on: true, with: 'both', bars: sun2 },
    {
      feel: 'glide',
      loud: 0.34,
      pace: 0.95,
      ease: 2,
      bars: [
        ['G', 'b4:3 d5:3'],
        ['Gm6', 'bb4:3 d5:3'],
        ['D/F#', 'a4:3 d5:3'],
        ['Em7 A7', 'e5:3 c#5:3'],
        ['D', 'd5:6'],
        ['G/D', 'b4:3 g4:3'],
        ['D', 'a4:3 f#5:3'],
        ['D', 'd5+a5:6'],
      ],
    },
  ],
};

// ---- Postcards --------------------------------------------------------------------------------------

/** The windows are down, and nobody is in a hurry to arrive. */
const road1: Bar[] = [
  ['G', 'r:.5 g4:.5 b4:.5 d5:.5 e5:1 d5:1'],
  ['G/B', 'b4:1.5 a4:.5 g4:2'],
  ['C', 'r:.5 g4:.5 c5:.5 d5:.5 e5:1 g5:1'],
  ['D', 'd5:3 r:1'],
  ['Em7', 'r:.5 b4:.5 e5:.5 f#5:.5 g5:1 e5:1'],
  ['C', 'e5:1.5 d5:.5 c5:1 e5:1'],
  ['G/D D7', 'd5:1 b4:1 c5:1 a4:1'],
  ['G', 'g4:3 r:1'],
];
const road2: Bar[] = [
  ['C', 'g5:1.5 e5:.5 g5:1 a5:1'],
  ['G/B', 'g5:1.5 d5:.5 b4:1 d5:1'],
  ['Am7', 'c5:1 e5:1 g5:1 e5:1'],
  ['D', 'f#5:1.5 e5:.5 d5:2'],
  ['C', 'e5:1 g5:1 a5:1 g5:1'],
  ['B7/D# Em', 'f#5:1 d#5:1 e5:1 g5:1'],
  ['Am7 D7', 'c5:1 e5:1 d5:1 f#5:1'],
  ['G', 'g5:3 r:1'],
];
const longWayHome: Piece = {
  id: 'long-way-home',
  title: 'The Long Way Home',
  words: 'Light piano, on the road',
  place: 10,
  inBar: 4,
  pace: 104,
  free: 0.35,
  sections: [
    {
      feel: 'road',
      loud: 0.3,
      bars: [
        ['G', ''],
        ['C/G', 'r:2 e5:1 d5:1'],
        ['G', 'b4:3 r:1'],
        ['C/G D/G', 'e5:1 g5:1 f#5:1 d5:1'],
      ],
    },
    { feel: 'road', loud: 0.42, ease: 1.04, on: true, bars: road1 },
    { feel: 'road', loud: 0.5, ease: 1.04, with: 'under', bars: road1 },
    { feel: 'road', loud: 0.62, ease: 1.04, with: 'under', bars: road2 },
    { feel: 'road', loud: 0.5, ease: 1.08, with: 'under', bars: road1 },
    {
      feel: 'open',
      loud: 0.28,
      ease: 1.14,
      bars: [
        ['Em', 'b4:2 e5:2'],
        ['D', 'd5:2 a4:2'],
        ['C', 'g4:2 c5:1 e5:1'],
        ['G/B', 'd5:4'],
        ['Am7', 'c5:2 e5:2'],
        ['Em/G', 'g5:2 e5:2'],
        ['F', 'a4:1 c5:1 f5:2'],
        ['Dsus D', 'g5:2 f#5:1 r:1'],
      ],
    },
    { feel: 'road', loud: 0.64, ease: 1.04, on: true, with: 'under', bars: road2 },
    { feel: 'road', loud: 0.46, ease: 1.06, bars: road1 },
    { feel: 'road', loud: 0.7, ease: 1.04, with: 'both', bars: road2 },
    {
      feel: 'road',
      loud: 0.46,
      pace: 0.97,
      ease: 2,
      with: 'under',
      bars: [
        ['C', 'e5:1 g5:1 a5:1 g5:1'],
        ['G/B', 'd5:1.5 b4:.5 g4:2'],
        ['Am7 D7', 'c5:1 e5:1 d5:1 c5:1'],
        ['G', 'b4:3 d5:1'],
        ['C/G', 'e5:2 c5:2'],
        ['G', 'b4+d5:4'],
        ['G', 'd5+g5+b5:4'],
      ],
    },
  ],
};

// ---- Celebration ------------------------------------------------------------------------------------

/** For the walk across the stage. It says the same thing three times, and means it more each time. */
const you1: Bar[] = [
  ['D', 'f#4:1 a4:1 d5:1.5 c#5:.5'],
  ['A/C#', 'c#5:1.5 b4:.5 a4:2'],
  ['Bm7', 'f#4:1 a4:1 b4:1.5 d5:.5'],
  ['G', 'b4:3 r:1'],
  ['Em7', 'g4:1 b4:1 e5:1.5 d5:.5'],
  ['D/F#', 'd5:1.5 a4:.5 f#4:2'],
  ['G A', 'b4:1 d5:1 c#5:1 e5:1'],
  ['D', 'd5:3 r:1'],
];
const climb: Bar[] = [
  ['G', 'b4:1 d5:1 g5:2'],
  ['A/G', 'e5:1 c#5:1 a4:2'],
  ['F#m7 Bm', 'c#5:1 e5:1 d5:1 f#5:1'],
  ['Asus A', 'e5:2 e5:1 r:1'],
];
const you2: Bar[] = [
  ['D', 'a5:1.5! f#5:.5 d5:1 f#5:1'],
  ['A/C#', 'e5:3 c#5:1'],
  ['Bm7', 'd5:1.5 b4:.5 d5:1 f#5:1'],
  ['G', 'g5:1.5 f#5:.5 d5:2'],
  ['D/F#', 'a5:1.5! f#5:.5 d5:1 a5:1'],
  ['G', 'b5:2 g5:1 d5:1'],
  ['Em7 A7', 'g5:1 e5:1 c#5:1 e5:1'],
  ['D', 'd5:3 r:1'],
];
const heresToYou: Piece = {
  id: 'heres-to-you',
  title: 'Here’s to You',
  words: 'Bright piano, a big finish',
  place: 11,
  inBar: 4,
  pace: 116,
  free: 0.15,
  sections: [
    {
      feel: 'drive',
      loud: 0.34,
      bars: [
        ['D', ''],
        ['G/D', ''],
        ['D', 'r:2 a4:1 d5:1'],
        ['G/D A/D', 'b4:2 c#5:1 e5:1'],
      ],
    },
    { feel: 'flow', loud: 0.42, on: true, bars: you1 },
    { feel: 'drive', loud: 0.5, bars: you1, with: 'under' },
    { feel: 'drive', loud: 0.56, bars: climb, with: 'under', ease: 1.04 },
    { feel: 'drive', loud: 0.72, on: true, bars: you2, with: 'under' },
    { feel: 'flow', loud: 0.46, bars: you1, with: 'under' },
    { feel: 'drive', loud: 0.6, bars: climb, with: 'under', ease: 1.04 },
    { feel: 'drive', loud: 0.76, on: true, bars: you2, with: 'both' },
    {
      feel: 'open',
      loud: 0.3,
      ease: 1.12,
      bars: [
        ['Bm', 'f#5:2 d5:2'],
        ['G', 'b4:4'],
        ['D/F#', 'a4:2 d5:2'],
        ['A', 'e5:4'],
        ['Bm', 'f#5:2 d5:2'],
        ['G', 'b4:2 g5:2'],
        ['Em7', 'g4:1 b4:1 e5:2'],
        ['Asus A', 'd5:2 c#5:1 r:1'],
      ],
    },
    { feel: 'flow', loud: 0.5, on: true, bars: you2 },
    { feel: 'drive', loud: 0.86, bars: you2, with: 'both' },
    {
      feel: 'drive',
      loud: 0.84,
      ease: 1.7,
      with: 'both',
      bars: [
        ['G A', 'b5:1 g5:1 a5:1 e5:1'],
        ['Bm', 'f#5:1.5 e5:.5 d5:2'],
        ['G A', 'b4:1 d5:1 e5:1 c#5:1'],
        ['D', 'd5:1 f#5:1 a5:2'],
        ['G/D', 'b5:2 g5:2'],
        ['D', 'a5+f#5+d5:4!'],
      ],
    },
  ],
};

// ---- Party ------------------------------------------------------------------------------------------

/** Somebody has pushed the chairs against the wall. */
const dance1: Bar[] = [
  ['C6', 'e5:.5 g5:.5 r:.5 e5:.5 g5:1 a5:1'],
  ['A7', 'g5:.5 e5:.5 c#5:1 r:.5 e5:.5 g5:1'],
  ['Dm7', 'f5:.5 a5:.5 r:.5 f5:.5 a5:1 f5:1'],
  ['G7', 'f5:.5 d5:.5 b4:1 r:2'],
  ['C6', 'e5:.5 g5:.5 r:.5 e5:.5 g5:1 a5:1'],
  ['A7', 'g5:.5 a5:.5 g5:.5 e5:.5 c#5:1 e5:1'],
  ['D7 G7', 'f#5:.5 a5:.5 f#5:.5 d5:.5 f5:.5 d5:.5 b4:.5 d5:.5'],
];
const dance2: Bar[] = [...dance1, ['C6', 'c5:1 g4:.5 a4:.5 c5:1 r:1']];
const dance3: Bar[] = [...dance1, ['C6', 'c5:1 e5:1 c6:1 r:1']];
const dance4: Bar[] = [
  ['E7', 'g#5:1 b5:1 g#5:.5 e5:.5 d5:1'],
  ['E7', 'e5:2 r:.5 b4:.5 d5:1'],
  ['A7', 'c#5:1 e5:1 g5:.5 e5:.5 c#5:1'],
  ['A7', 'a4:2 r:.5 c#5:.5 e5:1'],
  ['D7', 'f#5:1 a5:1 f#5:.5 d5:.5 c5:1'],
  ['D7', 'd5:2 r:.5 d5:.5 f#5:1'],
  ['G7', 'g5:.5 f5:.5 d5:.5 b4:.5 g4:1 b4:1'],
  ['G7', 'd5:.5 f5:.5 a5:.5 g5:.5 r:2'],
];
const blue: Bar[] = [
  ['C6', 'r:.5 eb5:.5 e5:.5 g5:.5 c6:1 g5:1'],
  ['F7', 'a5:.5 c6:.5 a5:.5 eb5:.5 f5:1 r:1'],
  ['C6', 'r:.5 eb5:.5 e5:.5 g5:.5 a5:.5 g5:.5 e5:1'],
  ['C7', 'bb5:1 g5:.5 e5:.5 c5:1 r:1'],
  ['F7', 'c6:1 a5:.5 f5:.5 eb5:1 f5:1'],
  ['F#dim', 'a5:.5 c6:.5 a5:.5 f#5:.5 eb5:1 f#5:1'],
  ['C/G A7', 'g5:1 e5:1 c#5:1 g5:1'],
  ['D7 G7', 'f#5:.5 a5:.5 f#5:1 f5:.5 d5:.5 b4:1'],
];
const kitchenDancing: Piece = {
  id: 'kitchen-dancing',
  title: 'Kitchen Dancing',
  words: 'Swinging piano, playful',
  place: 12,
  inBar: 4,
  pace: 144,
  free: 0,
  swing: true,
  playful: true,
  sections: [
    {
      feel: 'stride',
      loud: 0.5,
      bars: [
        ['C6 A7', ''],
        ['Dm7 G7', ''],
        ['C6 A7', 'r:3 g5:1'],
        ['D7 G7', 'f#5:.5 a5:.5 f#5:1 f5:.5 d5:.5 b4:1'],
      ],
    },
    { feel: 'stride', loud: 0.56, on: true, bars: dance2 },
    { feel: 'stride', loud: 0.6, bars: dance3 },
    { feel: 'stride', loud: 0.54, bars: dance4 },
    { feel: 'stride', loud: 0.64, on: true, bars: dance2, with: 'under' },
    { feel: 'stride', loud: 0.6, bars: blue },
    { feel: 'stride', loud: 0.66, on: true, bars: dance3, with: 'under' },
    { feel: 'stride', loud: 0.58, bars: dance4 },
    { feel: 'stride', loud: 0.72, on: true, bars: dance2, with: 'octave' },
    { feel: 'stride', loud: 0.64, bars: blue, with: 'under' },
    { feel: 'stride', loud: 0.78, on: true, bars: dance3, with: 'both' },
    {
      feel: 'stride',
      loud: 0.76,
      ease: 1.35,
      with: 'under',
      bars: [
        ['D7 G7', 'f#5:.5 a5:.5 f#5:.5 d5:.5 f5:.5 d5:.5 b4:.5 d5:.5'],
        ['C6 A7', 'e5:.5 g5:.5 e5:1 c#5:.5 e5:.5 g5:1'],
        ['D7 G7', 'f#5:.5 a5:.5 c6:1 b5:.5 g5:.5 f5:1'],
        ['C6', 'e5:.5 g5:.5 a5:.5 g5:.5 c6:1! r:1'],
        ['C6', 'c5+e5+g5+c6:1! r:3'],
      ],
    },
  ],
};

// ---- Remembrance ------------------------------------------------------------------------------------

/** There is more silence in it than notes. It isn't sad: it stays. */
const here1: Bar[] = [
  ['Eb', 'g4:2 bb4:1 eb5:1'],
  ['Ab/Eb', 'eb5:2 c5:2'],
  ['Eb', 'bb4:3 g4:1'],
  ['Bbsus Bb', 'f4:4'],
  ['Cm', 'g4:2 c5:1 eb5:1'],
  ['Abmaj7', 'eb5:1.5 d5:.5 c5:2'],
];
const here2: Bar[] = [...here1, ['Eb/Bb Bb7', 'bb4:2 ab4:1 f4:1'], ['Eb', 'g4:4']];
const here3: Bar[] = [...here1, ['Eb/Bb Bb7', 'bb4:1 c5:1 d5:1 f5:1'], ['Eb', 'eb5:4']];
const alwaysHere: Piece = {
  id: 'always-here',
  title: 'Always Here',
  words: 'Quiet piano, much space',
  place: 13,
  inBar: 4,
  pace: 60,
  free: 1,
  sections: [
    {
      feel: 'hymn',
      loud: 0.12,
      ease: 1.1,
      bars: [
        ['Eb', ''],
        ['Ab/Eb', 'r:2 c5:1 bb4:1'],
      ],
    },
    { feel: 'hymn', loud: 0.22, ease: 1.18, on: true, bars: here2 },
    { feel: 'hymn', loud: 0.32, ease: 1.2, with: 'under', bars: here3 },
    {
      feel: 'open',
      loud: 0.4,
      ease: 1.2,
      with: 'under',
      bars: [
        ['Ab', 'c5:2 eb5:1 ab5:1'],
        ['Eb/G', 'g5:3 eb5:1'],
        ['Fm7', 'ab4:1 c5:1 eb5:2'],
        ['Bb', 'd5:4'],
        ['Gm7', 'bb4:2 d5:1 f5:1'],
        ['Cm', 'eb5:3 c5:1'],
        ['Abm6', 'b4:2 ab4:1 f4:1'],
        ['Bb7sus Bb7', 'eb5:2 d5:2'],
      ],
    },
    { feel: 'hymn', loud: 0.34, ease: 1.2, on: true, with: 'under', bars: here3 },
    {
      feel: 'open',
      loud: 0.18,
      pace: 0.94,
      ease: 2,
      bars: [
        ['Ab', 'c5:2 eb5:2'],
        ['Abm6', 'b4:2 eb5:2'],
        ['Eb/Bb', 'g4:2 bb4:2'],
        ['Bb7sus Bb7', 'ab4:2 f4:2'],
        ['Eb', 'g4:4'],
        ['Ab/Eb', 'c5:2 ab4:2'],
        ['Eb', 'g4+bb4+eb5:4'],
      ],
    },
  ],
};

// ---- Happy Birthday ---------------------------------------------------------------------------------

/** The tune as everybody sings it, with room before each line for a breath. */
const sung = (chords: readonly string[], next = 'c5:.75 c5:.25'): Bar[] =>
  [
    'd5:1 c5:1 f5:1',
    'e5:2 c5:.75 c5:.25',
    'd5:1 c5:1 g5:1',
    'f5:2 c5:.75 c5:.25',
    'c6:1 a5:1 f5:1',
    'e5:1 d5:1 bb5:.75 bb5:.25',
    'a5:1 f5:1 g5:1',
    `f5:2 ${next}`,
  ].map((tune, i) => [chords[i] as string, tune] as const);
const PLAIN = ['F', 'C7', 'C7', 'F', 'F7', 'Bb', 'F/C:2 C7:1', 'F'];
const TENDER = ['Dm7', 'Am7', 'Gm7', 'Fmaj7', 'F7/A', 'Bb:2 Bbm6:1', 'F/C:2 C7:1', 'F'];
const FULL = ['F', 'C7/E', 'Gm7:2 C7:1', 'Dm:2 F/C:1', 'F7/A', 'Bb:2 Bbm6:1', 'F/C:2 C7sus:1', 'F'];
const happyBirthday: Piece = {
  id: 'happy-birthday',
  title: 'Happy Birthday',
  words: 'Piano, made to sing along',
  place: 14,
  inBar: 3,
  pace: 104,
  free: 0.4,
  early: 1,
  sections: [
    {
      feel: 'waltz',
      loud: 0.3,
      ease: 1.05,
      bars: [
        ['F', 'a5:1 f5:1 c5:1'],
        ['Dm', 'd5:1 f5:1 a5:1'],
        ['Gm7', 'bb5:1 a5:1 g5:1'],
        ['C7', 'e5:2 c5:.75 c5:.25'],
      ],
    },
    { feel: 'waltz', loud: 0.42, ease: 1.08, on: true, bars: sung(PLAIN) },
    { feel: 'waltz', loud: 0.54, ease: 1.08, with: 'under', bars: sung(FULL, 'r:1') },
    {
      feel: 'waltz',
      loud: 0.46,
      ease: 1.12,
      with: 'under',
      bars: [
        ['Bb', 'f5:2 d5:1'],
        ['F/A', 'c5:2 a4:1'],
        ['Gm7', 'bb4:1 d5:1 f5:1'],
        ['C7', 'e5:3'],
        ['Am7', 'g5:2 e5:1'],
        ['Dm', 'f5:2 d5:1'],
        ['G7', 'b4:1 d5:1 f5:1'],
        ['C7', 'e5:2 c5:.75 c5:.25'],
      ],
    },
    { feel: 'open', loud: 0.24, pace: 0.82, ease: 1.18, on: true, bars: sung(TENDER) },
    { feel: 'waltz', loud: 0.62, pace: 1.06, ease: 1.06, with: 'under', bars: sung(FULL) },
    { feel: 'waltz', loud: 0.76, pace: 1.06, ease: 1.12, with: 'both', bars: sung(FULL, 'r:1') },
    {
      feel: 'waltz',
      loud: 0.56,
      pace: 0.96,
      ease: 1.8,
      with: 'under',
      bars: [
        ['Bb', 'd5:1 f5:1 bb5:1'],
        ['Bbm6', 'g5:1 f5:1 db5:1'],
        ['F/C', 'c5:1 f5:1 a5:1'],
        ['C7', 'bb5:1 g5:1 e5:1'],
        ['F', 'f5:3'],
        ['F', 'c5+f5+a5:3'],
      ],
    },
  ],
};

export const PIECES: readonly Piece[] = [
  windowLight,
  lastOfTheSun,
  longWayHome,
  heresToYou,
  kitchenDancing,
  alwaysHere,
  happyBirthday,
];
