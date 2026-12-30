/**
 * Pictures that many things wear, as rules of their own: the browser reads each once. As a `--name` on what they are
 * worn by it would read all of them again for every picture of the show, and they are long.
 */
export class Rules {
  private readonly sheet = typeof CSSStyleSheet === 'undefined' ? null : new CSSStyleSheet();

  constructor() {
    if (this.sheet) document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.sheet];
  }

  add(rule: string): void {
    this.sheet?.insertRule(rule);
  }

  dispose(): void {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== this.sheet);
  }
}

/** A short name for something long, always the same. */
export function named(long: string): string {
  let k = 2166136261;
  for (let i = 0; i < long.length; i++) k = Math.imul(k ^ long.charCodeAt(i), 16777619);
  return (k >>> 0).toString(36);
}
