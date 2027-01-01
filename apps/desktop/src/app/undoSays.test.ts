import { expect, it } from 'vitest';
import type { Step } from './store.ts';
import { undoSays } from './undoSays.ts';

const step = (label: string): Step => ({ label, redo: [], undo: [] });

it('takes back what was done since they began to watch, and says when it is a voice', () => {
  const before = step('Add photos');
  expect(undoSays(step('Leave out'), before, true)).toBe('Undo');
  for (const label of ['Add a voice', 'Change a voice', 'Remove a voice'])
    expect(undoSays(step(label), before, false)).toContain('voice');
  expect(undoSays(step('Leave out'), undefined, true)).toBe('Undo');
});

it('leaves alone what was done before, and a song that came in late', () => {
  const before = step('Add a voice');
  expect(undoSays(before, before, false)).toBeUndefined();
  expect(undoSays(undefined, undefined, false)).toBeUndefined();
  expect(undoSays(step('Add a song'), before, false)).toBeUndefined();
});
