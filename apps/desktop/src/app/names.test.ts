import { describe, expect, it } from 'vitest';
import { joinNames, splitNames } from './names.ts';

describe('the names on a lid', () => {
  it('takes them as people write them', () => {
    expect(splitNames('Mom and Dad')).toEqual(['Mom', 'Dad']);
    expect(splitNames(' Ana, Ben & Cy ')).toEqual(['Ana', 'Ben', 'Cy']);
    expect(splitNames('Sandy')).toEqual(['Sandy']);
    expect(splitNames(' and ')).toEqual([]);
  });

  it('knows that "Jr." is nobody else', () => {
    for (const one of [
      'James Miller, Jr.',
      'Robert Miller, Sr.',
      'Henry Ford, II',
      'Ann Lee, M.D.',
    ])
      expect(splitNames(one)).toEqual([one]);
    expect(splitNames('James Miller, Jr. and Ann')).toEqual(['James Miller, Jr.', 'Ann']);
    // Whoever is only called something like it is somebody.
    expect(splitNames('Ana, Jrue, Iva')).toEqual(['Ana', 'Jrue', 'Iva']);
    expect(splitNames('Ana, Md Rahman')).toEqual(['Ana', 'Md Rahman']);
  });

  it('leaves nobody out when there are many', () => {
    const all = 'Ana, Ben, Cy, Dee, Eli, Fay, Gus, Hal, Ivy and Jo';
    const names = splitNames(all);
    expect(names.length).toBeLessThanOrEqual(8);
    for (const one of all.split(/, | and /)) expect(joinNames(names)).toContain(one);
    // The lid opened again and closed as it was changes nothing.
    expect(splitNames(joinNames(names))).toEqual(names);
  });

  it('never keeps half an emoji', () => {
    for (let n = 70; n < 84; n++)
      for (const one of splitNames(`${'a'.repeat(n)}🎂🎂`))
        expect(() => encodeURIComponent(one)).not.toThrow();
  });
});
