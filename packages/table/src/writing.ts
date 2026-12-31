/**
 * The handwritings notes are in: letters that come with the app, and how each has to be set. Whose is whose is
 * worked out in the engine (`handsOf`); here is what it looks like.
 */
import { type Hands, handOf, HANDS as SO_MANY } from '@recherish/engine';
import type { Back } from '@recherish/schema';

export interface Writing {
  /** What its paper needs to know: the letters, the ink and where a line runs under them (`table.css`). */
  style: React.CSSProperties;
  /** How much larger it is set than others, to be as large to the eye. */
  size: number;
  /** A letter of it, spaces counted, as a share of its size, and one of the widest words. */
  wide: number;
  widest: number;
}

interface Letters {
  family: string;
  ink: string;
  size: number;
  wide: number;
  widest: number;
  /** Where the letters stand in a line, from its top, as a share of their size. */
  stand: number;
  weight?: number;
  /** It has the letters of Polish, Czech, Turkish and so on, and not only those of the west. */
  far?: boolean;
}

/** A line of a note, as a share of its letters' size. */
export const LINE = 1.4;

/** Whatever no handwriting has the letters for is written in the next of these that has them. */
const ELSE = '"Kalam", "Caveat Variable", "Newsreader Variable", Georgia, serif';

/** The usual one, where nobody said who wrote. It is never one of the seven. */
const USUAL: Letters = {
  family: '"Kalam"',
  ink: '#2b3448',
  size: 1,
  wide: 0.44,
  widest: 0.505,
  stand: 0.965,
  far: true,
};

const SEVEN: readonly Letters[] = [
  // Joined up and even, as it was taught in school: blue-black from a fountain pen.
  {
    family: '"Cedarville Cursive"',
    ink: '#27406f',
    size: 1.04,
    wide: 0.452,
    widest: 0.561,
    stand: 1,
  },
  // Square and upright, a draftsman's: black.
  {
    family: '"Architects Daughter"',
    ink: '#2a2622',
    size: 0.92,
    wide: 0.473,
    widest: 0.57,
    stand: 0.995,
  },
  // Round printed letters, in pencil.
  {
    family: '"Patrick Hand"',
    ink: '#4a4a4a',
    size: 1.1,
    wide: 0.357,
    widest: 0.43,
    stand: 1.065,
    far: true,
  },
  // Fast and flowing, with a ballpoint.
  {
    family: '"Nothing You Could Do"',
    ink: '#1f4a8c',
    size: 1,
    wide: 0.49,
    widest: 0.561,
    stand: 0.97,
  },
  // Narrow and brisk, brown.
  {
    family: '"Caveat Variable"',
    ink: '#5b3a24',
    size: 1.22,
    wide: 0.344,
    widest: 0.431,
    stand: 1.03,
    weight: 600,
    far: true,
  },
  // Loose and bouncy, violet.
  {
    family: '"Indie Flower"',
    ink: '#4a3372',
    size: 1.06,
    wide: 0.413,
    widest: 0.499,
    stand: 0.94,
    far: true,
  },
  // Tall and thin, dark green.
  {
    family: '"Shadows Into Light Two"',
    ink: '#1f4636',
    size: 1,
    wide: 0.41,
    widest: 0.454,
    stand: 1.095,
    far: true,
  },
];

/** Letters all of them have, those only some have, and everything beyond. */
const BEYOND = /[^\p{L}\p{M}]|[A-Za-zª-ÿ]/gu;
const FURTHER = /[^\u0100-\u024f]/u;

const made = new Map<string, Writing>();

function setIn(own: Letters, ink: string, note: string): Writing {
  const rare = note.replace(BEYOND, '');
  // One that lacks some of the letters writes none of them: half a word in another hand is worse. The ink stays.
  const letters = rare && !own.far ? USUAL : own;
  const other = FURTHER.test(rare);
  const key = `${letters.family}|${ink}|${other}`;
  let hand = made.get(key);
  if (!hand) {
    hand = {
      style: {
        fontFamily: `${letters.family}, ${ELSE}`,
        fontWeight: letters.weight ?? 400,
        color: ink,
        ['--set' as string]: letters.size,
        ['--stand' as string]: `${letters.stand}em`,
      },
      size: letters.size,
      // Of another script nothing is known, but that its letters may be wide.
      wide: other ? Math.max(letters.wide, 0.54 / letters.size) : letters.wide,
      widest: letters.widest,
    };
    made.set(key, hand);
  }
  return hand;
}

/** The hand a back is written in. The same object for the same hand, so that nothing is drawn again for it. */
export function writingFor(back: Pick<Back, 'author' | 'note'> | undefined, hands: Hands): Writing {
  const n = handOf(back, hands);
  const note = back?.note ?? '';
  if (n === undefined) return setIn(USUAL, USUAL.ink, note);
  const [round, k] = [Math.floor(n / SO_MANY), n % SO_MANY];
  // The eighth person writes as the first did, in somebody else's ink.
  const ink = (SEVEN[(k + round * 3) % SO_MANY] as Letters).ink;
  return setIn(SEVEN[k] as Letters, ink, note);
}
