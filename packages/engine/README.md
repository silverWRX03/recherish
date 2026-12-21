# packages/engine — deterministic clock

**Phase 1.** Pure TypeScript, no DOM.

- `seekTo(seconds)` → exact camera pose + node state for any `t`.
- Camera path math (custom MIT bezier/spring easing), chapter timing, beat snapping.
- Audio envelope math (fades, crossfades, ducking) shared by live Web Audio playback and the FFmpeg mixdown.

Same input + same `t` must always produce the same output. This is what makes live Auto-Flow and MP4 export match.
