/** One photo for each birthday, for the seconds in which someone grows up (Phase 3, 3e). */
import { BIRTHDAYS, birthdaysOf, THEN_AND_NOW } from '@recherish/engine';
import { type Asset, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { FEWEST_BIRTHDAYS, MOST_BIRTHDAYS } from '../src/birthdays.ts';
import { buildStory, type Lid, leaveOut, nodeId, showLonger, writeWhen } from '../src/index.ts';
import { box, photos } from './lives.ts';

const BORN = '2008-05-12';

function at(id: string, day: string, more: Partial<Asset> = {}): Asset {
  return {
    id,
    type: 'image',
    path: `media/originals/${id}.jpg`,
    originalName: `${id}.jpg`,
    width: 4032,
    height: 3024,
    capturedAt: `${day}T15:00:00.000Z`,
    dateSource: 'exif',
    ...more,
  };
}
/** Eighteen years of photos, with one of the cake each year. */
const cakes = (from = 1, to = 18, born = BORN) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    at(`cake${from + i}`, `${Number(born.slice(0, 4)) + from + i}${born.slice(4)}`),
  );
const life = (assets: Asset[], lid: Partial<Lid> = {}) =>
  box({ birthday: BORN, ...lid }, [...photos('l', ['2008-05-20', '2026-04-20', 200]), ...assets]);
const names = (p: Project) => birthdaysOf(p).map((n) => n.id.replace(/^n-/, ''));
const pair = (p: Project) => p.nodes.filter((n) => n.pairId === THEN_AND_NOW).map((n) => n.id);

describe('growing up in seconds', () => {
  it('finds one photo for each birthday, from the first to the last', () => {
    const p = life(cakes());
    expect(birthdaysOf(p)).toHaveLength(18);
    expect(names(p)[0]).toBe('cake1');
    expect(names(p)[17]).toBe('cake18');
    expect(pair(p).sort()).toEqual([nodeId(at('cake1', BORN)), nodeId(at('cake18', BORN))].sort());
    expect(() => parseProject(p)).not.toThrow();
  });

  it('needs five birthdays with a photo', () => {
    const few = box({ birthday: BORN }, [
      ...photos('q', ['2009-08-01', '2010-02-01', 20]),
      ...cakes(1, FEWEST_BIRTHDAYS - 1),
    ]);
    expect(birthdaysOf(few)).toEqual([]);
    expect(pair(few)).toEqual([]);
    const enough = box({ birthday: BORN }, [
      ...photos('q', ['2009-08-01', '2010-02-01', 20]),
      ...cakes(1, FEWEST_BIRTHDAYS),
    ]);
    expect(birthdaysOf(enough)).toHaveLength(FEWEST_BIRTHDAYS);
  });

  it('only when it is told from a birthday, and never at a memorial', () => {
    for (const lid of [
      { occasion: 'memorial' as const },
      { occasion: 'anniversary' as const, since: '2000-06-01' },
      { occasion: 'family_trip' as const },
      { birthday: undefined },
    ])
      expect(birthdaysOf(life(cakes(), lid)), JSON.stringify(lid)).toEqual([]);
  });

  it('a long life has as many as fit in twenty seconds, spread over all of it', () => {
    const p = box({ occasion: 'birthday', birthday: '1946-05-12' }, cakes(1, 80, '1946-05-12'));
    const got = names(p);
    expect(got).toHaveLength(MOST_BIRTHDAYS);
    expect(got[0]).toBe('cake1');
    expect(got.at(-1)).toBe('cake80');
    const ages = got.map((n) => Number(n.slice(4)));
    const steps = ages.slice(1).map((a, i) => a - (ages[i] as number));
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThanOrEqual(1);
  });

  it('takes the sharp one of the day, and the day itself before the weekend', () => {
    const p = life([
      ...cakes(1, 6),
      at('blurred', '2015-05-12', { look: { sharp: 20 } }),
      at('sharp', '2015-05-12', { look: { sharp: 400 } }),
      at('weekend', '2016-05-14', { look: { sharp: 300 } }),
      at('the-day', '2016-05-12', { look: { sharp: 290 } }),
    ]);
    expect(names(p)).toEqual(expect.arrayContaining(['sharp', 'the-day']));
    expect(names(p)).toHaveLength(8);
  });

  it('a party on the other side of New Year belongs to the right birthday', () => {
    const born = '2010-01-01';
    const eves = Array.from({ length: 6 }, (_, i) => at(`eve${i + 1}`, `${2010 + i}-12-31`));
    const p = box({ birthday: born }, eves);
    expect(names(p)).toEqual(['eve1', 'eve2', 'eve3', 'eve4', 'eve5', 'eve6']);
  });

  it('someone born on February 29 has a birthday every year', () => {
    const days = ['2009-02-28', '2010-03-01', '2011-03-01', '2012-02-29', '2013-03-02'];
    const p = box(
      { birthday: '2008-02-29' },
      days.map((d, i) => at(`leap${i + 1}`, d)),
    );
    expect(birthdaysOf(p)).toHaveLength(5);
  });

  it('home movies, what was left out and a month written on a back are none', () => {
    const p = box({ birthday: BORN }, [
      ...photos('q', ['2009-08-01', '2010-02-01', 20], ['2016-08-01', '2017-02-01', 20]),
      ...cakes(1, 6),
      at('movie', '2015-05-12', { type: 'video', path: 'media/originals/m.mp4', durationSec: 40 }),
      at('month', '2016-05-12', { capturedAt: undefined, dateSource: 'unknown' }),
    ]);
    // "May 2016" lies around the 16th, as near to the birthday as a party would.
    const said = writeWhen(p, 'month', 'May 2016', { today: '2026-12-22' });
    expect(names(said)).toEqual(['cake1', 'cake2', 'cake3', 'cake4', 'cake5', 'cake6']);
    const out = leaveOut(said, 'n-cake6');
    expect(names(out)).toEqual(['cake1', 'cake2', 'cake3', 'cake4', 'cake5']);
    // Then four are left, which isn't growing up any more.
    expect(names(leaveOut(out, 'n-cake2'))).toEqual([]);
    expect(pair(leaveOut(out, 'n-cake2'))).toEqual([]);
  });

  it('"Show longer" on another photo of that day puts that one in', () => {
    const p = life([...cakes(), at('other', '2015-05-12', { look: { sharp: 1 } })]);
    const [is, isnt] = names(p).includes('cake7') ? ['cake7', 'other'] : ['other', 'cake7'];
    expect(names(p)).not.toContain(isnt);
    const longer = showLonger(p, `n-${isnt}`);
    expect(names(longer)).toContain(isnt);
    expect(names(longer)).not.toContain(is);
    expect(names(longer)).toHaveLength(18);
    // Not longer after all: it was chosen, so it stays.
    expect(names(showLonger(longer, `n-${isnt}`))).toEqual(names(longer));
  });

  it('one change by hand leaves the others as they are', () => {
    const p = life([...cakes(), at('twin', '2015-05-12', { look: { sharp: 1 } })]);
    const now = showLonger(p, 'n-l0-3');
    expect(names(now)).toEqual(names(p));
    // Built again with one more photo, the marks aren't doubled or lost.
    const more = buildStory({ ...p, assets: [...p.assets, at('new', '2020-08-01')] });
    expect(names(more)).toHaveLength(18);
    expect(more.nodes.filter((n) => n.seriesId === BIRTHDAYS)).toHaveLength(18);
    expect(pair(more)).toHaveLength(2);
  });

  it('is the same every time', () => {
    expect(names(life(cakes()))).toEqual(names(life(cakes())));
  });
});
