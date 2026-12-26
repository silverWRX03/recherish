/**
 * Our own handwriting: an alphabet where every letter is one stroke that runs into the next, so a
 * whole name is one line (Decided #23). Ordinary fonts are outlines and can't be drawn this way.
 *
 * A letter is a few points on the way, each `x,y` with the direction the pen passes through it after
 * a colon (0 is right, 90 is up); the curve between them is worked out by `splineThrough`. Small
 * letters are 100 high, capitals and tall letters 236, and tails reach 104 below. Turns are kept wide
 * enough for a ball to roll through. Dots, crossbars and accents (`marks`) are added as the line goes
 * by, as a hand does.
 */
import { type Cubic, type Knot, splineThrough } from '@recherish/engine';

interface Glyph {
  pen: string;
  marks?: string[];
  /** Room taken up, when it isn't simply where the pen leaves. */
  width?: number;
  /** The way in when the letter before leaves at the top, if it needs its own. */
  above?: string;
  /** The pen leaves at the top (o, v, w...), so the next letter is joined from above. */
  high?: boolean;
  /** For a tall one that leaves at the top: how it comes down first, before a letter with a stem. */
  low?: { pen: string; width: number };
  /**
   * For one that leaves at the top: how it is written as the last of a word, to leave along the ground.
   * `lastAbove` is the same when the letter before it leaves at the top.
   */
  last?: string;
  lastAbove?: string;
  /**
   * How it is written when the name begins with it, for a letter that starts at its foot: from the top,
   * as a hand does. The long way in from the opening would else come down first, and read as a V.
   */
  first?: string;
  /** Where an accent sits: the middle of the letter. */
  mid?: number;
}

const LOW = ':25';

/** Shapes used by more than one letter. */
const TALL = '14,96:72 41,204:86 30,238:180 18,206:268 15,120:270';
const HOOK = '64,88:72 47,101:180 8,50:270 43,0:0';
/** The narrow turn at the top of a stem. */
const TOP = '14,82:80 22,99:0 30,82:274';

const SMALL: Record<string, Glyph> = {
  a: { pen: `47,101:0 86,50:270 47,0:180 8,50:90 47,101:0 86,50:270 114,3${LOW}`, mid: 47 },
  b: { pen: `${TALL} 15,44:270 48,-1:0 84,48:90 50,97:180 17,50:270 50,-1:0 112,8${LOW}`, mid: 50 },
  // Up its own back and over, so that the way in never closes it into an e.
  c: {
    pen: `6,52:86 42,101:4 72,84:270 58,73:178 24,46:268 52,0:0 96,14:36`,
    above: `72,86:262 47,97:180 10,50:270 45,0:0 90,14:36`,
    mid: 44,
  },
  d: { pen: `${HOOK} 80,62:84 92,204:84 82,238:180 72,204:268 78,44:272 106,3${LOW}`, mid: 44 },
  e: {
    pen: `38,40:24 74,76:92 45,101:180 9,52:270 47,-1:0 92,16:36`,
    above: `14,56:-74 42,39:14 84,76:92 55,101:180 19,52:270 57,-1:0 102,16:36`,
    mid: 44,
  },
  f: {
    pen: `12,96:70 42,204:86 31,238:180 20,206:268 20,20:270 14,-70:268 -8,-104:180 -26,-74:88 18,-2:32 66,14:22`,
    marks: ['-8,97 54,103'],
    mid: 22,
  },
  g: {
    pen: `47,101:0 84,50:270 47,0:180 9,50:90 47,101:0 84,52:270 82,-54:268 52,-104:180 22,-76:88 76,-14:34 118,12:26`,
    mid: 47,
  },
  h: { pen: `${TALL} 14,20:270 21,4:0 29,20:88 57,99:0 84,64:270 84,30:270 110,3${LOW}`, mid: 50 },
  i: { pen: `${TOP} 30,30:270 56,3${LOW}`, marks: ['24,144 24.5,144'], mid: 24 },
  j: {
    pen: `${TOP} 28,-54:268 0,-104:180 -26,-76:88 24,-14:34 64,12:26`,
    marks: ['24,144 24.5,144'],
    mid: 24,
  },
  k: {
    pen: `${TALL} 14,20:270 21,4:0 29,22:86 60,97:0 78,76:270 50,51:190 42,43:270 56,33:-22 80,8:-40 106,4:20`,
    mid: 50,
  },
  l: { pen: `${TALL} 16,40:270 46,1${LOW}`, mid: 28 },
  m: {
    pen: `10,78:76 26,99:0 41,70:272 40,20:270 48,3:0 56,20:88 80,99:0 100,70:272 99,20:270 107,3:0 115,20:88 139,99:0 160,64:270 160,30:270 186,3${LOW}`,
    mid: 86,
  },
  n: {
    pen: `10,78:76 26,99:0 41,70:272 40,20:270 48,3:0 56,20:88 82,99:0 104,64:270 104,30:270 130,3${LOW}`,
    mid: 60,
  },
  o: {
    pen: `47,101:0 86,50:270 47,0:180 8,50:90 50,102:0 104,92:-4`,
    last: `-4,6:-8 47,0:0 86,50:90 47,101:180 8,50:270 47,0:0 104,6:16`,
    high: true,
    mid: 47,
  },
  p: {
    pen: `8,78:72 18,99:0 27,80:272 26,-84:270 34,-101:0 42,-84:89 42,40:89 74,100:0 108,50:270 74,0:180 42,48:90 74,100:0 108,50:270 136,3${LOW}`,
    mid: 72,
  },
  q: {
    pen: `47,101:0 84,50:270 47,0:180 9,50:90 47,101:0 84,52:270 85,-80:271 97,-104:0 108,-80:90 104,-20:84 132,8:30`,
    mid: 47,
  },
  r: {
    pen: `10,80:76 25,101:0 40,74:272 40,20:270 48,3:0 56,22:88 82,97:8 106,92:-10`,
    // The r of the old copybooks: up to a point, over its shoulder and down.
    last: `14,52:62 30,112:64 44,96:-32 74,92:-4 80,70:268 78,24:270 104,3:20`,
    lastAbove: `10,86:14 30,112:64 44,96:-32 74,92:-4 80,70:268 78,24:270 104,3:20`,
    high: true,
    mid: 50,
  },
  s: {
    pen: `66,86:80 46,101:180 24,78:270 46,54:-28 72,28:270 42,2:180 10,2:180 7,0:270 10,-2:0 54,-1:2 104,6:20`,
    mid: 44,
  },
  t: {
    pen: `16,168:84 25,188:0 34,168:272 33,34:270 60,3${LOW}`,
    marks: ['-4,108 66,114'],
    mid: 26,
  },
  u: {
    pen: `${TOP} 30,38:270 58,0:0 86,40:86 89,80:88 97,99:0 105,80:272 105,30:270 131,3${LOW}`,
    mid: 62,
  },
  v: {
    pen: `10,80:76 21,99:0 32,80:284 47,22:288 57,3:0 67,22:73 82,76:72 106,92:-6`,
    // With the small knot a hand makes at its top, or the way down from there made an n of it.
    last: `10,80:76 21,99:0 32,80:284 47,22:288 57,3:0 67,22:73 84,78:74 88,102:130 76,104:200 74,90:300 96,80:-20 128,40:-48 160,6:-14`,
    lastAbove: `21,99:0 32,80:284 47,22:288 57,3:0 67,22:73 84,78:74 88,102:130 76,104:200 74,90:300 96,80:-20 128,40:-48 160,6:-14`,
    high: true,
    mid: 54,
  },
  w: {
    pen: `10,80:76 21,99:0 31,80:282 43,22:286 53,3:0 63,22:75 73,64:77 82,80:0 91,64:283 101,22:285 111,3:0 121,22:73 136,76:72 160,92:-6`,
    high: true,
    mid: 78,
  },
  x: { pen: `10,80:66 24,99:0 40,80:-64 74,14:-56 104,5:24`, marks: ['82,99 12,1'], mid: 48 },
  y: {
    pen: `${TOP} 30,40:270 57,0:0 84,40:86 87,80:88 95,99:0 103,80:272 100,-52:268 70,-104:180 42,-76:88 94,-14:34 136,12:26`,
    mid: 60,
  },
  z: { pen: `12,84:62 30,99:0 66,97:-4 72,84:236 14,14:236 20,1:-10 50,7:2 98,8:12`, mid: 44 },
};

const CAPS: Record<string, Glyph> = {
  A: {
    pen: `6,8:70 62,214:74 72,236:0 82,214:-74 128,40:-75 158,3${LOW}`,
    first: `27,204:72 43,232:0 54,206:251 0,24:251 6,3:-10 14,22:72 62,214:74 72,236:0 82,214:-74 128,40:-75 158,3${LOW}`,
    marks: ['30,84 112,88'],
    mid: 72,
  },
  B: {
    pen: `-10,2:0 56,0:0 116,58:90 66,118:180 54,126:90 66,134:0 106,184:90 60,236:180 20,196:270 18,40:270 52,-2:0 144,6:20`,
    first: `-14,200:66 4,228:0 20,196:270 18,40:270 56,0:0 116,58:90 66,118:180 54,126:90 66,134:0 106,184:90 60,236:180 20,196:270 18,40:270 52,-2:0 144,6:20`,
    mid: 62,
  },
  C: {
    pen: `30,240:4 118,222:-30 126,200:240 104,192:160 70,216:180 10,118:270 74,-2:0 132,24:40`,
    mid: 70,
  },
  D: {
    pen: `-12,2:0 54,0:0 132,118:90 58,236:180 20,196:270 18,40:270 52,-2:0 150,5:18`,
    first: `-14,200:66 4,228:0 20,196:270 18,40:270 54,0:0 132,118:90 58,236:180 20,196:270 18,40:270 52,-2:0 150,5:18`,
    mid: 70,
  },
  E: {
    pen: `10,240:0 139,196:270 97,175:158 57,194:180 15,155:270 71,108:0 73,89:180 0,41:270 53,-3:0 118,30:48`,
    mid: 66,
  },
  F: {
    pen: `6,240:4 122,250:0 134,238:262 112,226:182 78,216:204 62,180:268 58,50:268 34,2:180 12,26:90 40,108:44 88,122:0 116,112:-14`,
    high: true,
    mid: 72,
  },
  G: {
    pen: `30,240:4 118,222:-30 126,200:240 104,192:160 70,216:180 10,118:270 70,-2:0 122,72:90 108,106:180 84,94:270 104,82:0 126,60:270 128,28:270 154,3${LOW}`,
    mid: 70,
  },
  H: {
    pen: `6,214:72 18,236:0 28,212:272 26,22:270 35,4:0 44,22:88 44,84:88 72,118:4 108,156:88 110,214:89 118,236:0 127,214:271 127,30:270 153,3${LOW}`,
    mid: 74,
  },
  I: {
    pen: `22,214:78 34,236:0 46,212:272 45,30:270 72,3${LOW}`,
    marks: ['0,236 80,240', '10,0 44,0'],
    mid: 34,
  },
  J: {
    pen: `34,212:78 46,236:0 58,212:271 54,-50:268 24,-104:180 -6,-76:88 52,-12:34 102,12:24`,
    marks: ['4,236 106,242'],
    mid: 56,
  },
  K: {
    pen: `6,214:72 18,236:0 28,212:272 26,22:270 35,4:0 44,22:88 46,92:86 106,216:66 100,236:180 84,214:248 52,120:236 50,104:-40 116,14:-52 144,3${LOW}`,
    mid: 74,
  },
  L: { pen: `10,214:72 22,236:0 32,212:272 28,44:269 58,1:0 122,6:16`, mid: 40 },
  M: {
    pen: `6,206:76 22,236:0 38,200:272 36,24:270 46,4:0 56,24:88 92,236:0 122,190:271 121,24:270 131,4:0 141,24:88 177,236:0 208,186:270 208,30:270 234,3${LOW}`,
    mid: 106,
  },
  N: {
    pen: `6,206:76 22,236:0 38,200:272 36,24:270 46,4:0 56,24:88 100,236:0 138,180:270 138,30:270 164,3${LOW}`,
    mid: 78,
  },
  O: {
    pen: `-14,6:-8 66,0:0 134,118:90 66,236:180 0,118:270 66,0:0 156,7:16`,
    first: `-26,190:0 0,118:270 66,0:0 134,118:90 66,236:180 0,118:270 66,0:0 156,7:16`,
    mid: 66,
  },
  // Its stem ends where it stands and the next letter hangs from the bowl: with a foot it read as an L.
  P: {
    pen: `2,6:20 16,40:89 18,192:90 62,236:0 116,174:270 62,108:180 26,99:270 46,90:0 134,99:3`,
    first: `-30,200:66 -12,228:0 4,194:270 2,24:270 9,3:0 16,24:89 18,192:90 62,236:0 116,174:270 62,108:180 26,99:270 46,90:0 134,99:3`,
    high: true,
    mid: 66,
  },
  Q: {
    pen: `-14,6:-8 66,0:0 134,118:90 66,236:180 0,118:270 66,0:0 160,7:16`,
    first: `-26,190:0 0,118:270 66,0:0 134,118:90 66,236:180 0,118:270 66,0:0 160,7:16`,
    marks: ['80,62 138,-26'],
    mid: 66,
  },
  R: {
    pen: `2,6:20 16,40:89 18,192:90 62,236:0 110,180:270 62,122:180 46,112:270 62,98:-30 122,14:-52 150,3${LOW}`,
    first: `-30,200:66 -12,228:0 4,194:270 2,24:270 9,3:0 16,24:89 18,192:90 62,236:0 110,180:270 62,122:180 46,112:270 62,98:-30 122,14:-52 150,3${LOW}`,
    mid: 64,
  },
  S: {
    pen: `22,240:6 112,226:-24 122,204:240 102,196:160 70,218:180 24,176:270 66,122:-22 110,62:270 60,-1:180 10,32:90 52,60:0 136,16:-12`,
    mid: 66,
  },
  T: {
    pen: `38,212:78 50,236:0 62,212:272 60,34:270 90,3${LOW}`,
    marks: ['-12,236 116,244'],
    mid: 52,
  },
  U: {
    pen: `6,214:76 18,236:0 28,212:272 26,74:270 68,-1:0 110,74:88 112,214:89 121,236:0 130,212:271 130,30:270 156,3${LOW}`,
    mid: 72,
  },
  V: {
    pen: `4,214:74 18,236:0 30,212:286 62,26:290 74,4:0 86,26:71 126,206:72 144,236:0`,
    width: 150,
    high: true,
    low: {
      pen: `4,214:74 18,236:0 30,212:286 62,26:290 74,4:0 86,26:71 126,206:72 140,236:0 146,208:254 106,40:252 122,2:0 148,3${LOW}`,
      width: 148,
    },
    mid: 76,
  },
  W: {
    pen: `4,214:74 18,236:0 30,212:284 54,26:284 65,4:0 76,26:77 102,148:78 112,168:0 122,148:282 146,26:283 157,4:0 168,26:74 206,206:76 222,236:0`,
    width: 230,
    high: true,
    low: {
      pen: `4,214:74 18,236:0 30,212:284 54,26:284 65,4:0 76,26:77 102,148:78 112,168:0 122,148:282 146,26:283 157,4:0 168,26:74 206,206:76 220,236:0 226,208:256 190,40:255 205,2:0 230,3${LOW}`,
      width: 230,
    },
    mid: 112,
  },
  X: { pen: `4,212:66 22,236:0 42,212:-64 112,24:-62 148,4:22`, marks: ['122,236 8,2'], mid: 66 },
  Y: {
    pen: `6,214:76 18,236:0 28,212:272 27,148:271 62,98:0 100,148:87 103,214:88 112,236:0 121,212:271 116,-40:267 84,-104:180 54,-76:88 106,-14:34 148,12:26`,
    mid: 68,
  },
  Z: {
    pen: `8,218:60 30,237:0 108,234:-4 116,216:236 12,18:236 20,0:-12 60,8:2 136,7:14`,
    mid: 64,
  },
};

const OTHER: Record<string, Glyph> = {
  ' ': { pen: `46,-1:0 104,3${LOW}`, mid: 52 },
  // Along the ground and up its own back: over the top, round the bowl, and out by the arm.
  '&': {
    pen: `-10,0:0 76,-3:4 112,64:128 40,184:96 74,236:0 108,186:262 58,118:216 2,54:270 64,-3:0 128,40:54 164,92:50 190,64:-84 218,5:0`,
    mid: 72,
  },
  // Nobody joins numbers by hand: the way up into a 2 closed it, and it was an l. So the line runs along under
  // most of them, and they are drawn on it as it goes by. A 0, a 6 and an 8 begin at their foot.
  '0': {
    pen: `6,0:0 60,0:0 116,118:90 62,236:180 8,118:270 60,0:0 116,0:0`,
    width: 136,
    mid: 60,
  },
  '1': {
    pen: `14,0:0 60,0:0`,
    width: 82,
    marks: ['14,178:42 42,224:48 48,214:270 48,2:270'],
    mid: 44,
  },
  '2': {
    pen: `14,0:0 70,0:0 112,0:0`,
    width: 132,
    marks: ['16,184:80 60,236:0 104,180:270 34,38:228 6,2:222'],
    mid: 60,
  },
  '3': {
    pen: `14,0:0 70,0:0 110,0:0`,
    width: 130,
    marks: ['16,204:62 58,236:0 98,182:270 52,126:180 52,122:0 106,62:270 58,2:180 8,36:118'],
    mid: 58,
  },
  '4': {
    pen: `14,0:0 70,0:0 112,0:0`,
    width: 132,
    marks: ['66,236:248 10,86:248 20,72:0 116,74:0', '90,150:270 90,2:270'],
    mid: 64,
  },
  '5': {
    pen: `14,0:0 70,0:0 112,0:0`,
    width: 132,
    marks: [
      '104,234:180 40,234:180 30,222:266 24,142:266 34,134:36 62,148:0 108,76:270 58,2:180 8,36:118',
    ],
    mid: 62,
  },
  '6': {
    pen: `6,0:0 58,0:0 104,60:90 58,118:180 12,60:270 58,0:0 114,0:0`,
    width: 136,
    marks: ['12,64:90 34,170:66 88,236:30'],
    mid: 56,
  },
  '7': {
    pen: `14,0:0 70,0:0 104,0:0`,
    width: 124,
    marks: ['10,234:0 94,234:0 104,220:250 44,2:250'],
    mid: 58,
  },
  '8': {
    pen: `6,0:0 58,0:0 106,58:90 58,124:155 20,182:90 58,236:0 96,182:270 58,124:205 10,58:270 58,0:0 114,0:0`,
    width: 136,
    mid: 58,
  },
  '9': {
    pen: `14,0:0 70,0:0 104,0:0`,
    width: 124,
    marks: ['100,184:90 56,236:180 12,180:270 56,124:0 100,184:88', '100,184:270 86,2:264'],
    mid: 56,
  },
  "'": { pen: `16,1:0 40,4:14`, marks: ['16,236 10,196'], mid: 12 },
  '-': { pen: `46,0:0 96,3${LOW}`, marks: ['22,58 76,60'], mid: 48 },
  // It sits on the line: under it, it was an accent of the letter before.
  '.': {
    pen: `22,0:0 56,4:16`,
    marks: ['7,6:90 16,15:0 25,6:270 16,-3:180 7,6:90'],
    mid: 14,
  },
  // This one hangs from the line.
  ',': { pen: `22,0:0 56,4:16`, marks: ['20,-20:270 6,-58:235'], mid: 14 },
  // These two stand over it, with air between, or the dot would be a lump in the line.
  '!': {
    pen: `30,0:0 84,4:16`,
    marks: ['36,236 32,100', '24,50:90 32,58:0 40,50:270 32,42:180 24,50:90'],
    mid: 32,
  },
  '?': {
    pen: `50,0:0 122,4:16`,
    marks: [
      '10,192:84 54,238:0 96,190:270 56,128:232 50,100:270',
      '42,50:90 50,58:0 58,50:270 50,42:180 42,50:90',
    ],
    mid: 52,
  },
};

/** Accents, drawn over the middle of the letter; `y` is the letter's own height. */
const ACCENTS: Record<string, string[]> = {
  '\u0301': ['-10,30 16,62'],
  '\u0300': ['10,30 -16,62'],
  '\u0302': ['-24,30 0,58:0 24,30'],
  '\u030c': ['-24,58 0,30:0 24,58'],
  '\u0308': ['-19,33 -18.5,33', '19,33 19.5,33'],
  '\u0303': ['-30,38:60 -12,50:0 12,40:0 30,52:60'],
  '\u030a': ['0,28:0 16,44:90 0,60:180 -16,44:270 0,28:0'],
  '\u0304': ['-24,42 24,44'],
  '\u0306': ['-22,58 0,34:0 22,58'],
  '\u0307': ['0,42 0.5,42'],
  '\u030b': ['-18,30 -2,60', '10,30 26,60'],
  '\u031b': ['30,-10 46,12:70 40,26:120'],
  '\u0309': ['-8,50:60 6,62:0 12,50:270 2,38:240 2,28:270'],
};
/** Marks below the letter, measured from the baseline. */
const BELOW: Record<string, string[]> = {
  '\u0327': ['0,-6 8,-26:-60 -10,-40:180'],
  '\u0328': ['6,-4 -4,-26:-80 14,-38:10'],
  '\u0323': ['0,-34 0.5,-34'],
  '\u0326': ['4,-22 -6,-44'],
};

/** Letters that are two of ours, or one of ours with a stroke across it. */
const SPELLED: Record<string, string> = {
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ß: 'ss',
  ı: 'i',
  þ: 'th',
  Þ: 'Th',
  ð: 'd',
  Ð: 'D',
  '\u2019': "'",
  '\u2018': "'",
  '`': "'",
  '\u2013': '-',
  '\u2014': '-',
  '\u00a0': ' ',
};
const ACROSS: Record<string, [string, string]> = {
  ø: ['o', '84,104 10,-4'],
  Ø: ['O', '124,232 8,4'],
  ł: ['l', '-8,104 50,138'],
  Ł: ['L', '-4,82 66,146'],
  đ: ['d', '52,176 116,180'],
  Đ: ['D', '-12,116 52,118'],
};

export interface PenMark {
  curves: Cubic[];
  start: readonly [number, number];
  /** Which stretch of the line (curve number) it belongs to: it is drawn once the pen has passed. */
  after: number;
}

export interface PenLetter {
  char: string;
  /** Its first and last curve. */
  from: number;
  to: number;
  left: number;
  right: number;
}

/** A word as one line, in world units: y runs down, 0 is the baseline. */
export interface PenWord {
  start: readonly [number, number];
  /** The direction the pen is moving in as the word begins and as it ends, in degrees, y down. */
  startDir: number;
  endDir: number;
  curves: Cubic[];
  marks: PenMark[];
  letters: PenLetter[];
  width: number;
}

function knots(pen: string): Knot[] {
  return pen.split(' ').map((k) => {
    const [at, dir] = k.split(':') as [string, string | undefined];
    const [x, y] = at.split(',').map(Number) as [number, number];
    return dir === undefined ? { x, y } : { x, y, dir: Number(dir) };
  });
}

interface Shape {
  char: string;
  /** Without its accents. */
  base: string;
  glyph: Glyph;
  marks: Knot[][];
}

function shapesOf(text: string): Shape[] | null {
  const out: Shape[] = [];
  const spelled = [...text.normalize('NFC')].map((c) => SPELLED[c] ?? c).join('');
  for (const whole of spelled) {
    const across = ACROSS[whole];
    const [base, ...over] = across ? [across[0]] : [...whole.normalize('NFD')];
    const glyph = SMALL[base as string] ?? CAPS[base as string] ?? OTHER[base as string];
    if (!glyph) return null;
    const tall = CAPS[base as string] !== undefined || 'bdfhklt'.includes(base as string);
    const mid = glyph.mid ?? 40;
    let own = glyph.marks ?? [];
    // An i or j gives up its dot for an accent.
    if (over.length && (base === 'i' || base === 'j')) own = [];
    const marks = own.map(knots);
    if (across) marks.push(knots(across[1]));
    let above = tall ? 244 : 104;
    for (const o of over) {
      const up = ACCENTS[o];
      const down = BELOW[o];
      if (!up && !down) return null;
      for (const m of up ?? down ?? []) {
        marks.push(knots(m).map((k) => ({ ...k, x: k.x + mid, y: k.y + (up ? above : 0) })));
      }
      // A second accent sits over the first.
      if (up && o !== '\u031b') above += 34;
    }
    out.push({ char: whole, base: base as string, glyph, marks });
  }
  return out;
}

/** Whether every letter of a name is one we can write. */
export function canWrite(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && /\p{L}|\p{N}/u.test(t) && shapesOf(t) !== null;
}

/** Letters whose arm reaches out at the top, and how much further off a tall letter stands from it. */
const ARMS: Record<string, number> = { E: 34, F: 34, T: 24 };
const TALL_ONES = /^[bfhklt]$/;
/** Letters that begin in their own bowl, and hang from a V or a W as they are. */
const ROUND = /^[acdegoq]$/;

const NUMBER = /^[0-9]$/;
/** What stands after a word: a space, or a sign. */
const AFTER = /^[ .,!?'-]$/;
/** From the top of a word's last letter the pen glides down. Straight down it was a stem: an r became an n. */
const GLIDE = { knot: { x: 34, y: 62, dir: -46 }, width: 62 };

/** How far the letters lean, as a hand's do. */
const LEAN = 0.1;

/**
 * Writes a word as one line. `size` is the height of a small letter in world units. Returns null
 * when a letter isn't one of ours.
 */
export function writeWord(text: string, size: number): PenWord | null {
  const shapes = shapesOf(text.trim());
  if (!shapes?.length) return null;
  const k = size / 100;
  const pen: Knot[] = [];
  const spans: { first: number; last: number }[] = [];
  const placed: { marks: Knot[][]; left: number; right: number }[] = [];
  let x = 0;
  let high = false;
  shapes.forEach((s, i) => {
    const joinAbove = high && i > 0;
    const next = shapes[i + 1]?.base ?? '';
    const low = next && !ROUND.test(next) ? s.glyph.low : undefined;
    const ends = AFTER.test(next);
    const last = ends && i > 0 ? (joinAbove ? s.glyph.lastAbove : s.glyph.last) : undefined;
    let own = knots(
      low?.pen ??
        last ??
        (joinAbove && s.glyph.above ? s.glyph.above : (i === 0 && s.glyph.first) || s.glyph.pen),
    );
    if (joinAbove && !s.glyph.above && !last) {
      // Joined from above: skip the climb, and start where the letter's own shape begins.
      const crest = own.findIndex((q) => q.y >= 72);
      if (crest > 0 && crest < 3) own = own.slice(crest);
      if ((own[0]?.y ?? 0) < 99 && (own[1]?.y ?? 0) >= 99) own = own.slice(1);
    }
    // Level with the ground, where a number stands on it.
    if (NUMBER.test(next) && !s.glyph.high) {
      own = [...own.slice(0, -1), { x: (own[own.length - 1] as Knot).x, y: 0, dir: 0 }];
    }
    const first = pen.length;
    for (const q of own) pen.push({ ...q, x: q.x + x });
    spans.push({ first, last: pen.length - 1 });
    const room = TALL_ONES.test(next) ? (ARMS[s.base] ?? 0) : 0;
    const right = x + (low?.width ?? s.glyph.width ?? (own[own.length - 1] as Knot).x) + room;
    placed.push({
      marks: s.marks.map((m) => m.map((q) => ({ ...q, x: q.x + x }))),
      left: x,
      right,
    });
    x = right;
    high = s.glyph.high === true && !low && !last;
    if (high && ends) {
      pen.push({ ...GLIDE.knot, x: x + GLIDE.knot.x });
      x += GLIDE.width;
      high = false;
    }
  });

  const at = (px: number, py: number): [number, number] => [(px + py * LEAN) * k, -py * k];
  const cubic = (c: Cubic): Cubic => {
    const [ax, ay] = at(c[0], c[1]);
    const [bx, by] = at(c[2], c[3]);
    const [ex, ey] = at(c[4], c[5]);
    return [ax, ay, bx, by, ex, ey];
  };
  const curves = splineThrough(pen).map(cubic);
  const start = at((pen[0] as Knot).x, (pen[0] as Knot).y);
  const c0 = curves[0] as Cubic;
  const cn = curves[curves.length - 1] as Cubic;
  const deg = (dy: number, dx: number) => (Math.atan2(dy, dx) * 180) / Math.PI;
  return {
    start,
    startDir: deg(c0[1] - start[1], c0[0] - start[0]),
    endDir: deg(cn[5] - cn[3], cn[4] - cn[2]),
    curves,
    marks: placed.flatMap((p, i) =>
      p.marks.map((m) => ({
        start: at((m[0] as Knot).x, (m[0] as Knot).y),
        curves: splineThrough(m).map(cubic),
        after: Math.min(
          // A number is all mark, and written while the pen goes along under it.
          NUMBER.test((shapes[i] as Shape).base)
            ? (spans[i] as { first: number }).first
            : (spans[i] as { last: number }).last,
          curves.length - 1,
        ),
      })),
    ),
    letters: placed.map((p, i) => ({
      char: (shapes[i] as Shape).char,
      from: Math.max(0, (spans[i] as { first: number }).first - 1),
      to: Math.max(0, (spans[i] as { last: number }).last - 1),
      left: p.left * k,
      right: p.right * k,
    })),
    width: x * k,
  };
}
