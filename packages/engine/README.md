# packages/engine — deterministic clock

**Phase 1.** Pure TypeScript, no DOM.

- `seekTo(seconds)` → exact camera pose + node state for any `t`.
- Camera path math (custom MIT bezier/spring easing), chapter timing, beat snapping.
- Rounds (`rounds.ts`): which moment of the story is shown when it plays over and over, worked out from
  `t` alone, with the quiet rest between the ending and the opening. For Keep playing, and later the
  long version of the TV video.
- Audio envelope math (fades, crossfades, ducking) shared by live Web Audio playback and the FFmpeg mixdown.

Same input + same `t` must always produce the same output. This is what makes live Auto-Flow and MP4 export match.
