# Reason, theme, activities: one page instead of a hunt

**Status:** approved on 2027-01-01 (Decided #61). Steps 1 to 3 are built; step 4 gets a sample of its own first.
**Try it:** [`reason-theme-activities.html`](../design/concepts/reason-theme-activities.html), a sample to click through. Open it in a browser.

The owner's words: "I am not really sure what the looks are. It is not clear as a user, and adding activities for your kid's graduation is a
chore and not easy to understand. It seems the activities override the theme anyways." And what it should be: "a structure like grower, farm,
field. But in this case reason, then theme, then activities." "Set your activities, like what stage you want it to be in." "Once I pick an
activity, I should be able to pick the colors." "There might be a section of life where you don't want to put an activity. Then it should just
use the theme." "I barely figured it out, because I clicked around until I did. Most people would just say, meh."

## What was found

| They want to | Today |
|---|---|
| Know what a look is | A list of six names with tiny pictures, in the middle of the long menu under "Look & songs". Nothing says what it changes |
| See their theme | With Soccer picked, all six looks are the same green field ([picture](../design/concepts/reason-theme-activities/pictures/six-looks-with-soccer.jpg): rows 2 and 4). Only Party's and Golden Hour's endings can still be told apart |
| Put soccer where it belongs | Pick it for the whole life first, then find "Each part", then a list of 53 for each stage |
| Leave a stage without an activity | Not possible. "Each part" offers "Same" or another activity, never none |
| Pick the team's colors | Behind "Make it theirs", at the bottom of the page, and then each color behind a dot |
| Have school colors and, later, high school colors | Not possible: an activity has one pair of colors for the whole life |
| Have soccer and dance in the same years | Not possible: a stage holds one |

The good news is that the keepsake itself can already leave a stage to the theme. Tried with soccer in "School days", dance in "Growing up" and
nothing else: Party, Celebration and Golden Hour open in their own world, go through the field and the stage as places in it, come back, and end
as themselves ([picture](../design/concepts/reason-theme-activities/pictures/stages-left-to-the-theme.jpg), the first three rows). Remembrance, in
the fourth row, doesn't: it has no line of its own, so soccer takes every empty stage. The Family Table has none either.

## What we would build

**Three levels, each inside the one before: reason, theme, activities.**

1. **They are always in sight.** Where the box's name stands at the table, it says "For Emma | Graduation › Party › Soccer, Dance", and "Change"
   opens the page. No new button: the name and its "Change" are there today.
2. **One page with all three on it.** Not one question after another: everything can be seen and changed at any time.
   - **Reason:** the seven occasions of the lid.
   - **Theme:** six large pictures with a few words each. The one that suits the reason stands first and is chosen, until somebody picks another.
   - **Activities:** their life from left to right, a place for each stage. An empty one shows the theme, and stays the theme.
3. **Pick an activity where it belongs.** "+ Activity" in a stage, then the 53 with a box to type in. The one picked opens at once on a card of its own:
   its colors, when they did it (one press for each further stage), and what it is made of. How somebody drawn looks stands there too, where
   somebody is drawn.
4. **"Look" is called "Theme" everywhere.** "What they love", "Each part", "Make it theirs" and "Look" leave the menu. What is left there is
   called "Songs & more".

## Small steps

| Step | What | Done when |
|---|---|---|
| 1 | The page, the line at the table, and empty stages that keep the theme | Somebody who has never seen it puts soccer in its colors into one stage in under a minute, without help |
| 2 | Remembrance and the Family Table keep their empty stages too | In all six themes one sees which theme it is at the beginning, in every empty stage and at the end |
| 3 | Colors for each stage | Blue at school and maroon in high school, in one keepsake |
| 4 | Up to three activities in one stage | Soccer and dance in the same years, each with its own photos |

Steps 1 to 3 come as one try-out: a stage's own colors were a small piece more once the page was there. Step 4 comes after its sample.

Not proven yet: "without help, in under a minute" (step 1) can only be seen with somebody who has never used it.

## What has to be thought through

- **Boxes that are there already play exactly as before.** One activity for the whole life is shown as that activity in every stage.
- **A stage that comes later is empty.** When new photos make another stage, it has the theme, not the activity of its neighbour.
- **The page needs stages, and stages come from photos.** In a box without photos it shows reason and theme, and says "Add photos first" under activities.
- **Which photos belong to which activity (step 4)?** The app can't see what is in a photo and doesn't pretend to. Proposed: "Choose photos" on the
  activity's card, with the marking there is at the table. Until then a stage's photos are shared out in the order they were taken. This is the
  largest piece, and gets a sample of its own first.
- **Field lines, lettering and the torn edge between two places stay as they are.** A soccer field still has to look like one.

## Not in this plan

- New themes or activities, and themes people make themselves.
- Finding out by itself what somebody loved.
