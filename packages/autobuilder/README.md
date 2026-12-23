# packages/autobuilder — 1-click zero-AI builder

In the app since Phase 1. Pure TypeScript, deterministic: the same photos and seed give the same story.

- `build.ts`: parts by age when there is a birthday, by years when there isn't, and where each print lies
- `retell.ts`: the story told again from the piles as they lie: moods, dates, where the camera stops
- `moves.ts`: what a person changes by hand (one print, many or a whole pile to another pile, left out, back in, a turn, the lid)
- `room.ts`: where there is room for prints put into a pile, never on another one
- `whole.ts`: a part whose whole pile was moved away goes, card and all
- `same.ts`: which new part is which old one, so that nothing sorted by hand is lost when photos come in
- `piles.ts`: what they share. Photos with no date wait in "Not sure when", out of the story

Better parts for long lives, trips and first years, and better picks, are Phase 2.5
([`docs/phases/phase-2.5.md`](../../docs/phases/phase-2.5.md), a draft).

Goal: a warm, complete keepsake in under 60 seconds, with no AI configured.
