# packages/table — spatial viewport

**Phase 1.** React components for the Virtualized DOM + CSS 3D tabletop.

- World/camera transform (impress.js-style), print cards with organic scatter (−4°…+4°)
- Lift-on-drag, 3D flip (`rotateY(180deg)`) to the back of the photo
- Virtualization, LOD thumbnail swapping, off-screen `<video>` unloading

Rendering only reads state produced by `packages/engine`. Shared by the desktop app and the HTML keepsake.
