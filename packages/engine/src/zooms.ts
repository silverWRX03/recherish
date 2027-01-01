/**
 * Zooming from one photo to the next: out until both have shrunk, across, and in again. Without it the camera only
 * slides from a photo to the one beside it, and where it cuts nothing moves at all: both look like slides
 * (Decided #60).
 */

/** So many times as much is seen halfway between two photos as while one is held. */
export const ZOOMS_OUT = 1.7;

/** Out and in again takes at least so long: any quicker, and it is a jolt each time. */
export const ZOOM_SEC = 1.8;
