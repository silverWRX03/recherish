/** What a test of the recorder needs of the page, put into the app's own window (`messages.spec.ts`). */
import { config } from 'zod';
import {
  messageFromFile,
  messagesFound,
  openMicrophoneSettings,
  recorder,
} from '../src/app/recorder.ts';
import { boxClosed, loadBox, saveBox, sound, speak, throwAway } from '../src/app/storage.ts';

// As in the app, where the page may not make code of text. A test may, but only as long as it speaks.
config({ jitless: true });

const talking = {
  recorder,
  me: {},
  messageFromFile,
  messagesFound,
  openMicrophoneSettings,
  boxClosed,
  loadBox,
  saveBox,
  sound: (id: string, name: string) => sound(id, { name }, false),
  speak,
  throwAway,
};

export type Talking = typeof talking;
Object.assign(window, { talking });
