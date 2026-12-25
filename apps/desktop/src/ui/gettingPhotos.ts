/**
 * Every word of "Getting your photos" (decision log, G1, G3, G4 and G7); GettingPhotos.tsx only lays them out.
 *
 * The websites change, and nobody sees it from here. Before each release:
 * 1. Go through the pages by hand, signed in, on a PC and on an iPhone. That has not been done yet: so far they
 *    were only read up on. `checked` says what with, and must never say more than was done.
 * 2. Read the help pages below again. What stands in “ ” is the name of a button there, letter by letter.
 * 3. Change `WHEN`.
 *
 * Google Photos
 *   support.google.com/photos/answer/6128849 (an album that gathers a person by itself; the faces are not
 *     offered in every country)
 *   support.google.com/photos/answer/6128838 (faces)
 *   support.google.com/photos/thread/410381665 and /thread/214829473 ("Download all" in an album, also for more
 *     than the 500 that can be picked by hand). Only the forum says it, the help pages don't.
 * iPhone
 *   support.apple.com/108795 (People & Pets), support.apple.com/guide/iphone/iphee7aff030 (into an album), and
 *     /iphc0fc668ab ("Select All", which it says of an album; that a person's photos have it too is a guess)
 *   support.apple.com/108782 (where iCloud Photos is turned on)
 *   support.apple.com/111762 (1,000 at a time, "Most Compatible"). It only knows Ctrl and a click for each photo;
 *     that Ctrl and A takes them all is from other people's guides.
 *   support.apple.com/120267 and /116944 (the cable); that the phone is found under "This PC" is from
 *     learn.microsoft.com/answers/questions/6016710
 * From relatives
 *   support.google.com/drive/answer/2375091 (a new folder), /answer/7166529 (sharing), /answer/2423534 (download)
 *   support.google.com/drive/thread/39709357 (nobody can add to a folder without a Google account)
 *   faq.whatsapp.com/453914586839706 (photos are made smaller)
 * On the day
 *   support.microsoft.com: "Pause updates in Windows", "Fix sound or audio problems in Windows"
 *
 * "Most Compatible", and what the relatives' page says about iPhones, are only there until Recherish opens the
 * iPhone's own kind of photo (phase-2.md, 2.4).
 */

import type { Drawing } from './photoDrawings.ts';

/** When the pages named above were last read. */
const WHEN = 'December 2026';

export interface Step {
  /** One sentence: what to do. */
  words: string;
  /** One more, quieter: why, or what to do if it isn't so. */
  more?: string;
  /** Lies beside this step, and beside the next one if that has none. */
  drawing?: Drawing;
}

export interface HelpPage {
  id: 'google' | 'iphone' | 'relatives' | 'day';
  /** On its pill. */
  name: string;
  /** What it comes down to, before the steps. */
  lead: string;
  /** Six at most. */
  steps: readonly Step[];
  /** For whoever it doesn't work for. */
  asides?: readonly string[];
  /** What the steps were checked against, and when. */
  checked?: string;
}

/** The same end every time: it comes as it comes, and nobody has to unpack anything. */
const ONTO_THE_TABLE: Step = {
  words:
    'Drop the download on the table just as it is, or press Add Photos and look in “Downloads”.',
};

/** Neither help page says when it does. It is true either way. */
const IN_PIECES = 'A big download may come in several pieces: drop them all here.';

export const PAGES: readonly HelpPage[] = [
  {
    id: 'google',
    name: 'Google Photos',
    lead: 'Google can gather one person’s photos in an album, and hand you the whole album.',
    steps: [
      {
        words: 'On this PC, go to photos.google.com and sign in.',
        drawing: 'photosOnScreen',
      },
      { words: 'Click “Albums” on the left, then “Create album”.' },
      {
        words: 'Click “Select people & pets”, pick the person, and click “Confirm”.',
        drawing: 'album',
      },
      { words: 'Give the album a name, and wait until the photos are in it.' },
      {
        words: 'Click the three dots at the top right, then “Download all”.',
        drawing: 'ontoTheTable',
      },
      ONTO_THE_TABLE,
    ],
    asides: [
      IN_PIECES,
      'If it shows you no faces, tick the photos yourself, then click “Add”, “Album” and “New album”.',
    ],
    checked: `From Google’s help pages and forum, ${WHEN}. Buttons move now and then.`,
  },
  {
    id: 'iphone',
    name: 'iPhone',
    lead: 'The phone finds the person, and iCloud brings the photos here. iCloud Photos has to be on: in Settings, under your name.',
    steps: [
      {
        words: 'On the iPhone, open Photos, then “Collections”, “People & Pets”, and the person.',
        drawing: 'phone',
      },
      {
        words:
          'Tap “Select” and “Select All”, then the three dots, and “Add To” a new album, not a shared one.',
      },
      {
        words: 'On this PC, go to icloud.com/photos, sign in as on the phone, and open that album.',
        drawing: 'phoneToPC',
      },
      {
        words:
          'Hold down the Ctrl key and press A to take them all, or keep it down and click the ones you want.',
      },
      {
        words:
          'Click the three dots, “More Download Options”, and the arrow beside “Most Compatible”.',
        drawing: 'ontoTheTable',
      },
      ONTO_THE_TABLE,
    ],
    asides: [
      'If there are more than 1,000 photos, put them in several albums.',
      'Without iCloud, a cable does it: plug the phone in, unlock it, tap “Trust”, and copy its photos from “This PC” into a folder to drop here.',
    ],
    checked: `From Apple’s and others’ help pages, ${WHEN}. Buttons move now and then.`,
  },
  {
    id: 'relatives',
    name: 'From relatives',
    lead: 'Everybody puts their photos in one folder on the internet, and you fetch them all at once.',
    steps: [
      {
        words: 'On this PC, go to drive.google.com, click “New”, and make a folder.',
        drawing: 'sharedFolder',
      },
      {
        words:
          'Click the folder with the right mouse button, then “Share”, and type in everyone’s e-mail address.',
      },
      {
        words: 'Choose “Editor”, so that they can put photos in, and click “Send”.',
        drawing: 'bigAndSmall',
      },
      {
        words: 'Ask for the photos themselves: WhatsApp and messages often make them smaller.',
      },
      {
        words:
          'When everybody is done, click the folder with the right mouse button, then “Download”.',
        drawing: 'ontoTheTable',
      },
      ONTO_THE_TABLE,
    ],
    asides: [
      IN_PIECES,
      'To put photos in, they need a Google account. Whoever has none can bring a USB stick. Photos from an iPhone may not open here yet.',
    ],
    checked: `From Google’s help pages and forum, ${WHEN}. Buttons move now and then.`,
  },
  {
    // Not "the party": it may be a memorial.
    id: 'day',
    name: 'On the day',
    lead: 'Press “Keep playing” in Watch, and it goes round all evening by itself. Four things are up to the laptop, so see to them first.',
    steps: [
      {
        words: 'Leave the laptop open.',
        more: 'With its lid closed it falls asleep, and the story stops.',
        drawing: 'laptopOpen',
      },
      {
        words: 'Plug it in.',
        more: 'A battery seldom lasts a whole evening.',
        drawing: 'plug',
      },
      {
        words: 'Let Windows finish its updates the day before.',
        more: 'You find them in its Settings, under “Windows Update”, and can pause them there until it is over.',
        drawing: 'dayBefore',
      },
      {
        words: 'Play a minute of it on the TV, and listen.',
        more: 'If the sound comes from the laptop, click the loudspeaker beside the clock, then the arrow beside the volume, and choose the TV.',
        drawing: 'tv',
      },
    ],
  },
];
