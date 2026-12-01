/**
 * The card photo pressed last, kept in the browser for the product photo morph (mobile-perf
 * 2026-11-30). The product page's first photo is larger than the card's, so on a phone it is
 * rarely loaded when the morph lands on it, and the photo grew into an empty frame. The product
 * gallery shows the card's photo, already loaded and decoded, underneath its own until that arrives.
 *
 * Module state, so it lives only for client-side navigation: a fresh product page load never
 * has one, and the server never sets it (nothing calls `rememberPressedPhoto` there).
 */
let pressed: { slug: string; src: string } | null = null;

export function rememberPressedPhoto(slug: string, src: string): void {
  pressed = { slug, src };
}

/** The pressed card's photo address, when it belongs to this product. */
export function pressedPhotoFor(slug: string): string | null {
  return pressed?.slug === slug ? pressed.src : null;
}
