# The app's look: a shoebox on the family table

> Going through old photos in a shoebox on the family table, and making something for someone you love.

This is the app's own look and feel. It stays the same for every project, whatever theme the keepsake
uses. Themes (`themes/`) change how the finished keepsake looks, moves and sounds; they never change the
app. A Party keepsake and a Remembrance keepsake are both made at the same table.

## The scene

- **The table.** The main screen is the table top: worn wood, warm light from above. It fills nearly the
  whole window (at least 85%).
- **The box.** Each project is a box of photos. The first screen shows your boxes as real shoe boxes
  standing on the table, no two quite the same size or color, each with its name in marker on a strip
  of masking tape on the front, and one of its photos caught under the lid. Lifting the lid shows the
  photos inside; opening one picks up where you left off. A new box stands empty, its lid pushed back.
- **Tipping it out.** Adding photos tips them out onto the table in a loose pile, each print at a small
  tilt (from a stored seed, so the table looks the same every time it opens). From there you sort them
  into piles, which become chapters.
- **Real prints.** Photos look like prints: thin paper, a soft shadow, a white border on older ones.
  Picking one up lifts it slightly off the table. Home movies are prints that move (see
  `how-it-plays.md`).
- **The back of the photo.** Turning a print over shows its back, where notes are written and voices are
  left. This is the heart of the app.
- **For someone you love.** A new box asks one thing, written on its lid: who is it for? That name stays
  on the box and becomes the keepsake's title (it can be changed). One line, then straight to the table:
  not a wizard.
- **Late at night.** The dark appearance is the same table under a lamp: a warm pool of light, the room
  falling away at the edges. Not a generic dark mode.

## Words

The scene gives the app its words: box, table, pile, print, the back of the photo. Projects are called
**boxes** on screen (Decided #14): "Boxes" in the top bar, "New box", "Open box". "Add photos",
"Turn over", "Leave a message", "Who is it for?". In code and developer docs they stay "projects"
(`project.json`). Never "asset", "node", "canvas", "project file" or "media library" on the surface.

## Where the idea stops

- **Controls stay plain.** The top bar, buttons and menus are simple, warm and easy to read. No fake
  cardboard buttons, wood-grain menus, sticky notes or torn-paper panels. The idea lives in the table,
  the prints and the words, not in the chrome.
- **Real textures, used lightly.** Photographed or carefully made surfaces, never cartoons or clip-art.
- **The photos win.** The table is a backdrop: muted, nothing busy behind a face.
- **Light on the PC.** Textures are small, and the table stays smooth on a modest laptop.

## How it meets the keepsake themes

- The table is where you work, and the keepsake is its own world (Decided #19). Where a print sits on
  the table is for working: tidying the table never changes the keepsake. Moving a print to another
  pile does, because that moves it to another chapter.
- While arranging, you are always at the family table. Proposal (A1 in the decision log): the prints on
  it wear the chosen theme's print style (border, finish), so you get a feel for it, and Watch shows the
  keepsake in its own world.
- The default keepsake theme, **Family Table**, carries this same table into the keepsake, laid fresh
  for the story rather than as it was left after sorting.

## The test

Does it feel like sitting at the table with a shoebox of old photos, making something for someone you
love? If a screen feels like an editor, a dashboard or a form, it's wrong.
