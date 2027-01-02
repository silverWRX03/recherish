# Phase 1c — A keepsake built around what they love

**Status:** approved by the owner 2026-12-21, after watching the sample. Built and merged the same day (PR #7
and PR #8). The owner has since asked for Diving and men's gymnastics too.
**The sample:** [`docs/design/concepts/one-line.html`](../design/concepts/one-line.html). Open it in a
browser. One box in two styles, Soccer and Guitar, about a minute and a half each.
**Comes before:** 1.9 and Phase 2. It changes what people see first, so it is settled while everything still
runs in the browser.
**Runs in:** a plain browser, like Phase 1b.

## Why

The owner watched the keepsake on 2026-12-21 and said it does not look like a production-level, Prezi-style
presentation. They are right. The Celebration look had photos in level rows on a nearly empty page, every
stop framed the same way, no build and no payoff, and nothing on the page about this person.

What they asked for: it stays easy, but a person can pick what the show is built around, and the keepsake
has drawings and animations of their favorite sports, events and instruments. After the sample they added
two things: **each sport moves in its own way** from memory to memory, and **each part of a life can have its
own favorite**. The bar is polish.

## The idea

**One line runs through the whole keepsake, drawn by the thing they love. The camera follows it from memory
to memory. At the end it pulls back, and the line has written their name.**

| | Soccer | Guitar |
|---|---|---|
| Where it happens | A pitch, with stands around it | A wooden stage under warm lights |
| What draws the line | A rolling ball, laying chalk | A pick, pulling six strings off the neck |
| How it moves on | Struck: off fast, turf flying, skipping, rolling to rest | On the beat, the strings still ringing. *(The camera swayed with it until 2026-12-28, Decided #50)* |
| Drawings | Jersey, trophy, whistle, boot, X's and O's | Tape, microphone, headphones, notes |
| Photos look like | Player cards | Taped-up instant photos |
| The finish | The ball hits the net | The last chord rings |

## How this grows to every sport and hobby

We don't make thousands of templates. A keepsake is put together from four parts:

1. **One engine.** It writes any name, finds places for any photos, moves the camera and keeps time. It
   doesn't know what soccer is.
2. **About ten ways of moving**, built into the engine and tuned by numbers: rolls, bounces, glides, flies,
   strums, steps, and so on. Basketball and tennis both bounce; ballet and skating both glide.
3. **Favorites as fill-in sheets.** One file of data each: the ground, the thing that moves, the line it
   leaves, how it moves on, the drawings, the words, the finish. Never code (TH4).
4. **Their own details.** The name, the photos, the notes, the years; later a jersey number and colors.

So a new favorite is a new sheet, not a new template. **The test: Basketball is added as a sheet only. If it
needs any new code, the base isn't solid yet.** For something not on the list, a plain ribbon writes the name.

Later, in this order: we fill in more sheets; an AI helper drafts sheets for us to finish; then people bring
their own AI to fill one in (Phase 5). It is the same sheet and the same checker every time, so nothing here
has to be rebuilt for that.

## Moving from memory to memory

Every change of view belongs to the favorite that is drawing the line at that moment:

- **To the next part of the life:** the runner sets off in its own way (struck, strummed, bounced), draws the
  line, and the camera goes with it. The photos of that part drop into place as it arrives.
- **From photo to photo inside a part:** a short hop in the same spirit: a pass, a beat, a bounce.
- **The first and last moves** are the biggest: the kick-off, and the finish.

Energy comes from zooms, not fast sideways pans (T7's speed limit still holds), and every hold is still long
enough to know a face.

## A favorite for each part of a life

Dance when she was small, soccer all through school, a guitar at sixteen. Each part can have its own:

- The world has a stretch of ground for each. Where two meet, one page lies over the other with a torn edge.
- **The hand-off:** the ball rolls to rest at the edge, and the pick is lying there waiting. It takes the line
  on from that exact spot. Whatever was left behind stays there to be seen at the end.
- The hand-off always falls between two letters, so the finished name reads as one line in several hands: an
  E in chalk, an m in guitar strings. Since Decided #61 a name shorter than its stages has a wide letter drawn by two
  of them, such as an m between its humps.
- A part with nothing chosen uses the story's own favorite.
- Each favorite needs at least one letter to draw. A name shorter than its favorites ("Jo" with three) can't
  show them all, so the part with the fewest photos joins its neighbor.

## What the parent does

One place, in the gear menu (TH7), never on the top bar: **What do they love?** Pictures with names. Picking
one builds the whole keepsake around it. Below it, one plain row for each part of the life, for anyone who
wants a different one there. Nothing is placed by hand (Decided #19). Choosing nothing is fine: the look
works without it, exactly as before (Celebration has a line of its own since 1c.7).

Under it, **Make it theirs** (1c.9): the team's two colors for a sport, a skin color where someone is drawn, a
suit for a diver, with a small picture that shows each choice at once.

The box gains three optional entries: `theme.favoriteId`, `favoriteId` on a chapter, and `theme.dress` for how
they are dressed. Boxes made before them open unchanged.

## Rules

- Drawn by us, in one hand per style. No stock clip-art and no emoji.
- No team, league or brand names or logos. A jersey carries the child's own colors (1c.9), and
  can carry their number.
- The photos stay the hero. When the camera is on a photo, nothing moves over it, and faces are never drawn
  over. Photos never lie on the line, on each other's faces, or on a title.
- **Home movies are equals here too** (Decided #16). A movie gets one of the big places, the runner waits, and
  the movie plays where it lies with its own sound before the line goes on.
- Remembrance can use a favorite too, but quietly: a slow line, no confetti, no crowd.
- Everything follows `seekTo(t)`. Any moment can be shown on its own.

## Steps

| Step | What | Done when |
|---|---|---|
| 1c.0 | The owner watches the sample | Done 2026-12-21: "way better than before" |
| 1c.1 | A line that can write any name | Built 2026-12-21. Every letter and common accents are tested; about 15 names looked at. |
| 1c.2 | Photos find their own places around the name | Built 2026-12-21. No overlaps with 12, 60 and 240 photos, tall and wide, with home movies: tested |
| 1c.3 | The engine in the app, with Soccer and Guitar as sheets | Built 2026-12-21. Plays in Watch and from a keepsake folder, each moving in its own way: tested |
| 1c.4 | A favorite for each part, with hand-offs, and the "What they love" choice | Built 2026-12-21. One choice in the gear menu, one plain row for each part under it, and it can be undone. Since 1c.6 each one shows its own drawing above its name |
| 1c.5 | Basketball | Built 2026-12-21, but not as a sheet only: leaving the ground, the hoop, and photos that drop and bounce were added to the engine first, as choices any sheet can use. "Just their name" (a pencil) came along as the one for everyone else. The real test is the next favorite |
| 1c.6 | More favorites, up to about twelve: baseball, football, dance, piano, swimming, gymnastics, art, running, horses | Built 2026-12-21: all nine, so there are thirteen with Soccer, Basketball, Guitar and Just their name. Each is a sheet; the engine gained choices any sheet can use (broken lines, clay and water, a long ball, twirling, tumbling, steps, a drawn finish, petals). Every opening, middle, ending and hand-off was looked at |
| 1c.7 | Celebration raised to the same level | Built 2026-12-21 (Decided #24): with no favorite, a roll of party streamer comes out of a popper, writes the name and ends as a bow on a bunch of balloons. Looked at side by side with the pencil and the art brush. The owner's eye is still the real test |
| 1c.8 | Four more the owner asked for: diving, men's gymnastics, volleyball, hockey | Built 2026-12-21, so there are seventeen. Men's gymnastics is its own favorite (swings and handstands along parallel bars, and a dismount), because the men's and women's sports are different; the one before it is now called Women's gymnastics, on the beam, without the still rings and the ribbon, which didn't belong to it. The runner was drawn again. The engine gained somersaults, swinging about the hands, a line that stops short of the finish, and things that only happen on landing |
| 1c.9 | Team colors, skin color, and a diver's suit | Built 2026-12-21 (Decided #26): "Make it theirs" in the gear menu, for all eleven sports and for everyone who is drawn. It can be undone, and it is in the saved keepsake: tested. Six sports were looked at from start to finish in other colors; hard teams (all black, all white, the color of the grass) are tested for being seen |
| 1c.10 | Four more the owner asked for: track, golf, tennis, wrestling | Built 2026-12-21, so there are twenty-one. Track is hurdles in a lane, and Running moved to a trail in the park so the two are different. The engine gained leaping over things on the line, and hops that are mostly on the ground |
| 1c.11 | Polish, after the owner's "need some more polish to be a 10 out of ten" | Built 2026-12-21. Every opening was looked at and most were changed: people are seen from head to foot (tested), stand on something real, and the first words are bigger. While a photo is up close, the rest dims. Once in each part, between two photos, the runner goes by close to the camera; never over a photo at rest, and never in Remembrance (tested). The crowd looks less like a pattern. Each sport's team colors are under its own name in the menu. The owner's eye is still the real test, above all for the going by: for about half a second it passes in front of photos that are on the move |
| 1c.12 | Their hair, its color, and a female or male figure (Decided #27) | Built 2026-12-21. Hair is drawn by the engine on any head a sheet points out, in four lengths, and goes with the pose. Seven sports have both figures; men's and women's gymnastics are each one already |
| 1c.13 | Suits by the rules of the sport (Decided #28) | Built 2026-12-22, after the owner saw a female diver offered briefs. The suit goes with the figure and is no longer a choice; the rules for diving and swimming were read, and everyone else drawn was looked at again |

## The hard parts

1. **Any name, in one stroke.** Ordinary fonts are outlines and can't be used, so we draw our own alphabet:
   one stroke per letter, every turn wide enough for a ball to roll through. Dots, crossbars and accents are
   added as the line goes by, as a hand does. Names it can't write (some alphabets, very long ones) are
   lettered instead, over a line that simply runs on.
2. **Real photos.** The sample's places were chosen by hand for 18 pictures. The app has to do it for any box.
3. **Smooth on an ordinary PC.** Not tried on a plain laptop yet; it has to be. Measured here on 2026-12-21,
   with a fast graphics card and the built player at 1920 by 1080, slowing only the processor: at half speed
   the finish, the heaviest moment, runs at 81 to 84 frames a second (60 photos with Guitar, 240 with
   Soccer). At a quarter speed the start runs at 73 and the finish at 23 to 38, which would show. What costs
   the most there is the number of layers in view, sorted again whenever anything is repainted (dust,
   confetti). If a laptop struggles, draw settled photos of the last view together as one layer first.
   With the favorites of 1c.6 and Celebration's own line, at half speed with 60 photos: the finish runs at
   139 to 202 frames a second, and a part beginning, confetti and all, at 249.
   What made the difference so far: many small layers instead of one huge one, big surfaces built small and
   enlarged, far-off photos built small, and nothing repainted unless it changed.
4. **On a TV.** The long pull-back over grass is hard to encode (R5). It joins the TV test kit.
5. **Sound.** The strums, kicks and the net wait for music in Phase 3; the beat each favorite keeps is
   already in its sheet, so the two can meet there.
