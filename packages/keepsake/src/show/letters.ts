/** Letters that can stand alone; in other scripts, such as Arabic, they join or change places. */
const STANDS_ALONE =
  /^[\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Common}\p{sc=Inherited}]*$/u;

/**
 * How a name is lettered where everything is in capitals. Greek drops its accents there and keeps the
 * two dots ("Ελένη" is ΕΛΕΝΗ, "Μαΐα" is ΜΑΪΑ); left as typed, the accent would stand loose in front of a
 * capital. Everything else is left to the style sheet.
 */
export function inCapitals(text: string): string {
  return /\p{sc=Greek}/u.test(text) ? text.normalize('NFC').toLocaleUpperCase('el') : text;
}

/** A word in the pieces that come up one after the other: its letters, or all of it at once. */
export function lettersOf(word: string): string[] {
  if (!STANDS_ALONE.test(word)) return [word];
  // A letter with its accent is one, and so is a little picture made of several.
  return Array.from(new Intl.Segmenter('en').segment(word), (s) => s.segment);
}
