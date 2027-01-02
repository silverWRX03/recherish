import { assertProject, type Chapter, createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  activitiesIn,
  activitiesSaid,
  activityId,
  colorsEverywhere,
  colorsHereOnly,
  giveColors,
  putIn,
  stagesOf,
  takeOut,
} from './levels.ts';

const BLUE: [string, string] = ['#1f4fbf', '#ffffff'];
const MAROON: [string, string] = ['#7a1f2b', '#f4b92e'];

/** A box with four stages, and with these activities in them. */
function life(...activities: (string | undefined)[]): Project {
  const p = createProject({
    projectId: '3f0c1a52-8f6e-4f0e-9d55-0f6f6a1c2b3d',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2027-01-01T20:00:00.000Z',
  });
  p.groups = [{ id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } }];
  p.chapters = ['early', 'school', 'growing', 'last'].map((id, order): Chapter => {
    p.groups.push({
      ...(p.groups[0] as Project['groups'][number]),
      id: `g-${id}`,
      parentId: 'root',
    });
    const favoriteId = activities[order];
    return {
      id,
      groupId: `g-${id}`,
      order,
      title: id,
      mood: 'building',
      ...(favoriteId ? { favoriteId } : {}),
    };
  });
  return p;
}
const inStages = (p: Project) => stagesOf(p).map((c) => activityId(p, c));
const colors = (p: Project) => p.chapters.map((c) => c.colors);
/** What is written has to be a box that can be opened again. */
const opens = (p: Project) => expect(() => assertProject(p)).not.toThrow();

describe('activities in the stages of a life', () => {
  it('puts one where it belongs, and leaves the others to the theme', () => {
    const p = life();
    putIn(p, 'school', 'soccer');
    expect(inStages(p)).toEqual([undefined, 'soccer', undefined, undefined]);
    opens(p);
    takeOut(p, 'school');
    expect(inStages(p)).toEqual([undefined, undefined, undefined, undefined]);
    opens(p);
  });

  it('shows one for the whole life in every stage, and lets one of them go', () => {
    const p = life(undefined, undefined, 'dance');
    p.theme.favoriteId = 'soccer';
    expect(inStages(p)).toEqual(['soccer', 'soccer', 'dance', 'soccer']);
    takeOut(p, 'early');
    expect(inStages(p)).toEqual([undefined, 'soccer', 'dance', 'soccer']);
    opens(p);
  });

  it('names each once, in the order of their life', () => {
    const p = life('soccer', 'dance', 'soccer');
    expect(activitiesIn(p).map((f) => f.id)).toEqual(['soccer', 'dance']);
  });

  it('takes one it doesn’t know for none', () => {
    expect(inStages(life('from-a-later-app'))[0]).toBeUndefined();
  });
});

describe('their colors', () => {
  it('are the same in every stage, until one has its own', () => {
    const p = life('soccer', 'soccer', 'soccer');
    giveColors(p, 'early', BLUE);
    expect(p.theme.dress?.teams?.soccer).toEqual(BLUE);
    expect(colors(p)).toEqual([undefined, undefined, undefined, undefined]);
    colorsHereOnly(p, 'growing', BLUE);
    giveColors(p, 'growing', MAROON);
    expect(p.theme.dress?.teams?.soccer).toEqual(BLUE);
    expect(colors(p)).toEqual([undefined, undefined, MAROON, undefined]);
    opens(p);
    colorsEverywhere(p, 'growing', MAROON);
    expect(p.theme.dress?.teams?.soccer).toEqual(MAROON);
    expect(colors(p)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('go along into the next stage, and stay behind with another activity', () => {
    const p = life(undefined, 'soccer');
    colorsHereOnly(p, 'school', MAROON);
    putIn(p, 'growing', 'soccer', 'school');
    expect(colors(p)[2]).toEqual(MAROON);
    putIn(p, 'growing', 'dance');
    expect(colors(p)[2]).toBeUndefined();
    takeOut(p, 'school');
    expect(colors(p)[1]).toBeUndefined();
  });
});

it('says what is chosen in a few words, however much it is', () => {
  expect(activitiesSaid([])).toBe('No activities');
  expect(activitiesSaid(['Soccer', 'Dance'])).toBe('Soccer, Dance');
  expect(activitiesSaid(['Soccer', 'Dance', 'Guitar', 'Art'])).toBe('Soccer, Dance and 2 more');
});
