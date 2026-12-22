/** The videos of the TV test: what each is, how it is made, and what its card asks. */

export const CARD_SEC = 6;

type Show =
  | { kind: 'keepsake'; part: 0 | 1 | 2 }
  | { kind: 'tape'; each: 'send_frame' | 'send_field' }
  | { kind: 'still'; name: string; sec: number; flash?: string; ear?: 'left' | 'right' };

export interface Film {
  id: string;
  file: string;
  title: string;
  ask: string[];
  /** Said small on the card, for whoever reads a photo of the TV later. */
  settings: string;
  width: number;
  height: number;
  rate: 25 | 30 | 60;
  profile: string;
  level: string;
  bits: string[];
  shows: Show[];
  cardSec?: number;
}

const steady = (m: number) => ['-b:v', `${m}M`, '-maxrate', `${m * 1.2}M`, '-bufsize', `${m * 2}M`];
const STORY: Show[] = [
  { kind: 'keepsake', part: 0 },
  { kind: 'keepsake', part: 1 },
  { kind: 'keepsake', part: 2 },
];
const HD = { width: 1920, height: 1080, rate: 30 as const, profile: 'main', level: '4.0' };

const list: Omit<Film, 'id' | 'file'>[] = [
  {
    ...HD,
    title: 'First try',
    ask: [
      'Does it play, with music?',
      'Are the colors rich, or grey and washed out?',
      'When it ends: the next video, the same one again, or nothing?',
    ],
    settings: '1080p, 30 a second, Main 4.0, 10 Mbps',
    bits: steady(10),
    shows: STORY,
  },
  {
    ...HD,
    title: 'Lighter',
    ask: ['Does it play?', 'Does it look as good as number 1?'],
    settings: '1080p, 30 a second, High 4.0, quality 20, at most 12 Mbps',
    profile: 'high',
    bits: ['-crf', '20', '-maxrate', '12M', '-bufsize', '24M'],
    shows: STORY,
  },
  {
    ...HD,
    title: 'Older TVs',
    ask: [
      'Does it play?',
      'It should look a little softer than number 1. Is that all right from the couch?',
    ],
    settings: '720p, 30 a second, Main 3.1, 4 Mbps',
    width: 1280,
    height: 720,
    level: '3.1',
    bits: steady(4),
    shows: STORY,
  },
  {
    ...HD,
    title: 'Smoother',
    ask: ['Does it play?', 'Is the camera smoother than in number 1?'],
    settings: '1080p, 60 a second, High 4.2, 16 Mbps',
    rate: 60,
    profile: 'high',
    level: '4.2',
    bits: steady(16),
    shows: STORY,
  },
  {
    ...HD,
    title: 'Pull-back',
    ask: [
      'The camera pulls far back.',
      'Do the grass and the small photos stay clean, or do they flicker or turn into little blocks?',
    ],
    settings: '1080p, 30 a second, High 4.0, 10 Mbps',
    profile: 'high',
    bits: steady(10),
    shows: [{ kind: 'keepsake', part: 2 }],
  },
  {
    ...HD,
    title: 'Pull-back, finer',
    ask: ['The same again, with twice as much detail.', 'Is it cleaner than number 5?'],
    settings: '1080p, 30 a second, High 4.0, 20 Mbps',
    profile: 'high',
    bits: ['-b:v', '20M', '-maxrate', '24M', '-bufsize', '25M'],
    shows: [{ kind: 'keepsake', part: 2 }],
  },
  {
    ...HD,
    title: 'Old tape',
    ask: ['Does the movement look smooth, or does it stutter?'],
    settings:
      '1080p, 30 a second, High 4.0, 10 Mbps; from 25 interlaced, one picture for two fields',
    profile: 'high',
    bits: steady(10),
    shows: [{ kind: 'tape', each: 'send_frame' }],
  },
  {
    ...HD,
    title: 'Old tape, second way',
    ask: ['Is it smoother than number 7?'],
    settings:
      '1080p, 30 a second, High 4.0, 10 Mbps; from 25 interlaced, one picture for each field',
    profile: 'high',
    bits: steady(10),
    shows: [{ kind: 'tape', each: 'send_field' }],
  },
  {
    ...HD,
    title: 'Old tape, own speed',
    ask: ['Does it play?', 'Is it smoother than numbers 7 and 8?'],
    settings: '1080p, 25 a second, High 4.0, 10 Mbps',
    rate: 25,
    profile: 'high',
    bits: steady(10),
    shows: [{ kind: 'tape', each: 'send_frame' }],
  },
  {
    ...HD,
    title: 'Edges and sound',
    ask: [
      'Which colored lines can you see all the way round?',
      'Does LEFT sound from the left, and RIGHT from the right?',
      'Does the beep come exactly with the flash?',
    ],
    settings: '1080p, 30 a second, Main 4.0, 10 Mbps, AAC stereo 192 kbps',
    bits: steady(10),
    shows: [
      { kind: 'still', name: 'edges', sec: 12 },
      { kind: 'still', name: 'left', sec: 3, ear: 'left' },
      { kind: 'still', name: 'right', sec: 3, ear: 'right' },
      { kind: 'still', name: 'dark', sec: 8, flash: 'flash' },
    ],
  },
  {
    ...HD,
    title: 'Very sharp',
    ask: ['Does it play at all? This one is 4K, for newer TVs.'],
    settings: '2160p, 30 a second, High 5.1, 35 Mbps',
    width: 3840,
    height: 2160,
    profile: 'high',
    level: '5.1',
    bits: steady(35),
    shows: [{ kind: 'keepsake', part: 0 }],
  },
];

export const FILMS: Film[] = list.map((f, i) => ({
  ...f,
  id: String(i + 1),
  file: `${String(i + 1).padStart(2, '0')} ${f.title}.mp4`,
}));

/** Three short ones, to see whether a TV goes on to the next by itself. */
export const PARTS: Film[] = [1, 2, 3].map((n) => ({
  ...HD,
  id: `part${n}`,
  file: `Emma - Part ${n}.mp4`,
  title: `Part ${n} of 3`,
  ask: [n < 3 ? `Does part ${n + 1} come next by itself?` : 'That was the last one.'],
  settings: '1080p, 30 a second, Main 4.0, 10 Mbps',
  bits: steady(10),
  shows: [],
  cardSec: 8,
}));

export function lengthOf(f: Film, partSec: (part: number) => number, tapeSec: number) {
  return f.shows.reduce(
    (sum, s) =>
      sum + (s.kind === 'keepsake' ? partSec(s.part) : s.kind === 'tape' ? tapeSec : s.sec),
    f.cardSec ?? CARD_SEC,
  );
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const page = (body: string, css = '') => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:100vw;height:100vh;overflow:hidden;background:#f3ead9;color:#2b211a;font-family:Georgia,serif;position:relative}
${css}</style>${body}`;

const card = (f: Film) =>
  page(
    `<p class="n">${esc(f.id.replace('part', ''))}</p><h1>${esc(f.title)}</h1>
     <div class="ask">${f.ask.map((a) => `<p>${esc(a)}</p>`).join('')}</div><p class="how">${esc(f.settings)}</p>`,
    `.n{position:absolute;left:170px;top:120px;width:190px;height:190px;border-radius:50%;background:#b4552f;color:#fff9ef;font-size:110px;line-height:190px;text-align:center}
     h1{position:absolute;left:410px;top:150px;font-size:112px;font-weight:400}
     .ask{position:absolute;left:170px;right:170px;top:410px;font-size:58px;line-height:1.3}
     .ask p{margin-bottom:34px}
     .how{position:absolute;left:170px;bottom:96px;font:30px 'Segoe UI',sans-serif;color:#7a6a5a}`,
  );

const word = (text: string, side: string) =>
  page(
    `<p>${text}</p>`,
    `body{background:#2b211a}p{position:absolute;${side}:200px;top:400px;font-size:230px;color:#f3ead9}`,
  );

/** Every still picture the videos are put together from. */
export function pages(
  photo: string,
): { name: string; html: string; width?: number; height?: number }[] {
  const greys = (from: number, step: number) =>
    [0, 1, 2, 3, 4, 5].map((i) => {
      const v = from + i * step;
      return `<i style="background:rgb(${v},${v},${v})"></i>`;
    });
  const bars = ['#fff', '#ff0', '#0ff', '#0f0', '#f0f', '#f00', '#00f', '#000'];
  const line = (inset: number, color: string) =>
    `<b style="inset:${inset * 100 * (9 / 16)}vw;border-color:${color}"></b>`;
  return [
    ...[...FILMS, ...PARTS].map((f) => ({ name: `card-${f.id}`, html: card(f) })),
    ...FILMS.map((f) => ({
      name: `label-${f.id}`,
      width: f.id.length > 1 ? 104 : 84,
      height: 84,
      html: page(
        `<p>${f.id}</p>`,
        'body{background:#b4552f}p{font-size:54px;line-height:84px;text-align:center;color:#fff9ef}',
      ),
    })),
    { name: 'tape-page', html: page('', 'body{background:#3b2f27}') },
    {
      name: 'edges',
      html: page(
        `${line(0, '#e0261b')}${line(0.025, '#f2b705')}${line(0.05, '#1f9d55')}
         <img src="${photo}">
         <div class="key"><p style="color:#c4170d">Red: the very edge</p><p style="color:#9a7300">Yellow: a little in</p><p style="color:#167a40">Green: further in</p></div>
         <div class="row" style="top:600px">${greys(0, 6).join('')}</div><p class="t" style="top:708px">Six darks: how many can you tell apart?</p>
         <div class="row" style="top:770px">${greys(225, 6).join('')}</div><p class="t" style="top:878px">Six lights: how many can you tell apart?</p>
         <div class="row bars" style="top:150px;height:400px">${bars.map((c) => `<i style="background:${c}"></i>`).join('')}</div>`,
        `b{position:absolute;border:8px solid}
         img{position:absolute;left:150px;top:150px;height:400px}
         .key{position:absolute;left:150px;top:620px;font-size:44px;line-height:1.7}
         .row{position:absolute;right:150px;width:900px;height:100px;display:flex}.row i{flex:1}
         .t{position:absolute;right:150px;width:900px;font:28px 'Segoe UI',sans-serif}`,
      ),
    },
    { name: 'left', html: word('LEFT', 'left') },
    { name: 'right', html: word('RIGHT', 'right') },
    { name: 'dark', html: page('', 'body{background:#171210}') },
    {
      name: 'flash',
      html: page(
        '<i></i>',
        'body{background:#171210}i{position:absolute;left:710px;top:290px;width:500px;height:500px;border-radius:50%;background:#fff}',
      ),
    },
  ];
}

/** The note that goes on the stick beside the videos. */
export const words = () =>
  [
    'TV TEST',
    '',
    'Play the videos from 1 to 11, then the folder "Parts". About six minutes.',
    'Each one starts with a card that says what to look for.',
    '',
    'Write down, or just say:',
    '',
    '- The TV: its make, and roughly how old it is.',
    '- For each number: does it play? Does it look right? Is there sound?',
    '- Anything odd. "Fine" is a good answer.',
    '',
    ...FILMS.map((f) => `${f.id.padStart(2)}  ${f.title}`),
    '    Parts: does the next one start by itself?',
    '',
  ].join('\r\n');
