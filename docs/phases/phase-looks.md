# The other three looks — Party, Golden Hour, Postcards

**Status:** Approved on 2026-12-23 (Decided #34), as recommended: Golden Hour first, before the music is there, and a
made-up map for Postcards.
**What it's for:** six starter looks were decided (Decided #12); three are built. This plans the rest.
**Judge it from:** three samples that play by themselves and go round. Open each in a browser:
[`party.html`](../design/concepts/party.html), [`golden-hour.html`](../design/concepts/golden-hour.html),
[`postcards.html`](../design/concepts/postcards.html). They are samples, not app code. The photos are drawn
stand-ins, the names and words on their backs are made up, and there is no sound.

## What you'd see

| | Party | Golden Hour | Postcards |
|---|---|---|---|
| Made for | Open houses, birthdays; going round on a TV all evening | Anniversaries | Family trips |
| The world | Three huge sheets of bright paper, one color for each part, hard light | A plaster wall with the evening sun coming through a window and leaves moving in it | A road map folded and unfolded all summer, spread on a green blanket |
| What writes the name | A foil balloon that blows itself up: red, blue and gold, the color of each part | Two gold threads, one each. They meet and go on as one | A red marker line, drawn by a small car with a canoe on its roof |
| It opens with | Their age in gold foil numbers, then the words, on the beat | "Forty summers", as the light comes in | The folded map. It opens |
| A part begins | The title lands a line at a time and the photos pop in | The words come up slowly and the photos are pinned to the wall | The part's name is lettered on the map, and a stamp with the date comes down |
| From photo to photo | Zooms out and in again, on the beat (until 2027-01-01 it cut; Decided #60) | Slow glides | Glides across the map |
| Between parts | The balloon races on to the next color | The sun comes straight into the lens | The car drives on, writing |
| It ends with | The lights go down on the name, standing by itself: a mirror ball, the class year, and balloons falling, never in front of a face. The last one fills the picture and the next round begins out of its color | The sun goes, the wall turns plum, and the names glow. Then the two years | The whole map, the route spelling the place, and one big stamp |

In all three, photos and movies get the same places, sizes and care, a photo is held for three seconds or
more, and there are no fast sideways moves.

## What is there already, and what is new

A look stays data only (TH4): `theme.json`, and a `line.json` for the ground and the line when nobody has said
what they love. **The samples show that case.** If a favorite is picked, it brings its own ground and line, as
today: soccer in Party is still played on grass. What stays of the look then is its pace, its light, its way
from photo to photo and its ending.

| | Covered today | New |
|---|---|---|
| Party | Large titles, the lean of the lens, round balloons and rolling things as drawings, confetti, rounds with a rest between them | Ground in a color for each part; a line that is `foil`, in the color of each part; numbers made of it; a line that lets go of its way in, so that the name stands free; `cut` from photo to photo; photos that `pop`; lights going down for the ending; falling balloons that keep clear of the photos |
| Golden Hour | Slow holds and flights, `settle`, gold corners, large titles, years under the name, the names as one line | A `plaster` wall; `window` light that moves with the hour; a line of two `strands` that `meet`; light through the lens between parts; a second ground for dusk; a line that `glows` |
| Postcards | Paper, a thing that drives along the line, handwriting on backs, `dealt` photos | A `map` as ground; an opening that `unfolds`; titles lettered apart, on a bend; a date `stamp`; a postcard's back |

**How the new things are built.** Each is a choice in the format that any look can use, painted from a seed by
the engine, never code inside a look. Three of them serve more than one look: a second ground for the ending
(Party, Golden Hour), a color or place for each part (all three), and the line's material (all three).

**Rules that don't change:**
- `seekTo(t)` decides every frame, cuts, stamps and falling balloons included.
- The keepsake is still elements moved by the camera. Heavy things (foil, map, wall) are painted once, before it
  starts, and then only moved. Only the tip of the line is painted as it goes.
- The sideways speed cap (T7) holds, and nothing flashes: a cut is one change, never a flicker.
- `project.json` needs no change. The age, the years, the number of days and the dates come from what the box
  already knows. If it doesn't know them, that part is left out.

**Mended on the way:** the `&` in the app's one-line hand looked like an 8. The one drawn for the sample is in the
app now (PR #45), so every couple's keepsake has it already.

## Milestones

Each ends with something to play, and a pull request.

| # | Milestone | You'll see |
|---|---|---|
| L.0 | Look check | These samples. Done: approved as they are |
| L.1 | Shared ground | Celebration and Remembrance exactly as before, on an engine that can change the ground for the ending and give each part its own color or place |
| L.2 | Golden Hour | An anniversary box in it, start to finish |
| L.3 | Party | A graduation box in it, once and going round for an hour |
| L.4 | Postcards | A trip box in it |
| L.5 | All six side by side | One box in every look; each occasion suggests the right one; the keepsake folder and the TV video checked in all of them |

Any of L.2 to L.4 can be dropped or moved without touching the others.

## Not in this plan

- Music, and cuts that follow a song. That is Phase 3; until then Party keeps its own steady beat.
- Late Night, looks people make themselves, and arranging a keepsake by hand.
- Real maps, and finding where a photo was taken.
- New buttons. The look is still picked in the gear menu (TH7).

## Tests

- **Unit:** each new choice loads, and a wrong one is turned away in plain words; the same box, look and `t`
  give the same places; a movie and a photo get the same treatment; the older looks come out unchanged.
- **Browser:** a held moment is the same to the pixel; no jump between neighbouring frames except at a cut; the
  end of a round meets the start of the next; it plays from `file://`; 500 photos stay smooth.
- **By eye:** stills of all six looks together. If two could be mixed up, one of them changes.
- **Feel:** the owner, on the TV, from across the room.

## Questions for you

1. **Which first?** Recommended: Golden Hour. It needs the least that is new, and what it needs helps the
   other two. If a graduation open house comes first in real life, swap it with Party.
2. **Before or after music (Phase 3)?** Recommended: before. All three work without sound, and Party's cuts can
   take a song's beat once Phase 3 brings it.
3. **Is a made-up map all right for Postcards?** Recommended: yes. It has a coast, a forest and mountains but no
   place names, so it is nobody's real map, and the family's own words are lettered on it. A real one would need
   big map files and to know where each photo was taken.
