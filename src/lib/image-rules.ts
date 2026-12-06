// The house rule for every photo tile on the site.
//
//   Tiles show a REDUCED copy ("thumb"). The full image loads only when someone opens it.
//   The thumb must never look soft or blocky, so it is generous:
//     - 960 px wide: about twice the widest tile we draw, so it stays sharp on high-density screens
//     - JPEG quality 85
//     - never upscaled: a smaller original is kept at its own size
//   Hard floor: a thumb narrower than THUMB_MIN_WIDTH is refused unless the original itself is smaller.
//
// These numbers are used by scripts/make-thumbs.mjs (and later the upload pipeline). Change them in one place.
export const THUMB_WIDTH = 960
export const THUMB_MIN_WIDTH = 640
export const THUMB_QUALITY = 85
