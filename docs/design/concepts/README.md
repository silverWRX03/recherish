# Look samples

Playable pictures of where the keepsake could go. Not app code, and nothing in the app uses them. Open one in
a browser: it plays by itself, needs no internet, and makes no sound.

- [`one-line.html`](one-line.html): one box in two styles, Soccer and Guitar (2026-12-21). The plan it belongs
  to: [`docs/phases/phase-1c.md`](../../phases/phase-1c.md).
  How each one ends: [soccer](one-line-soccer.jpg), [guitar](one-line-guitar.jpg).
- The three looks that aren't built yet (2026-12-23). The draft plan they belong to:
  [`docs/phases/phase-looks.md`](../../phases/phase-looks.md). Each goes round by itself. Stills of them are in
  [`../look-check/`](../look-check/README.md).
  - [`party.html`](party.html): a graduation open house, 62 seconds.
  - [`golden-hour.html`](golden-hour.html): forty years married, 75 seconds.
  - [`postcards.html`](postcards.html): eleven days on the road, 72 seconds.
- Two try-outs for [`docs/phases/phase-more-favorites.md`](../../phases/phase-more-favorites.md) (2026-12-25), as pictures:
  [a name written by a trumpet](more-favorites/trumpet.jpg), and [five drawings in paper, clay, chalk and
  watercolor](more-favorites/styles.jpg), drawn by [`styles.mjs`](more-favorites/styles.mjs).
- A try-out for one last style, realistic 3D (2026-12-25), as pictures: [Soccer](realistic-3d/soccer-in-four.jpg) and
  [Trumpet](realistic-3d/trumpet-in-four.jpg) whole, beside the three styles there are, and close up
  [a ball](realistic-3d/ball.jpg), [a trumpet](realistic-3d/trumpet.jpg) and [a dancer](realistic-3d/dancer.jpg). And [a name](realistic-3d/name-two-ways.jpg) put together in half a second (below), beside the same with every ray of light followed (above). The plan: [`phase-real.md`](../../phases/phase-real.md).

- [`reason-theme-activities.html`](reason-theme-activities.html): not a keepsake but a page of the app, to click through (2027-01-01). The plan it
  belongs to: [`phase-reason-theme-activities.md`](../../phases/phase-reason-theme-activities.md). Made by
  `node docs/design/concepts/reason-theme-activities/build.ts`.

The photos are stand-ins drawn in code; nobody real. The names, and the words on the backs, are made up. The
map in Postcards is made up too. The fonts inside the pages (Plus Jakarta Sans, Fraunces, Newsreader, Caveat)
are under the SIL Open Font License.

To change `one-line.html`, edit the files in `one-line/`, then:

```powershell
python docs/design/concepts/one-line/build.py
```

To change the other three, edit the files in `three-looks/`, then:

```powershell
python docs/design/concepts/three-looks/build.py
```

In those three, `#t=12` after the address holds the moment at 12 seconds. `names.json` holds the names as the
app's own one-line hand writes them, with an `&` drawn anew.
