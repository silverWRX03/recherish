# Decision log

Decisions already made come from `docs/recherish-antigravity-spec.json` and from planning sessions.
Open items are grouped by the phase they block. When one is settled, move it to **Decided** with a date
and a one-line reason (or write a full ADR as `NNNN-title.md` if the reasoning is long).

## Decided

| # | Decision | Instead of | Why |
|---|---|---|---|
| 1 | Virtualized DOM + CSS 3D spatial viewport | tldraw | tldraw needs a commercial license to remove its watermark |
| 2 | Virtualized DOM + CSS 3D | Konva / `<canvas>` | Inline `<video>` and crisp click-to-edit captions drift on canvas overlays |
| 3 | Custom bezier/spring math + Motion (MIT) | GSAP | GSAP's license is neither open source nor GPL-compatible |
| 4 | Rust `cpal` mic recording on desktop. *(Changed by #35: the page records, as plain sound.)* | Browser MediaRecorder | No codec drift across Windows machines or webview permission quirks |
| 5 | React + TypeScript + Vite | Angular | Lighter, better with 60 fps animation tooling |
| 6 | DOM + CSS 3D as the universal renderer | HTML-in-Canvas | Not supported in Safari/iOS or Firefox |
| 7 | Windows-first (Tauri v2 + WebView2) | macOS at launch | One FFmpeg sidecar, no notarization cost yet; core stays portable |
| 8 | Windows desktop only — no phone app, no phone-to-PC transfer (2026-12-20) | Mobile companion PWA with Wi-Fi sync | Never in the intended scope (added by an earlier AI draft); keeps v1 focused |
| 9 | License: GNU GPL v3, GPL-3.0-or-later (2026-12-20) | Apache-2.0 / MIT | Recherish and every derivative stay free and open; no closed-source copies. Also allows libx264 and aubio |
| 10 | Imported photos, videos and music are copied into the project folder (2026-12-20) | Pointing at original locations | The project is a self-contained box that survives moved or deleted folders and moves to another PC on a USB stick. *(Changed by #62: a box copies only what its keepsake shows.)* |
| 11 | Themes are a core feature: pre-made themes for every kind of moment (celebration, party, remembrance, ...), built so people can add their own later (2026-12-20) | One fixed look | Keepsakes range from joyful to grieving; one look can't fit both |
| 12 | Starter themes for now: Family Table, Celebration, Party, Golden Hour, Postcards, Remembrance; Late Night becomes the app's dark appearance (2026-12-20) | The spec's 5 "starter looks" | Covers the common occasions from party to memorial; can grow later (see TH3) |
| 13 | The app has one look of its own: a shoebox of old photos on the family table, making something for someone you love. Keepsake themes never change it (2026-12-20) | The app taking on each theme, or a generic editor look | The app should feel like the moment of making it; themes are for the room the keepsake is shown in. Brief: `docs/design/family-table.md` |
| 14 | Projects are called "boxes" on screen: "Boxes" in the top bar, "New box", "Open box" (2026-12-20) | "Projects" | Fits the shoebox on the family table; code and developer docs keep "project" (`project.json`) |
| 15 | A keepsake is a zooming presentation across one big canvas, not a slideshow, and can open or end with a reveal: a name made of photos, or the whole keepsake turning out to be the dot of an i (2026-12-20) | One photo after another | Zooming reads well on a TV, keeps every photo in its place, and the reveal gives the moment people remember. Brief: `docs/design/how-it-plays.md` |
| 16 | Home movies play inside the keepsake as equals to photos, with their own sound, from any old format a family has (2026-12-20) | Photos only, or short phone clips only | Old tapes and camcorder clips hold voices and moments no photo has |
| 17 | Each theme ships a few royalty-free songs, CC0 only (2026-12-20) | Families bringing their own music files | Most families stream music and own no files they can put in a video; a keepsake should have music on the first night (TH5). CC0 because a keepsake never shows credits (#18) |
| 18 | Recherish's name never appears in a keepsake: no credit, logo or link, not after the ending, not in the file's details (2026-12-20) | A quiet "Made with Recherish" line after the ending | The keepsake belongs to the family's moment, and Recherish never stands in its way. People who love it will ask, and friends will tell friends |
| 19 | The table is where you work; the keepsake is its own world. At the table a parent sorts photos by date into chapters, writes on their backs and adds movies and music. The keepsake is a separate canvas the theme lays out from that work (the name made of photos, chapters as places, photos set into the theme's world), and Watch plays the keepsake, not the table. Nobody lays out the keepsake by hand in v1 (2026-12-20) | Watch flying across the table where the photos were sorted | Sorting and showing pull different ways: piles by date suit the work, not the show. One place to work keeps the app simple, and the theme does the Prezi-style design. Plan: `docs/phases/phase-1b.md` |
| 20 | Celebration's first look (2026-12-21), from the look-check stills: black photo corners; chapter titles lettered straight onto the paper; a few handfuls of paper confetti lying on the page and a fresh throw falling as each chapter begins; photos with words on their back, and birthdays, shown about twice the size. Both looks built in plan order. A new box starts in the look its occasion suggests (TH3): Celebration for a graduation, birthday or anniversary (until Golden Hour exists), the Family Table for everything else. The look can be changed any time from the gear menu | Pasted paper labels for titles; white or gold corners; confetti on every print | The owner asked Claude to choose ("just go"). Lettering on the paper reads as made by hand and keeps the page open; black corners are the classic album. Any of it can change after the owner's feel check with real photos |
| 21 | Remembrance's first look (2026-12-21, milestone 1b.6): the hand-made paper as a quiet album, in soft, low light from one side, with the edges in warm shade; pale photo corners; the name and the years lettered above, and chapter titles lettered onto the paper in quieter ink; prints laid down neatly; no confetti; every hold 1.6 times the Family Table's and every flight 1.4 times. It always ends by settling back over the whole page, the name and the years, as the light slowly goes down, whatever the box's occasion. A memorial box now starts in Remembrance. Format 0 gained two optional fields for it, `world.light` and `motion.ending`, whose defaults leave the other looks as they were | Dark album pages with white ink; the wood in lamp light; drifting on into the open horizon | The brief asks for slow, soft, gentle light and a calm ending (AGENTS.md, O16). Dark pages would read as heavy, and the lamp-lit wood as too close to the Family Table; the same paper in a different light stays made by hand and reads as a different room. Drifting into empty space while the light goes down looked unfinished, and a parent who picks the quiet look picks its ending. Claude chose (the owner asked not to be asked about each design choice); any of it can change after the feel check |
| 22 | Home movies in Phase 1 (2026-12-21, milestone 1.8, settles V3 for Watch): a home movie is a print showing a still from it, marked "Movie"; picked up, it plays in place with its sound and stays face up. *(Changed by #35: it has a back now, and in Watch it plays first, and then turns over if there are words on it.)* In Watch the clock leads and the movie follows: `seekTo(t)` gives each movie's moment, a paused or held moment sets the movie exactly there, and while playing a drift of more than 0.06 s is caught up by playing 8% faster or slower, more than 0.35 s by a jump. When a movie due to play isn't ready, the clock holds its moment and carries on from it, never skipping. The part that plays, until a person picks one (V1), is the first 8 seconds from 1 second in (less on a short movie, the whole of a very short one), worked out afresh from the movie's length and never written into the box; a theme can set its length (`motion.moviePart`, Remembrance 12). The camera holds on a movie for its part, never less than on a photo. Every movie is in the story, picked out like a photo with words on its back. *(Changed by #30, built in 2.5e: about 24 play, 14 in the slow looks; the others are in the keepsake as stills. One the person picked or wrote on always plays.)* Only movies every browser plays are added for now (MP4, MOV and M4V with H.264 pictures and AAC sound, or none); the rest are turned away with "Some movies can't be played yet." A movie's date is its own record inside the file, then its name, then the file's date, kept as `dateSource: exif` so schema v1 is unchanged. The keepsake folder carries the whole movie, and its still | Video on its own clock; a part chosen and saved by the auto-builder; a timeline or part picker now | Invariant 1: the same `t` must always show the same thing, so the movie can only follow. A part worked out fresh can change with the look, and leaves `videoPart` meaning "a person chose this". Waiting, not skipping, keeps every family's voices whole. Other formats need Phase 2's working copies (V2), and trimming the folder's copy needs them too (V6). Claude chose the lengths and the catch-up (the owner asked not to be asked about each design choice); any of it can change after the feel check |
| 23 | A keepsake can be built around what they love (2026-12-21, Phase 1c): one line runs through the whole keepsake, drawn by the favorite (a rolling ball, a guitar pick), the camera follows it from memory to memory, and the last pull-back shows it has written their name. Each favorite moves on in its own way, and each part of a life can have its own, handing the line over between two letters. It is made of one engine, about ten ways of moving tuned by numbers, and a sheet of data per favorite, never a template per sport and never code in a sheet. Something not on the list gets a plain ribbon. Schema v1 gains two optional fields for it, `theme.favoriteId` and `chapters[].favoriteId`; boxes made before them open unchanged | Thousands of ready-made templates; stock clip-art; a layout people arrange themselves; bringing your own AI first | The owner watched the keepsake and said it wasn't production level, then watched the sample and approved it. Templates per sport would never be finished and would all look alike; sheets let one polished engine carry any favorite, and are what an AI helper can later fill in safely (Phase 5). The base comes first |
| 24 | Celebration has a line of its own (2026-12-21, milestone 1c.7): when nobody has chosen what they love, a roll of party streamer rolls out of a popper, writes the name and is tied in a bow to a bunch of balloons, over the same paper, with the same black photo corners and confetti as each part begins (Decided #20). It is a sheet in the favorites' format kept beside the look (`themes/celebration/line.json`), so it runs on the same engine, and the gear menu never offers it as something they love. A favorite takes its place, for the whole life or one part of it. The level rows remain only for a name made of photos. Confetti clears before the camera rests on a face. Like every keepsake drawn as a line it ends on the whole finished name, so a graduation in Celebration no longer drifts on into the open horizon; on the Family Table it still does | Making the level rows prettier; asking everyone to choose a favorite; using the pencil for everybody | The owner said the rows did not look production level. Most people will never open the gear menu, so what they get without choosing anything has to be as good as the rest. Claude chose the streamer (the owner asked not to be asked about each design choice); it can change after the feel check |
| 25 | Putting a real folder right (2026-12-21, milestone 1.9). What can be done with a print in the hand is a short row of words under it: "Turn over", "Rotate", "Leave out". A print left out lies in its own pile beside the story and is never deleted; leaving it out or putting it back moves nothing else. The lid can be written again, and only another birthday sorts the table afresh. A new occasion brings its own look unless another was chosen by hand. Throwing a box away is asked twice, with "Keep it" as the answer under the finger, and says plainly that the person's own files stay. Watch fills the screen and keeps it awake. The years stand under the name only on an anniversary, and on a memorial when the birthday is known | "Turn" beside "Turn over" (easily mistaken for each other); buttons on the back of the photo (a home movie has no back); a trash can; sorting the whole table again after every change; two years and a dash under a graduate's name | The owner said to go on without stopping. These are the things a parent meets in the first ten minutes with a real folder: screenshots, sideways scans, a misspelled name |
| 26 | They can look like themselves (2026-12-21, milestone 1c.9). Under "What they love" in the gear menu, "Make it theirs" shows who or what is drawn, on its own ground, beside two team colors for a sport (sixteen to press, or any other), a skin color wherever someone is drawn, and for a diver a one-piece or briefs (that choice was taken out again: Decided #28). Until something is chosen everyone stays the dark paper cut-out they were drawn as, so nobody is assumed to be any color. A sheet lists which of its colors are the team's and which are skin; one pure function repaints the whole sheet from that, and moves the line and the words lighter or darker when a team is the color of its own ground. Each sport keeps its own team colors; the skin color goes for all of them. Schema v1 gains one optional field for it, `theme.dress` | "One ink color, never a skin tone", the rule until now; one set of team colors for the whole box; a separate drawing for each choice; choosing an outfit from their photos by ourselves | The owner asked for team colors and skin color. A child should be able to see themselves in it, in the shirt they really wore. Lists of colors in a sheet mean every favorite after this gets it without new code. Claude chose the colors to press, the words and the suit choice; they can change after the feel check |
| 27 | Their hair and their figure (2026-12-21, milestone 1c.12). "Make it theirs" also has "Figure" (Female, Male), "Hair" (Short, Medium, Long, Up), a hair color and, as before, a skin color. It is one child whatever they play, so these are chosen once for all of it, under the sports. Another figure brings the hair that goes with it until that is chosen too, and any hair can go with either; what they wear follows the figure (Decided #28). Hair is drawn by the engine: a sheet only says where each head is, which way its crown points and how loose hair falls in that picture, so every length works in every sport, and it streams, swings and hangs with the pose. Under a hockey helmet only longer hair shows; a swimmer wears a cap. The two figures differ a little in the shoulders and waist and in the cut of what they wear, and no more than that: the one drawn may be a small child. Men's and women's gymnastics stay two sports, so there the sport decides | Hair drawn into every picture (four lengths of every step of every stride); choosing hair again for each sport; "Boy" and "Girl", which don't fit a parent, a coach or a grandmother; figures drawn as grown-ups | The owner asked for hair length, hair color and the sex of the avatar. Claude chose the words, the colors to press and what changes along with a figure; they can change after the feel check |
| 28 | What people wear is what their sport's rules say (2026-12-22, milestone 1c.13). A female diver or swimmer is always in a one-piece, and a male one is never in anything above the waist, so there is no suit to choose: it comes with the figure. A rulebook is read before anyone is drawn in a sport, and the test for diving holds it to this. `theme.dress.outfits` stays in schema v1, read but not used, so that a box made while there was a choice still opens | A "Suit" row in the menu that let any suit go with either figure; briefs with a top for her; asking the owner what is right when a rulebook says it | The owner: female divers aren't allowed anything but a one-piece. The US high school rules for swimming and diving say the same (NFHS 2024-25, rule 3-3-2: one piece for everyone, a male's not above the waist, a female's covering the chest). A family who lived that sport sees such a mistake at once |
| 29 | Phase 2, Recherish as a Windows app, is approved (2026-12-22), with everything marked "Proposed in phase-2.md" below, and reading iPhone photos and movies (HEVC) is part of it (O7): it costs nothing, and the patent question stays a gray area that is noted, not blocked on. Nothing is published until the owner says so: no release and no installer to download, only builds on this PC and on GitHub's machines | Waiting for the feel check with real photos first; leaving iPhone photos out | Asked "Do you approve building the Windows app, including reading iPhone photos and movies?", the owner answered: "just keep going and use your two agents as needed" |
| 30 | Phase 2.5, the story it finds by itself and the party, is approved (2026-12-22), with everything marked *Proposed* in `docs/phases/phase-2.5.md`, and yes to its three questions. (1) The lid of a memorial may ask, if the family likes, for the day they died, and the years are shown only when both dates are written (ST4). (2) When a box holds thousands of photos the keepsake shows about 240, and the rest stay on the table; whatever a person picked or wrote on is always in. (3) After this comes Phase 4 (sharing), and music and voices (Phase 3) after that. About 24 home movies play and the others are in the keepsake as stills, which changes "Every movie is in the story" in #22 | Showing every photo; guessing the last year of a memorial; music before sharing | The owner: "Phase 2.5 is approved, yes to all three owner questions." A family can use a first version sooner this way (O18) |
| 31 | Chosen while building Phase 2.5 (2026-12-22), each written under its milestone in `docs/phases/phase-2.5.md`. **Length:** at most 60 holds in a story, 42 in the slow looks, and at least 28 from 100 photos on; no part has over 45% of them. **Stacks:** at most two corners show; "Others" fans them out; another photo put on top takes along the words and the pick of the one before; one dragged out has its own moment and is never stacked again. **Sorting:** one print after another, picture side up, with "Later" to put one off. A part pressed counts over a date written, because it was said last. **Folders:** a year in a folder's name dates the undated photos in it, unless the files are from that year too. A box with no dates at all stays in the order of its files' names until half of its photos have one | Notes kept with the photo they were written on, even under a stack; a number of holds that grows with the photos; asking about each photo that looks like another | The owner asked not to be asked about each design choice. Any of it can change after the feel check with real photos: how alike two photos must be, and what counts as blurred, were only tried on made-up ones |
| 32 | Phase 4, sharing a keepsake, is approved (2026-12-22), with everything marked *Proposed* in `docs/phases/phase-4.md`: Save & Share with two cards, "TV video" and "Keepsake folder"; the video made in pieces, in a window nobody sees; a stick written, read back and ejected, never formatted. And saved keepsakes are free of our license (L1): an exception to the GPL lets a family share one on any terms, while the app stays GPL | Waiting for the TV test or for a laptop to measure on; licensing the player alone under MIT, which would also let anyone build a closed keepsake maker from it | Asked to approve the plan and the exception, the owner answered: "Phase 4 is approved, yes to the license" |
| 33 | Phase 3, music and voices, is approved (2026-12-23), with everything marked *Proposed* in `docs/phases/phase-3.md`, voices before music. A family may use a song file of its own, quietly: dropped on the table, copied into the box, played last (this widens #17). A message is heard in the story unless someone takes the tick away. No musician is paid yet: whole keepsakes are heard with the free songs first | Our songs only; a message that starts out private; paying for five songs now | Shown the plan with a recommended answer to each question, the owner answered: "Yes to all" |
| 34 | The three missing looks are approved (2026-12-23), as their samples show them and as `docs/phases/phase-looks.md` plans them: Golden Hour first, before the music is there, and a made-up map without place names for Postcards | Party first; waiting for the music; real map files | The owner: "Yes to all" |
| 35 | Phase 3 as it was built (2026-12-23). **The microphone is in the page**, not in Rust (changes #4): plain sound, written into the box as it comes. The app answers Edge's question itself, for its own page alone. Loudness is evened out; noise and echo are left in. **A home movie has a back** (changes #22): in Watch it plays first, then its message is heard with the picture still in sight, and only for written words does it turn over. **One list says what is heard, when and how loud**, and Watch, the folder and the video all follow it. **Each movie, message and song is measured once**, and one that is too quiet plays from a louder copy, 12 dB at most. **The beat is found once per song by a small script** and checked by ear, never in the app. Until songs are chosen, the menu has no "Music" | Rust `cpal`; taking the noise away; each player working out its own sound; aubio; finding the beat in the app | Tried and measured: the page records in the finished app, and taking noise away also took up to 45% of the weak syllables of a very soft voice (`docs/measurements/microphone.md`). What isn't recorded can't be brought back; hiss can still be taken out of a copy later. Three players working out the sound for themselves had already drifted apart |
| 36 | The three looks as they were built (2026-12-23). **Each occasion starts in its own look**: a graduation in Celebration, a birthday in Party, an anniversary in Golden Hour, a family trip in Postcards, a memorial in Remembrance, and a retirement or anything else on the Family Table. Boxes that are there already keep the look they have. **A favorite brings its own ground into every look**; the look gives the pace, the light, the way from photo to photo and the ending. **Party cuts on a steady beat of its own** until there are songs (3f), and its rounds go on out of the color of the last balloon. **In Golden Hour the shade of the leaves also falls on the photos on the wall**, and goes while one is held close. **The map in Postcards** has no names on it but the family's own words, and its stamps only say what the box knows | Celebration for a birthday and an anniversary too, as before; leaves kept off the photos altogether; a real map | Six looks are of use only if the right one comes by itself: nobody at the kitchen table goes looking in the gear menu for a look. The rest follows the samples the owner approved (Decided #34) |
| 37 | What somebody asks for comes on top of the 240 (2026-12-24, changes how #30 was built): a photo brought in by "Show longer", a note, a message or a movie's chosen scene moves nobody else, and nothing else changes when it is taken back. A stop of the camera therefore says when it is only there because somebody asked: one new optional field in schema v1, `asked`. A photo in the hand that isn't in the keepsake says so ("This one isn't in the story yet.") | Counting them among the 240, as before; working out afresh each time which stops were asked for | One photo brought in made 3 to 33 others leave, so a parent who mended one could lose another. Without the field a stop that was asked for looks like any other once the asking is taken back, and would stay |
| 38 | Two small answers (2026-12-24). **A box whose stick was given away can be removed**: when they have looked again in vain, the slip that says so has a "Remove" too, and asks once more ("Nothing in the box is deleted."). Only `shelf.json` changes. If the stick is ever plugged in again, the box is back by itself. It isn't offered while a change of theirs still waits for that box. **Save & Share says how much of a very full box is in its keepsake**, under its two cards: "Shows 240 of your 1,312 photos." A box that is all in it says nothing | Offering "Remove" at once, when the stick may only have to be plugged in; forgetting the stick's folder too, so that the box would not come back; a second question before a keepsake is made | Asked whether there should be such a button and such a line, the owner said yes to both. A box that can never be reached stood there for good, and nobody should find out at the party that a photo isn't in it |
| 39 | Three parts of the first-release plan are built now, and **the Microsoft Store is left out** until the owner has decided about it (2026-12-24). **"About"** in the gear menu: what the app is, its version, and "Licenses", the text of every license of the free code inside; it goes along beside the program too. The owner's letter comes into it when they have written it; nothing stands in for it. **When something goes wrong**, the app writes a small diary of faults for itself, without a single word of theirs, and "Save report" in Settings → Advanced puts it on the desktop. Nothing is ever sent. **"Getting your photos"**, on the empty table and in the gear menu. The version stands in one place, `Cargo.toml`. L2 is settled by `TRADEMARKS.md`; L3 for now by `CONTRIBUTING.md`: reports yes, code from others not yet | Building the whole plan, or waiting with all of it until the Store is decided; a notice that only names the packages; reports that send themselves | None of the three needs the Store, an account or money, and each is needed whichever way Recherish is given away. The owner had never agreed to a developer account, and the plan had read as if it were settled |
| 40 | **The Microsoft Store is the way in** (2026-12-24, later the same day; ends what #39 left open, and approves the rest of `phase-release.md`). The owner had thought an account still cost money; it no longer does for one person. Still theirs alone: opening the account, once the Store's kind of package has been shown to work; and the word "go", for the first families and for everybody. If it turns out to cost anything, or to show a name they don't want shown, they are asked first. Not answered yet: whether the first release may go out without music, whether it waits for iPhone photos, and where people may write to | A setup file, sealed for money or not sealed at all | It is free, and the only way without a warning on the first day |
| 41 | **Any song for any keepsake** (2026-12-25; changes "Music" in 3d). Our songs lie in one list, "Choose songs" in the gear menu, with a line on what each is like and "Listen". A press gives a song the next number, or takes it out; they play in that order, their own among ours ("Add song" on the list opens Windows' chooser, as nobody finds out by themselves that a song can be dropped on the table), and the last one ends the story. A look only suggests three, until somebody picks; "Suggested" brings them back, and "No music" is there too. What was picked is never second-guessed, also at a memorial. A story too short for all of them says so beside the ones it leaves out, instead of playing snatches. **A song nobody has listened to may be in the app, but not in a release**: a check before it names them and stops | Four words in the menu, each with three songs that belong together; moving songs up and down by hand; which song plays where; a test that turns every build red until somebody has listened | The owner: use all seven that were downloaded, no song is locked to a look, people choose. Pressing them in the order they should play is the least there is to learn. The songs have to be in the app to be tried with a real story, so the ear's check comes before anybody else gets them, not before that |
| 42 | **A voice over any part of the show** (2026-12-25, 3g in `phase-3.md`). In Watch somebody stops anywhere, presses "Add voice" and talks while the show goes on; the music, and a home movie's own sound, go down under them. It is kept as so many seconds after a photo came, and goes along with that photo. While they talk the show is silent | A time on the show's clock, which would be wrong as soon as a photo is added; a line of voices to drag about; the show at a whisper while they talk; headphones asked for | The owner asked for it. A message on a photo stops the show, and what somebody wants to say about a whole summer needs it to go on. What they talk about is a photo, so that is what the voice holds on to. A microphone beside a PC's speakers hears the music, and nobody gets it out again |
| 43 | **32 more things to love, and what a keepsake is made of** (2026-12-25, `phase-more-favorites.md`). Ten winds, five sports, strings, electric guitar, bass guitar, drums, singing, theatre, marching band, color guard, e-sports, robotics, debate, chess and farm; the baritone, the oboe, the bassoon, the bass guitar and the electric guitar are the owner's own additions. Every instrument is on the list under its own name, and the list gets a page in groups. "Made of" is Paper, Clay or Watercolor: first on three favorites, which the owner watches, and only then on all. Built before or beside the first release; neither waits for the other | One "Strings" that asks which one; chalk as a style; a chalk with drawings of its own; waiting for the release | The owner asked for it. Nobody looks for "Strings" who plays the cello. A trumpet and three styles were tried before the plan was shown: the trumpet needed no new code, clay and watercolor work over today's drawings, and chalk takes the color out of a jersey and out of skin |
| 44 | **Other words in the middle** (2026-12-25). On the lid, under the name, stands "In the middle": empty it is the name, else what is written there, such as "Class of 2026". The gear menu opens it as "Words in the middle". The box stays "For Jackson", and its parts "Before Jackson". The line writes up to 24 characters, with numbers and . , ! ? & ' -; anything longer, or with another sign, stands in large letters under the line, and the lid says so while they type. A look that doesn't letter the name, the family table, letters words that somebody chose | The words typed as the name, as until now: "Before Class of 2026"; a page of phrases to pick from; cutting off what is too long | The owner asked whether the name can be something else. A place of its own keeps the story about a person |
| 45 | **Real, one last thing a keepsake can be made of: its first step** (2026-12-26, `phase-real.md`). The fourth choice of "Made of": balls, instruments and grounds like the real thing, people as smooth figures without a face. Soccer, Trumpet and Dance play in it from the beginning to the end, in the app, in a saved folder and in a TV video; "Real" can be picked only for these three. The pictures are made here once, by a program of our own that follows the light, and put together on the family's PC, so no game engine runs while it plays. The setup file may grow by up to 60 MB. **After this step the plan stops until the owner has watched it and says yes a second time** | A game engine that runs along; pictures made by an AI; bought models; showing the owner stills only, or building all 53 before anybody has seen one move | The owner asked for it and said yes to the plan and to this step. Whether it looks real when the camera moves, and whether it is told apart from Paper on a phone, only something that plays can answer |
| 46 | **Real for all of them, and Clay that stands up** (2026-12-26). The owner watched the first step of Real and said "build the real": the other 50 follow, in the steps of `phase-real.md`. And everything in Clay is now modelled, not only the ground: each instrument, ball and figure is a solid of clay with its own light and shadow, without thumbprints, and about half as thick and lumpy as in an old stop-motion film, so that a trumpet is still a trumpet. It is worked out on the family's PC from today's drawings, so all 53 have it at once and nothing is added to the setup file | Clay as a flat drawing with soft edges, as before; a clay picture of every thing made here beforehand, twice as many pictures as Real alone; clay so thick that keys and strings run together | The owner: "i want the instruments, etc to look like clay not just the background", "more of a 3d look", "remove the thumbprints but i like the design", "just reduce the effect by 50% so instruments still look realistic" |
| 47 | **Words of their own at the start** (2026-12-26). On the lid, under "In the middle", stands "At the start": left empty, the keepsake opens with what the favorite says ("Eighteen years down the middle"), and shows that. Under it lie two to press: a plainer one ("Eighteen years") and one with a wink ("Eighteen years of holes in one"), written for each of the 53 favorites and the four looks that open with words. Anything else can be typed, up to 60 characters, and is set in one to three lines. One that was pressed is kept with its number open, so it still counts right next year, and goes with its favorite; typed words stay whatever they love. A memorial is offered no wink. The gear menu opens it as "Words at the start". Painted yard marks now stop short of these words | A setting from plain to cheesy; a long list of phrases; a wink nobody asked for | The owner: "the user should be able to customize the message at the beginning [...] Maybe they want it to be more cheesey or less" |
| 48 | **A style of its own for each thing they love** (2026-12-27, `phase-mixed.md`). The owner asked for softball in clay, dance in watercolor and gymnastics in paper in one keepsake, and said "yes build it". On "What they love", "Made of" becomes a row for each as soon as there is more than one. It goes with the activity, not with the part of the life; Real can be picked for whichever has it; a box from before stays as it is. Where anything isn't paper it stays day at the end everywhere, so that the last view has one light | A style for each part of the life, or for a single photo; one row of choices for all; night on the paper parts only | The owner: "for softball clay, dance watercolor, gymnastics paper. So one presentation could have a mixture of themes and activates" |
| 49 | **Photos move with any music** (2026-12-28, 3f in `phase-3.md`). The app finds the beat of every song by itself, ours and whatever a family adds, on their PC and without a button. A photo is held a little longer, never shorter, so that the next one comes on a beat, and a new part on the first of a bar; the picture nods softly with it in the lively looks, never at a memorial, over a voice or while a note is read. It is heard by a small trained model, "Beat This!" (4 MB, MIT, its numbers too: `crates/beats/model/README.md`). **Changes O8 and #35** ("not in the app"), and 3f waits for nobody any more | Our own finder of 2026-12-23, which was beside the beat in one song of five; the big model, ten times the size and no better; a model trained further on songs somebody owns: that isn't ours to pass on | The owner: "you have to be able to have photos move with any music", and "you may download and use it but you must benchmark it yourself and ensure it meets expectations". The numbers: `docs/measurements/beats.md` |
| 50 | **The camera never moves with the music** (2026-12-28). The nod on every beat (#49) and the rocking in time along the line (#23, `sway`) are gone from the engine, the looks and all 53 favorites; a test sees to it that they stay gone. The music says when a photo comes, and that is all it is for. Small things in the picture still keep time: a ball that waits hops, the drawings sway | A softer nod; only at the first beat of a bar; a switch for it | The owner, of the film: "scrap it all together, talk about making a person watching throw up from movement. I thought we were doing it for timing of the photos" |
| 51 | **Up close to a home movie while it plays** (2026-12-28). The music goes down, the movie begins, and the camera comes slowly nearer, over three seconds, until the moving picture takes up 94% of the screen; there it stands still. In the movie's last second and a half it goes back out, so that it is out when the music returns and only then goes on to the next photo. A story gets no longer by it. Not for a movie under 4 seconds, and an old, tiny one is made no more than three times its size (`packages/engine/src/closeUps.ts`) | Out and away to the next photo at once: a swing that turns the stomach; a second more for each movie to come out in: stories with many movies got longer than the eight minutes | The owner: "it would also be cool if music fades then we start playing the video and zoom in on it as it plays, then the music picks back up" |
| 52 | **Songs fade into each other, and the music goes and comes with the camera** (2026-12-28). A new song's first beat falls where the old one's next would have, and the old one fades away beneath it; after a last note the next comes in on a beat, once that note has rung. Where a home movie of four seconds or more is near, the songs change under it, and the next photo comes with the new one. For a movie the music sinks as the camera sets off and is whole again as it reaches the next photo, in a curve. Between two movies it only half comes back. **Changes "never two at once"** in `phase-3.md`; the numbers are in `packages/engine/src/songs.ts` and `sound.ts` | As it was: down in 0.8 seconds, a second of nothing between two songs; a filter that takes the high notes away as a song goes: the folder's page can't do that (hard part 2); hurrying a song so that two have the same pace: heard at once | The owner, of the film: "can you crossfade the music in and out better than that". By ear it is still theirs to judge |
| 53 | **As long as they like, with photos to find inside things** (2026-12-28, `docs/phases/phase-long-and-deep.md`). "How long, in minutes" stands under "Look & songs": 5, 8, 15, 30 or 45, starting at 8. The box remembers the minutes, and each look takes as many photos as fill them; with too few, the menu says how long it will be instead. A video never gets larger than an older stick can hold: the longest ones get a little less for each second, and nobody is asked. Photos also lie inside the drawings, small as a dot, in all 53 favorites; what is picked, written on or talked over never does. **Changes "5 to 8 minutes"** in #31: that is where it starts | A fixed number of photos for each length: up to 40% too short in quick looks and boxes without movies; a warning when a video is finished and too large: after hours of work, and a question nobody can answer; a slider: a choice between 44 and 45 minutes helps nobody | The owner: "Yes you should be able to set a length, and it may be even longer", and "I approve the timing limits on the app and the hidden photos, just make sure quality is production level" |
| 54 | **One photo of each moment, and no blurry one while there are clear ones** (2026-12-29, step 6 of `phase-long-and-deep.md`). Photos that are nearly the same are one stack on the table, as before. Action shots of one vault or kick look different, so they stay out on the table, but the story takes only one of them, the sharpest: photos no more than 3 seconds apart are one moment, and a moment lasts 10 seconds at most. What somebody picked, kept, wrote on or talked over is always shown, however many that are. A photo with less than half the sharpness usual around it waits until the clear ones are used up. Nothing is hidden, asked or added to the screen. Boxes that are told already keep the photos they have | Stacking action shots by their time: the best moment of a vault would lie under a worse one, and photos of different people taken in a row would too; asking the owner for real bursts to set it by; a screen for sorting bursts | The owner: "a lot of burst photos from parents will be sports, we need to find a balance", "make sure we do not choose blurry photos", and "our goal is to make it easier, remove friction and let parents live in the moment" |
| 55 | **Light and depth in the keepsake** (2026-12-29). What is behind a held photo goes out of focus as well as into the shade, and the shade is a pool of light: clear by the photo, deep at the edge of the picture. Prints are card with a lit edge and a real shadow, a birthday pile throws one shadow instead of twenty, and backs are paper. On the last view the light gathers on the name, which stands off a pale ground by a shadow and off a dark one by a glow of its own color. Night is a deep version of the ground's own color, so grass stays green and ice stays blue; the real style has an evening too, clay and watercolor stay in the day. Remembrance ends in lamp light instead of gray. Short notes are written larger, and no word is broken in two. | One even light from beginning to end; the same violet night over every ground | The owner: "make visuals look better right now they are at 8 out of 10". On a PC with a graphics card it costs nothing, up to 4K; without one, the busiest looks draw about a third fewer pictures a second while a photo is held |
| 56 | **A smooth zoom, a way to zoom without a wheel, and a report that says how smooth it was** (2026-12-29, `docs/measurements/smooth-zoom.md`). While the camera goes up to a home movie and back, nothing on the way is drawn anew: each thing is drawn once, at the size it is looked at, and only moved and enlarged. On the table "− Zoom +" stands at the bottom right, the keys + and - do the same, and two fingers zoom on a touchpad and on a touch screen; the page itself never grows. "Save report" in Settings → Advanced also says how the last five stories played: pictures a second by what the camera did, how each home movie got on, and what the PC is made of. Only numbers and words from lists of our own, looked up in Rust; nothing is sent | A separate button for performance; sending reports by itself; pausing the copying of movies while a story plays, which made no difference that could be measured | The owner, after 2,000 photos and movies (38 GB): "zooming in and out of videos is not smooth", "a way for me to export logs and or performance stats", "we need to have a way without a mouse 3rd wheel ... and pinch to zoom on laptops" |
| 57 | **People have joints, and move the way people move** (2026-12-30). Everybody drawn in a keepsake is one body of fifteen pieces, in each material as somebody would make it there: cut card held together by brass pins, clay pressed together at the joints and moved twelve times a second, single strokes of the brush, and for Real a wooden artist's figure with ball joints, dressed in cloth. A movement is a few poses and what is on the ground when: a foot or hand stays where it is put down, the body goes over it, and in the air it flies as something thrown does, about its own middle. A sheet says what somebody wears, what they hold, and which movements they string together; no two stretches of the line are the same. Who stands at the start is alive too: the drummer plays, and the line begins as the pitch leaves the hand. The horse is a body of its own with four legs, that canters, gallops, jumps its fence and halts. Where the line goes nearly straight up or down nobody lies along it: people hold up their backs, and the horse gallops on a slope of its own | Pictures that take turns, one pose at a time, turned about their middle: "a person shaped throwing star" | The owner: "the animation of the avatars is unacceptable, in earlier chats i said production quality", and "get creative ... paper people have rivet joints etc for all the themes, all the people, all the activities" |
| 58 | **All 37 little details, in stages** (2026-12-30, `docs/phases/phase-little-details.md`). Each thing shows how it was made by hand: Watercolor first, then Clay, Paper and Real, then what people leave behind, instruments, places, notes, the table and quiet sounds. A detail is found by whoever looks closely; the photos stay what everybody looks at, and the last stage may take out again what is too much. Photos and faces aren't touched: a date stamp or an old edge belongs to the paper round a photo. The small sounds can be switched off, and Remembrance has none | Only the 11 that show the most; all of it in one go | The owner: "on water color where is the brush strokes, its the little details, go over everything", and after the list, "Create a multi step plan to do them all in stages" |
| 59 | **Look it over, then like the real thing** (2026-12-31, `docs/phases/phase-look-over.md` and `docs/phases/phase-authentic.md`). While watching: "Back", "Pause" and "Next", "Leave out" and "Another" right there with "Undo", and "Shorten" for a video, all of them gone again while it plays. Then every one of the 53 favorites is held against rulebooks and makers' measures, and mended in all four materials | Stopping, finding the photo on the table and starting again; drawings that are only pretty | The owner: "we need a way to preview and move through back and forth, pause, reject a photo or video", and "they should all look like the real thing". They saw both plans in a few words and asked for them to be built |
| 60 | **Party zooms from photo to photo; no look of ours cuts** (2027-01-01, changes #36). The camera goes out of a photo until it and the next one have clearly shrunk, across, and in again, over about two seconds and on the beat. While a photo is held it comes slowly nearer and leaves again. Inside a thing with photos in it the camera stays there and only goes across. Each photo has a little less time, as it is also seen on the way; a story of 30 minutes has a moment for about 260 photos and movies instead of 315. A look's file can still say `cut`, and a keepsake saved before plays as it did | Gliding as the other looks do: from a photo to the one beside it the camera then hardly rises (to 99 % of the size), which looks like a slide pushed aside; a hard cut on the beat, as the sample had it: in a story of 29 minutes 266 of 315 changes were cuts | The owner, after watching 0.0.15: "we have completely lost the zoom in and out of pictures it is now looking like a power point" |
| 61 | **Reason, theme, activities: three levels on one page** (2027-01-01, `docs/phases/phase-reason-theme-activities.md`, changes #23, #36 and TH7). Like grower, farm and field: the reason, then the theme that suits it, then activities, each put into a stage of their life with its colors right there. A stage without an activity keeps the theme, in all six: Remembrance has a line of ink for it and Family Table one of kitchen string, used only beside an activity. A name with fewer letters than stages has a wide letter drawn by two of them, and a theme's evening falls on clay and watercolor too where a stage is the theme's. "Look" is called "Theme". The line at the table always says what is chosen | Each choice in a menu of its own, as before; one activity for the whole life first, and the stages behind another button | The owner: "I barely figured it out. Most people would just say, meh." With an activity picked, all six looks were the same field |
| 62 | **Photos stay where they are** (2027-01-01, `docs/phases/phase-photos-stay.md`, changes #10 and V6). A box copies only what its keepsake shows; the table shows the others from small copies, and a folder that was moved is added again | Copying everything, as before; hard links; pointing at every photo and copying none | 100 GB of photos must not take another 100 GB. The owner: "They aren't going to throw away those photos. So they could add them again" |

## Open — TV playback (start here)

Most guests will only ever see the TV version, so this is where a keepsake succeeds or fails.

**T1. The TV file recipe.** Proposal, to be confirmed by the test kit (T6):
- Video: H.264 via libx264, 1920×1080, 30 fps constant, 8-bit 4:2:0, progressive. Profile Main or High at Level 4.0 (the spec defaults to Main@4.0).
- Color: convert with the BT.709 matrix and tag the file BT.709, limited (TV) range. Without this, colors look washed out or slightly shifted on TVs.
  *Found making the test videos:* asking FFmpeg's encoder for these labels isn't enough; two of the three are dropped
  without a word. `setparams` at the end of the filters puts all of them in, as the working copies (2.5) already do.
- Audio: AAC-LC, 48 kHz, stereo, 192 kbps.
- Container: `.mp4` with the index at the front of the file (`+faststart`).
- Bitrate around 10 Mbps (about 75 MB per minute). Alternative to test: quality-based encoding with a
  ceiling of about 12 Mbps, which spends far less on calm photo stretches and more on home movies.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* test video 2's settings, one list in one place, so that the TV test's answers change numbers and not code. The TV test has the last word.

**T2. The USB stick.** Many TVs only read FAT32 reliably; exFAT and NTFS support varies by brand and age.
FAT32 caps each file at 4 GB. That limit depends on length, not on whether movies are included: the TV
video is re-made at a steady rate, so a minute of home movie costs about the same as a minute of photos
(about 75 MB at 10 Mbps), and the size of the original movie files doesn't matter. One FAT32 file holds
about 55 minutes; most keepsakes run 5 to 20. The limit bites for very long keepsakes, the "about an
hour" loop (T3), and any 4K version.
- Quality-based encoding (T1) could stretch one file toward 80 to 100 minutes.
- exFAT has no 4 GB limit, and sticks of 64 GB and up usually come formatted exFAT (Windows' own format
  window won't offer FAT32 above 32 GB). Older and cheaper TVs may not read it. The test kit tries both.
- Over the limit on FAT32: split at chapter turns into numbered files ("01 Emma - Part 1.mp4") that most
  TVs play in order.
- Recherish writes the stick itself: checks the format and free space, explains any problem in plain
  words, writes a short plain filename at the top level, reads the file back to check it, then ejects the
  stick and says "Safe to unplug". Formatting erases a stick, so if Recherish ever offers it, it needs a
  clear confirm.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* Recherish writes the stick, reads it back, and ejects it, as above. It never formats one, and splitting isn't needed: a
story is 5 to 8 minutes, and "About an hour" stops at the last whole round that fits.

**T3. Looping.** TVs differ: some repeat one file, some repeat a folder, some can't repeat at all.
Options: an ending that flows back into the opening, plus an optional "about an hour" export that
repeats the keepsake inside one file (staying under the FAT32 limit).
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* "About an hour" on the TV card, going round as "Keep playing" does (`roundAt`), from pieces already made. *Built in 4e (2026-12-23).*

**T4. Laptop + HDMI.** For a party, plugging the laptop into the TV and pressing Watch → Party Mode avoids
file formats entirely and keeps voices and flips. Worth presenting as an equal option next to the USB stick.

**T5. The back-of-photo moment belongs in the TV version.** The spec says the MP4 doesn't keep flips; that
should mean *interactive* flips. Notes marked for playback should appear as a scripted flip — the photo
turns over, the note shows, the voice plays, the music dips.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* nothing left to do. The video is drawn from the same story as Watch, where a note marked for it turns over.

**T6. TV test kit (proposed Phase 0).** Before any app code: about eight short test videos, each with
different settings and its own settings printed on screen. Two of them test the hardest content: a slow
pull-back over hundreds of tiny photos (R5), and an old tape capture (interlaced, 4:3, 25 fps) inside
the 30 fps video (V2). Each TV gets the same files on a FAT32 stick and an exFAT stick, plus a folder of
numbered parts to see whether it plays on to the next one. Put them on a USB stick and try them on every
TV available (your own, family members', older sets). Record results in `docs/tv-compatibility.md`.
This settles T1 and T2 with real data.
*The videos are made (2026-12-22):* eleven, and a folder of three parts, on a FAT32 stick from the owner
(`docs/phases/phase-0.md`). exFAT waits for a second stick. Answers: `docs/tv-compatibility.md`.

**T7. Smooth motion at 30 fps.** Fast camera pans judder on TVs at 30 fps. Lively themes should get their
energy from music-synced cuts, color, effects and zooms instead; the engine caps sideways camera speed
in every theme. Zooming is the main camera move (Decided #15).
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* 30 pictures a second, unless test video 4 is clearly better.

**T8. Time to make the TV video.** Long keepsakes with home movies take a while to make: at 10 frames a
second, a 20-minute keepsake (36,000 frames) takes an hour. Needs an honest time estimate before
starting, keeping the PC awake, picking up where it left off after an interruption, and leaving the PC
usable meanwhile. Early spike 2 (O11) gives the real speed.
*Measured 2026-12-22:* about as long as the keepsake plays, on a PC with a fast graphics card: 20 minutes would
take 20 to 25. An ordinary laptop is still to be measured (`docs/measurements/tv-video.md`).
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* timed on a few pictures from all over the story first, said in words, and made in pieces of about a minute, so
that a break costs one piece at most.
*Built 2026-12-22 (4c).* 240 photos said "About 6 minutes" when 6.3 were left; a busy PC or a short rest is rougher. A video is gone on with only for the very same story.

**T9. Try the TV first.** Save & Share can put a 20-second sample on the stick, so a family can check their
TV days before the party instead of in front of the guests.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* "Try 20 seconds", made of two pieces on purpose, so that a seam is tried on the TV too.

## Open — themes

**TH1. Three separate ideas.** The spec blends them; the schema should keep them apart.
- **Occasion** — what the keepsake is about (graduation, memorial, ...). Sets the chapter rules and suggests a theme.
- **Theme** — how the keepsake looks, moves and sounds. Can be changed any time.
- **App appearance** — the app's own look (Decided #13): the family table by day, the same table under a
  lamp at night. Light or dark is a per-person app setting, not part of the keepsake, so it doesn't belong
  in `project.json`.

**TH2. What a theme controls.** Proposal:
- Look: colors, fonts, table surface, print style (white border, instant photo, torn edge, borderless), shadows, photo finish
- Motion: how long photos hold, transition speed, camera style, how tightly cuts follow the music
- Effects: chosen from a built-in library (confetti, bokeh lights, light leaks, petals, snow, sunbeam dust) and tuned with settings and the theme's own images
- Words: title and chapter card styles, suggested wording
- Ending: open horizon, gentle settle, big finish, or a reveal (R1)
- Lettering: the font and style for a name made of photos (OFL fonts only)
- Music: a mood, and optionally a few bundled tracks (TH5)

**TH3. Starter set.** Accepted for now (Decided #12); each occasion suggests one, and any can be picked.

| Theme | Feel | Suggested for |
|---|---|---|
| Family Table | warm, everyday; the app's own table carried into the keepsake | default, retirement |
| Celebration | bright, confetti at chapter turns, upbeat | graduation, milestone birthday |
| Party | bold, music-synced, built to loop on a TV | open houses, birthday parties |
| Golden Hour | soft gold light, romantic, slower | anniversary |
| Postcards | travel-worn paper, stamps, maps | family trip |
| Remembrance | gentle light, long holds, quiet ending | memorial |

The spec planned 5 "starter looks" including Kitchen Table and Late Night; Kitchen Table is renamed Family
Table to match the app, and Late Night becomes the app's lamp-light appearance (TH1).

**TH4. Themes people add.** A theme is a folder (or one file to share) holding `theme.json` plus images,
fonts and optional music. See `themes/README.md`.
- **No code inside a theme, ever.** Safe to share, and guaranteed to look the same in Watch, the TV video and the keepsake.
- Added by dragging the file onto the app: no settings, no jargon.
- Checked against a versioned theme format; a broken theme is turned away with a plain message.
- Built-in themes use exactly the same format, so added themes are first-class.
- Exports carry their theme inside, so a keepsake never depends on what's installed.
- Every theme states its license: fonts SIL OFL; images and music CC0, because a keepsake never shows
  credits (#18). This applies to themes people add too.
- New kinds of effects arrive with app updates; themes pick and tune them.
- A place to share themes (a gallery, or a GitHub repo of themes) comes later.

**TH5. Music.** Decided (#17): each theme ships two or three royalty-free tracks, because most families
stream music, own no files, and streamed songs can't be put into a video. Rules:
- CC0 only. GPL lets anyone pass the app on, so "non-commercial" tracks don't fit, and CC BY would need a
  credit line in the keepsake, which never shows credits (#18).
- First candidates, with where each says it is CC0: [`docs/music.md`](../music.md) (2026-12-22, not listened to yet).
- Many "free music" libraries allow use in videos but forbid handing out the files themselves, which is
  what bundling them in an app does. Check each library's terms.
- Avoid tracks registered with YouTube's Content ID: videos using them can get claimed or muted online
  even though the music is free.
- Good CC0 music is scarcer than CC BY. Worth asking a musician to write a small set for Recherish and
  release it CC0.
- *Proposed (2026-12-21):* music arrives in Phase 3 with voices (no phase had it before); finding the songs
  starts alongside Phase 2, because it takes the longest.

**TH6. A theme per export.** Since the theme is separate from the layout, one project could save a Party
version for the TV at the open house and a gentler version as the keepsake for the graduate. Decide
whether Save & Share offers this.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* no question about it in Save & Share. Change the look, and save again.

**TH7. Where the theme picker lives.** Chosen at the start (the occasion suggests one), changed later from
the gear menu, and possibly in Save & Share (TH6). Never a new top-bar button (no chrome creep).

## Open — the app's look

The direction is decided (#13, `docs/design/family-table.md`); these details are proposals.

**A1. What you see while arranging.** Always the family table (Decided #13). Proposal: the prints on it
wear the chosen theme's print style (border, finish) so you get a feel for it; Watch shows the keepsake
in its own world (Decided #19). The alternative, the whole table turning into the theme while you work,
would make the app look different every time and lose the shoebox feel.

**A2. "Boxes" instead of "projects".** Decided (#14).

**A2b. Depth, light and motion (built 2026-12-20, owner asked for production polish).** The table is
no longer a flat picture. The camera leans back up to 34° when far, so the table recedes to a hazy far
edge, and straightens to look straight down at a single photo (`lensFor` in `packages/engine`, pure, so
Watch and export still agree to the pixel). The wood is painted in code as boards sawn from logs, with
a surface that the light rakes across (rings stand a hair proud, open pores, glued seams, varnish
shine), shown at six sizes plus close-up fibres so it holds up from the whole table down to one print.
Watch's camera never parks: it eases into each photo, rests for an instant, and leans away along the
next flight. By hand, the wheel glides and a flung table coasts. Rendering note: the wood and the
prints are two leaned layers, never one, or the browser draws wood over some prints.

**A3. "Who is it for?"** A new box asks one thing, written on its lid, and that name becomes the
keepsake's title. Allow two or more names ("Mom and Dad") to match the `subjects` change in O2.

## Open — the story (how the feeling moves)

**ST1. Every occasion has an arc, not just a mood.** A graduation is not only a party. Raising a child
from birth to 18 leaves a parent proud, happy, sad and scared all at once, and the keepsake should hold
all of it. The theme sets the look; the occasion sets how the feeling moves over time. Graduation,
proposal:
- The early years: light and playful, holding a little longer on small faces.
- The school years: building, the music picking up.
- A quieter stretch near the end: fewer and slower photos, softer music, room for a voice. The letting go.
- The open horizon: the camera drifts past the last photo into open space. What comes next, unwritten.
Even the Party theme keeps the quiet turn, just shorter.

**ST2. Moments that carry the feeling.** The auto-builder should know how to make these, and a parent
should be able to make them by hand:
- The flip-through: the same moment across the years (first day of school, every birthday, the height
  marks on the doorframe), played one after another so they grow up in seconds.
- Then and now: two prints side by side, years apart. A tiny hand holding a finger; the same hand on a
  steering wheel.
- Their little voice: a few seconds of a home movie from when they were small.
- The everyday, not just milestones: the car seat, the messy kitchen, the bad haircut.
- A last message: the parent's own voice on the back of the final photo. Short and plain is enough.

**ST3. Help for someone who has never done this.** No wizards and no tip pop-ups, so the help lives in
the work itself:
- The auto-builder's first version already has the arc (ST1) and a flip-through or two (ST2).
- The back of a blank photo shows a faint line, "What do you remember?", that disappears when you write.
- One optional line on the box lid, their birthday, lets the auto-builder find each year's birthday
  photos for a flip-through and name chapters by age ("Age 5").

**TH8. What they love.** Decided (#23, 2026-12-21). Plan: [`phase-1c.md`](../phases/phase-1c.md); playable
sample: [`one-line.html`](../design/concepts/one-line.html).
- The look says how it feels; the favorite says whose it is. One doesn't replace the other.
- Drawn by us. No stock clip-art, and no team, league or brand marks.
- Still open: the child's own jersey number. Which favorites come next is decided (#43).

**TH9. How it is made: clay, cut paper, chalk, watercolor.** The owner's idea (2026-12-21), for later and not
before: "if it is getting in the way of progress say, we can always do this work and stylization later". It
would be a third choice beside the look (how it feels) and the favorite (whose it is): what the whole thing is
made of. Recommendation: later, with its own plan and the owner's yes.
- Today's drawings are cut paper. Every style touches every drawing, so starting now would mean doing each
  one again for each style. Better once the favorites have settled and Phase 2 is under way.
- Build it as one layer over any sheet (edges, light, grain, how many pictures a second), never as sheets of
  its own. Clay, for one, is soft light, fingerprints and twelve pictures a second.
- Try two on three favorites first. If a style needs its own drawings to look right, it isn't a layer, and
  it goes back to the owner before any more is made.
- It must play as smoothly as today, and still follow `seekTo(t)`.
- *Tried on five drawings, 2026-12-25* ([picture](../design/concepts/more-favorites/styles.jpg)): clay and watercolor work as
  one layer; chalk doesn't, it takes the color out of a jersey and out of skin. Recommendation: build those two, leave
  chalk out. *Decided (#43):* three favorites in both, then the owner looks. They did, and on 2026-12-25 said yes to all 53.
- **Open:** one last style, realistic 3D, for balls, instruments and grounds, not for people (the owner, 2026-12-25). *Tried
  on pictures only* ([Soccer](../design/concepts/realistic-3d/soccer-in-four.jpg),
  [Trumpet](../design/concepts/realistic-3d/trumpet-in-four.jpg)). What it showed:
  - Grounds, balls and brass look nearly like photos, and people like small figures.
  - Soccer differs from Paper at a glance. A trumpet's whole name hardly does, only up close: its brass is drawn with shine already.
  - One picture took 14 to 27 seconds on a strong graphics card. A plain laptop can't do that while a keepsake opens, so the
    pictures would be made beforehand and come with the app, which makes it larger. A plan has to say how large, and what
    becomes of team colors, skin, hair, and everything that moves.
  - The owner then asked for that plan: [`phase-real.md`](../phases/phase-real.md), written 2026-12-26, waiting for their yes. For it a
    name was put together without following light, in half a second and without a graphics card, and looks nearly the same.

**ST4. The last year of a memorial.** The years under the name on a memorial run from the birthday to the
newest photo (Decided #25). The newest photo may be from years before they died, or from after, and a wrong
year at a memorial is worse than none. Recommendation: when the lid says Memorial, it also asks for the day
they died, if the family likes, and the years are shown only when both are written. This needs one new
optional field in the schema, so it waits for the next schema change.
*Decided 2026-12-22 (#30): yes.* The field is `meta.until`, added in 2.5a; the lid asks from 2.5b on.
*Built in 2.5b.* With only one of the two days written, no years are shown.

## Open — reveals (Decided #15)


**R1. Which reveals in v1.** Proposal: a name made of photos (opening or ending) and the dot of the i
(ending). Hearts, numbers and phrases come later.

*Decided (#44):* other words than a name, such as "Class of 2026", have a place of their own. The box is still for Jackson.

**R2. How a parent chooses.** One plain choice, never frame editing: the theme and occasion suggest a
reveal, and it can be changed or turned off from the gear menu or in Save & Share. Never a top-bar button.

**R3. Deep zoom.** The dot of the i can be a thousand times smaller than the word around it. Needs:
- Zoom interpolated on a log scale, so a long pull-back feels steady instead of rushing at one end.
- Positions computed relative to the camera, so precision doesn't break down at extreme zoom.
- Several thumbnail sizes, down to tiny tiles for the far view, and nothing drawn that's under a pixel.
- Crisp text and photos at both ends (early spike 4).

**R4. Filling the letters.** The auto-builder fills each letter's outline (from the theme's font) with
photos, seeded so it's the same every time. Chapters go to letters in reading order. Photos are cropped,
never tinted. Needs a rule for too few photos (first name only, or suggest the dot of the i).

**R6. The line that writes the name.** Decided (#23): the ending whenever a favorite is chosen. The lettering
is our own alphabet, one stroke per letter. Names it can't write are lettered over a line that runs on.

**R5. Reveals on a TV.** A pull-back over hundreds of tiny photos is the hardest picture to encode:
fine detail moving everywhere can shimmer or break into blocks at 10 Mbps. It's in the TV test kit (T6);
fixes might be a slower reveal, pre-softened tiles, or a higher bitrate for that stretch.

## Open — home movies (Decided #16)

**V1. Picking the part.** "Pick the part" on the print: one strip of frames with start and end handles,
no timeline. The auto-builder picks a short first part (length set by the theme). "Use another part"
makes a second print from the same movie. (The first part is built: Decided #22. The picker isn't.)
*Built 2026-12-23 (#35), milestone 3c:* on screen it says "Choose scene", with "Another scene" and "Sound off" beside the strip.
*Added 2026-12-24:* the first part ends where whoever talks stops for a moment, up to two seconds earlier or later, so that
no word is cut off. A scene somebody chose stays exactly as chosen.

**V2. Old and odd files.** The working copy must quietly handle:
- Tape captures (VHS, Hi8, MiniDV) that are interlaced: remove the combing lines.
- 4:3 and other shapes: shown as their own shape on the table, never stretched.
- 25 and 50 fps (European tapes) inside a 30 fps TV video, with as little judder as possible.
- iPhone HDR video: converted so it looks right on ordinary TVs, not washed out.
- Sideways phone video: turned the right way using its rotation tag.
- Variable frame rate phone video: made steady so sound stays in sync.
- Camcorder folders (AVCHD `.MTS`) and home-burned DVD folders (`VIDEO_TS`). Copy-protected store-bought
  discs are out of scope.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* working copies (H.264 and AAC, never above 1080p) only for movies
WebView2 can't play, made in the background by FFmpeg, covering every case above; movies keep their own
frame rate, and fitting 25 fps into the TV video stays with T6. *Built in 2.5 (2026-12-22)*, copying only the
part of each movie that plays: whole copies of old tapes would take hours and many gigabytes, and nobody
sees more than those seconds.

**V3. Movies and the clock.** A playing video runs on its own clock, which invariant 1 forbids on the
timeline. Proposal: in Watch, the engine's clock leads and videos follow it, nudged back if they drift;
the export never plays video, it takes exact frames by time.
*Built for Watch and the keepsake folder in 1.8 (Decided #22).* The export half, exact frames by time,
is still open with V4.

**V4. Exact frames in the TV video.** The spec seeks a WebView2 `<video>` for every frame, but browsers
don't always land on the exact frame. Alternative: FFmpeg decodes the chosen part and the exporter
places those frames. Test together with O11.
*Measured 2026-12-22:* browsers do miss, above all on phones' uneven movies; FFmpeg never did. Proposed for
Phase 4: FFmpeg first copies the part that plays, one full picture for each thirtieth of a second, and the page
steps through that copy (`docs/measurements/tv-video.md`).
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* as measured: FFmpeg's own copy first.

**V5. Movie sound.** A movie's own sound counts as a voice: music dips under it. Old tapes have hiss and
uneven volume; even out loudness gently and automatically, and never cut voices.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* waits for Phase 3, with the music, so that Watch and the video always sound the same.
*Built 2026-12-23 (#35):* one number for each movie, measured once. Nothing is done to the sound within it, and hiss stays.

**V6. Disk space.** With copy-in (Decided #10), a box with an hour of camcorder video can pass 10 GB.
Before copying, say how much space it needs in plain words; hard links (S1) help on the same drive.
The keepsake folder carries only the chosen parts. (Until Phase 2 can cut them, it carries whole movies:
Decided #22.)

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* before copying, add up the files and their working copies and
compare with the free room, keeping 2 GB spare; ask over 5 GB, stop before copying if they don't fit. The
keepsake folder carries each movie cut to its part (milestone 2.6).
*Changed 2027-01-01 (#62):* photos stay where they lie, so there is hardly anything left to ask about; only what the keepsake shows is copied.
*Built 2027-01-02:* of a movie that only lies beside the line, just its still. What lies where Windows clears up is copied at once, and a USB drive is asked about like a stick. 13,000 files: 377 MB instead of 15 GB (`docs/measurements/photos-stay.md`).
*Built in 2.6.* And photos in a keepsake folder leave behind what the camera wrote in them, above all where
they were taken: a keepsake is handed to guests, and that is often the family's home. For now JPEG only.

## Open — getting photos onto the PC

Recherish works from folders on the PC (Decided #8). Most family photos now live in Google Photos or
iCloud, so getting them into a folder is the first real hurdle.

**G1. No sign-ins in v1, but real help.** Recherish never signs in to Google or Apple. Instead, a short
"Getting your photos" help with picture-by-picture steps for Google Photos, iCloud and Facebook, plus
relatives (G7). Those websites change often, so the steps need an owner who keeps them current. Reached
from the empty table and the gear menu, never the top bar.

**G2. Drop the download as it comes.** Google Photos and iCloud.com hand out `.zip` files, and big
downloads can come in several. Add Photos takes zip files directly and unpacks them into the box, so
nobody needs to know how to unzip.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* stretch milestone 2.7. *Built in 2.7:* each photo goes
straight from the zip into the box; nothing is unpacked beside it.

**G3. Google Photos (the easier one).** Pick the person, make an album that adds that person's photos
automatically, then "Download all" from the album menu on the website: one zip. To check: that it works
for a people album, how big downloads split, and whether dates corrected in Google Photos survive.

*Built in 2.7 (2026-12-22).* An album's "Download all" holds only the photos. Google's full download (Takeout)
also says when each was taken, but not whether a person or Google's own guess said it, and that guess is
often the day of a scan or an upload. So Google's date sorts a photo only where it can't be a guess: it is
more than a day off from what the camera wrote, or it is from before 2000 for a photo with no date of its own;
and never when it is the day of the upload. Any other is only noted, and the photo waits in "Not sure when".
Photos that were in Google's bin are not added.

**G4. Apple (the harder one).** Picking a person (People & Pets) only works on the iPhone, iPad or Mac;
as far as we can find, iCloud.com still has no People album. So the steps cross two devices: on the
iPhone, open the person, select all, add to a new album; then on the PC, open that album on iCloud.com
(or in iCloud for Windows) and download it.
- Either download choice works: "Most Compatible" (ordinary photos and video) or "Highest Resolution"
  (HEIC/HEVC, handled by O7).
- Apple says Shared Albums on version 27 and later keep originals, but on older iPhones they shrink
  photos to 2048 pixels and video to 720p. The steps should use a regular album, not a shared one.
- iCloud for Windows' photo folder holds cloud-only placeholders (S4).

**G5. Live Photos.** iPhone Live Photos arrive as a photo plus a short movie with the same name. Pair them
instead of showing two prints; the print could come alive for a moment when the camera arrives. The theme
decides. It's real footage, never generated.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* until then, the photo goes on the table and its little movie is
left out, instead of two prints.

**G6. Duplicates.** Pulling from Google, iCloud and old folders brings the same photo two or three times.
Find look-alikes and quietly put the best copy on the table; the others stay in the box, set aside.
*Decided 2026-12-22 (#30), as proposed in phase-2.5.md:* they lie under the best one as a stack, one photo in the
story, and can be fanned out (2.5d).

**G7. Photos from relatives.** No new code needed: relatives drop photos into a shared Google Drive or
OneDrive folder, and on the PC it's just a folder to add from (cloud placeholders, S4, apply). The help
(G1) explains it.

## Open — license follow-ups

**L1. Exported keepsakes.** Every exported HTML keepsake contains Recherish's player code. Under plain GPL,
a family sharing their keepsake would technically be distributing GPL software (license notice, source
offer). Fix: a short written exception saying exported keepsakes, including the player inside them, may be
shared under any terms (like GCC's runtime exception), or license only `packages/keepsake` under MIT. As
copyright holder this is your call. Leaning: the exception. Decided #18 makes this more pressing: no
license notice may ever show on screen in a keepsake; any license text stays inside the player's files.
*Decided 2026-12-22 (#32): the exception.* Its words are in [`LICENSE-KEEPSAKES.md`](../../LICENSE-KEEPSAKES.md). The licenses of
the free code and fonts inside the page go along unseen (4a); today's page leaves them out.

**L2. The name.** GPL covers code, not names. Anyone may sell copies of GPL software, but a trademark policy
(forks must use a different name and logo) stops someone selling it *as Recherish*. Start with a short
`TRADEMARKS.md`; register the name later if it ever matters.
*Settled 2026-12-24 (#39):* [`TRADEMARKS.md`](../../TRADEMARKS.md).

**L3. Outside contributions.** If others contribute code, you can only relicense later (for example to sell
a separate commercial license) if contributors sign an agreement (CLA). A lighter sign-off (DCO) doesn't
give you that. Decide before accepting the first outside pull request.
*For now (2026-12-24, #39):* code from others isn't taken yet ([`CONTRIBUTING.md`](../../CONTRIBUTING.md)).

**L4. FFmpeg's source.** The repo is public, so anything published with FFmpeg inside it, even a test
installer, must come with the source of FFmpeg and every library built into it (GPLv3, section 6).
*Decided 2026-12-22 (#29), as proposed in phase-2.md:* build our own FFmpeg on GitHub from pinned, checked sources with
only the libraries Recherish needs (x264, zimg, dav1d), and publish it in the repo's Releases with those
sources and the build script beside it. Built 2026-12-22 (`ffmpeg/`); publishing waits for the owner's word.

## Open — blocks Phase 1

**O2. Schema cleanups before `schemaVersion: 1` is frozen.** Settled by `docs/phases/phase-1.md`
(approved 2026-12-20); the list below is kept for the reasoning.
- Voice-note visibility is stored three ways (`backOfPhoto.visibility`, `voiceovers[].includeInTvExport`, `voiceovers[].placement`). Pick one owner. Also decide: is "plays during live Auto-Flow" the same choice as "in the TV video", or two choices?
- Two-way links (`backOfPhoto.voiceoverId` ↔ `voiceovers[].attachedNodeId`) can disagree. Keep one direction.
- Camera stops are over-specified (`arriveAtSec` + `holdSec` + `transitionDurationSec` + `totalDurationSec`). Store durations, derive absolute times. Agents writing through MCP will otherwise create contradictions.
- `chapters[].dateRange` is a display string. Store `startDate` / `endDate`; format for display.
- `meta.subjectName` is singular; anniversaries have two people. Consider `subjects: string[]`.
- Define the world coordinate unit and origin.
- Auto-builder randomness (scatter) needs a stored seed so rebuilding is reproducible.
- Asset paths: with copy-in (Decided #10) `originalPath` is relative to the project folder; thumbnails and proxies may move to a cache (S2).
- Theme fields: store `occasion` and `themeId` (+ theme version) separately; drop `workspaceAtmosphere`, which is an app setting (TH1).
- Groups inside groups: each group has its own position and scale, so a chapter can sit inside a letter (R3).
- Home movie parts: start and end times on the print, several prints allowed from one movie file (V1).
- Reveal settings: kind (name, dot of the i, none), the word, opening or ending (R1).
- Story: an optional birthday for the person it's for; series (flip-throughs) and then-and-now pairs (ST2, ST3).

**O3. Monorepo tooling.** Settled by `phase-1.md`: npm workspaces instead of pnpm (nothing extra to install), Vitest, Playwright on the installed Edge, Biome. Proposal: pnpm workspaces + Cargo workspace; Vitest for unit tests; Playwright for browser tests (including a determinism test: render `seekTo(t)` twice at random `t`, compare pixels).

**O4. Where Motion is allowed.** Settled for Phase 1: not used at all; lift and flip are CSS transitions. Motion animations run on their own clock, which breaks `seekTo` purity. Proposal: everything on the playback timeline is computed by `packages/engine`; Motion is used only for editor micro-interactions (lift-on-drag, popovers, the flip in Explore).

**O5. Safari testing from a Windows PC.** For the HTML keepsake on Macs and iPads: Playwright WebKit as a proxy, plus spot checks on a real device.

## Open — blocks Phase 2

**O7. HEIC decoding path.** HEIC files sit on many PCs. Options: FFmpeg's HEIF support, libheif (LGPL), or Windows' own image codecs (which depend on installed Store extensions). HEVC patent licensing is a gray area for open-source distribution; note it, don't block on it.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* FFmpeg makes a full-size JPEG working copy, if a first test in
milestone 2.4 shows it puts iPhone tiled photos together whole, upright and in the right colors;
otherwise libheif (LGPL). The owner accepted the patent note.

**O8. Beat detection.** aubio (GPLv3) is now allowed, or write a small onset/tempo detector in Rust on PCM decoded by the FFmpeg sidecar. Pick whichever gives steadier results on real music.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* not in Phase 2. Families bring no music (Decided #17), so beats
are found once per bundled song when a theme is made. When music arrives: our own small finder in Rust
first, aubio as the fallback.
*Settled 2026-12-23 (#35):* not in the app at all. A small script finds the beats once per song (`docs/music.md`), and somebody checks them by ear. No aubio.
*Changed 2026-12-28 (#49):* in the app after all, for any song a family adds, by a small trained model in Rust (`crates/beats`).

**O9. Schema in Rust.** Proposal: generate JSON Schema from Zod, commit it, validate in Rust with a JSON Schema crate; CI fails if the generated file is stale.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* Rust checks every write against the committed JSON Schema
(`jsonschema` crate, MIT); the links between parts stay checked in TypeScript, which makes every change
in Phase 2, until Phase 5.

**O10. Where the auto-builder runs.** Proposal: TypeScript (`packages/autobuilder`) — pure, testable in the Phase 1 browser prototype with mock data, no Rust round-trip.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* TypeScript, as it already is.

## Open — keeping projects safe (blocks Phase 2)

**S1. Hard links (detail of Decided #10).** When source and project are on the same drive, an NTFS hard link
gives a real copy at no extra disk space; deleting the source doesn't remove it from the project. Caveat:
editing the source in place in another app would change the project's copy too. Default: plain copy, with
hard links as a space saver.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* plain copy only; hard links parked, because a photo editor saving
over the original would change the box too.

**S2. Precious vs. rebuildable files.** Precious: `project.json`, voice recordings, copied originals.
Rebuildable: thumbnails, video proxies, beat maps. Proposal: rebuildable files live in a local cache
(`%LOCALAPPDATA%\Recherish\cache\<projectId>`), not in the project folder, so they never get synced or
backed up and can be deleted to free space.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* as proposed: the box folder holds `project.json`, its backups and
the originals; everything else goes in the cache, which sits in the app's own data folder
(`%LOCALAPPDATA%\<the app's id>\cache`), because `%LOCALAPPDATA%\Recherish` is where the installer puts
the app.
*Built 2026-12-23 (#35):* a message is precious. It lies in the box as it was recorded; only the small copies made of it are in the cache.

**S3. Default project location.** On many Windows 11 PCs, Documents and Pictures are quietly backed up by
OneDrive. A project there means `project.json` syncing while it's being edited, and possible conflict
copies. Options: default to `%USERPROFILE%\Recherish`, or allow OneDrive with safe saves (S7).

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* `%USERPROFILE%\Recherish\<name>`, one folder per box, named from
the lid when made and never renamed. Another drive can be chosen in Settings → Advanced (milestone 2.1).

**S4. Cloud-only files.** In OneDrive-backed folders, many files are placeholders; reading them (even just
the date) downloads them. Adding a large folder could pull tens of GB. The importer must detect
placeholders before opening them and ask first, in plain words.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* read Windows' file attributes first (never downloads), then ask
once with the size; Google Drive for desktop checked in milestone 2.3.

**S7. Safe saves.** Write `project.json` to a temp file and rename it into place, so a crash or a sync
client never sees half a file. Keep a few rolling backups, since a parent can't repair a broken file by hand.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* as proposed, plus 20 rolling backups in the box's `backups`
folder, the newest good one opened if the file is damaged, and one window at a time.

**S8. Moving a project to another PC** (a sibling adding notes, a new laptop). With copy-in, the project
folder is self-contained: copy it to a USB stick and open it.

*Decided 2026-12-22 (#29), as proposed in phase-2.md:* dropping a box folder on the Boxes screen copies it in; a box
already there arrives as a second box, never overwritten.

## Open — blocks Phase 4

**O11. Capturing MP4 frames.** How frames come out of WebView2 (its capture API vs. bundling a headless Chromium, which is very large) and how fast. A 3-minute keepsake is 5,400 frames at 30 fps. Run a throughput spike early (during Phase 2).
*Measured 2026-12-22:* no second browser is needed. The page is drawn into a canvas in a window of the app's own
(25 to 30 pictures a second), with screenshots as the slower fallback (11 a second), so the canvas is never
required. Proposed for Phase 4, with what is still unknown, in `docs/measurements/tv-video.md`.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* the canvas, with screenshots as the fallback, checked against each other before every video.

**O12. Audio in the HTML keepsake under `file://`.** Browsers treat `file://` pages strictly: `fetch()` of local files fails in Chrome, and routing a `file://` media element through Web Audio may produce silence. iOS Safari ignores `element.volume`. Ducking in the keepsake may need a different approach than the desktop app. Spike it.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* nothing to solve until there is music. Moves to Phase 3.
*Measured 2026-12-23* (`docs/measurements/keepsake-sound.md`): plain players with their own volume work in Edge, Chrome and Firefox; Web Audio is silent in Edge and Chrome. Real Safari is still unknown. Proposed in the draft `phase-3.md`.
*Built 2026-12-23 (#35):* that way, in the folder and in Watch alike. Tested in Edge and Firefox. In a real Safari, on an iPhone or iPad above all, nobody has tried it: there a page may not be allowed to set the volume.

**O13. Autoplay.** Browsers block sound until the first tap, so the keepsake needs a "tap to open" moment (a design opportunity: lifting the lid of a photo box). Desktop Party Mode can allow autoplay through WebView2 settings.
*Built for the app in 2.5h: there sound needs no press. A keepsake folder in a browser still may.*

**O14. Relatives on iPads.** The iOS Files app doesn't run a multi-file local website well. Options: single-file HTML (media inlined, large), or positioning the keepsake as "open on a computer" and the MP4 for everything else.
*Decided 2026-12-22 (#32), as proposed in phase-4.md:* iPads and phones get the TV video; the folder's card says "computer".

## Open — getting it onto a parent's PC (blocks the first release)

**D1. The "Windows protected your PC" warning.** Windows SmartScreen shows a scary blue screen for new,
unsigned apps, and the way past it ("More info" → "Run anyway") is hidden. Many parents will stop right
there. Options to check (terms and prices change, so confirm before choosing):
- Publish through the Microsoft Store: Microsoft signs the app, and updates happen on their own. Check the Store's current terms for GPL apps and the bundled FFmpeg.
- Free code signing for open-source projects (for example SignPath Foundation).
- A paid signing certificate or Microsoft's own signing service.

**D2. Updates.** Updates must be quiet: never a pop-up while someone is working or watching (no nagging).
The Store does this itself; outside the Store, Tauri's updater with an update that waits for the next start.

**D3. One-click install.** One installer, no extra downloads to explain. WebView2 is already on Windows 11
and most Windows 10 PCs; the installer should handle the rest without questions.

## Open — how people find it

**W1. The keepsake is how people find Recherish.** There's no marketing plan, and there shouldn't need to
be. Every keepsake shown at a party is seen by dozens of people, and the ones who are moved ask "how did
you make that?" Nothing in the app is built for ads, tracking or social posting. It's built so that
moment lands. The family tells them, and friends tell friends.

**W2. No credit in the keepsake.** Decided (#18): Recherish's name never appears in a keepsake, not even
a quiet line after the ending. Word of mouth is the only way people hear about it.

**W3. A name people can find after hearing it once.** "Recherish", heard across a room, may be typed
recharish, re-cherish or recherrish. With no credit in the keepsake (#18), a friend saying the name is the
only way in, so it has to work spoken: point the common misspellings at the real site, and test it by
saying the name to five people and asking them to type it.

**W4. Nothing in the way.** Free, no account, a signed installer (D1), a first keepsake in under a minute,
and a TV video that plays (T9). A keepsake that fails at the party is the one story that spreads the
wrong way. Videos posted online keep their music because the bundled songs aren't claimed (TH5).

**W5. Personal, from the maker.** A short letter from the maker, in their own words, in the app (gear →
About) and on the website: why Recherish exists. The website is itself a keepsake, made with the
keepsake player, not a marketing page. Its photos are the maker's own, with the family's consent, or
license-clear.

**W6. Protect the name.** When something spreads, copies with ads or malware follow. A trademark policy
(L2), a signed installer (D1) and one official place to download it.

## Open — product

**O16. Memorial tone.** "Open horizon / stepping into what's next" lands differently at a memorial. Now handled by themes: the memorial occasion suggests Remembrance (TH3), with a gentle-settle ending by default. Built in 1b.6 (Decided #21): Remembrance always settles, and the light goes down.

**O17. Name/folder.** The local folder is `recharish`; the repo slug is `recherish`. Rename before the first push.

**O18. What is v0.1?** Define the smallest release a family could actually use (for example Phase 0 → 1 → 2 → 2.5 → 4, with notes but no voice), and push the MCP layer past it.
*Decided 2026-12-22 (#30):* after Phase 2.5 comes Phase 4 (sharing), then Phase 3 (music and voices).

## Parked (not now)

- Phone-to-PC transfer of any kind, including phones over USB and Google Takeout archive import (2026-12-20).
- Signing in to Google Photos or iCloud from inside Recherish. Google's photo picker needs a Google
  sign-in, a registered app and likely Google's review; Apple has no public iCloud Photos API for Windows.
  Revisit after v1 (2026-12-20).
- O1 (license choice), O6 (LGPL encoder workaround) and O15 (phone sync) are closed by Decided #8 and #9.

## Early spikes (small throwaway experiments)

1. TV test kit on real TVs (T6) — first
2. WebView2 frame-capture throughput at 1080p (O11). Found in Phase 1: `seekTo` gives the exact same
   camera and print state at the same `t` however you got there, but after the camera has been elsewhere
   the browser can redraw a photo a little less sharply for a moment. Frame capture must wait until every
   photo is drawn at full sharpness before it takes each frame. *Done 2026-12-22:*
   `docs/measurements/tv-video.md`.
3. `file://` audio + ducking in Chrome, Edge, Firefox, Safari (O12)
4. Text crispness when zoomed in: Chrome rasterizes `will-change: transform` layers at their starting scale, so captions can blur at high zoom. Test toggling `will-change` around camera moves.
5. 500 nodes with LOD swapping at 60 fps on a mid-range laptop
6. Deep zoom: a name made of 500 photos, zooming from the whole word to one face and back (1000× or
   more), smooth at 60 fps and crisp at both ends (R3)
7. Home movies and the clock: ten clips in a 3-minute Watch staying in step with `seekTo`, and exact
   frames in the export (V3, V4)
