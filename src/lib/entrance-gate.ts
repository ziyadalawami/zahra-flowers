/**
 * The page-opening gate (mobile-perf 2026-11-30, checked against the animate skill). On a fresh
 * page load the openings used to start at the first paint, while fonts, the opening photo and the
 * page's JavaScript were still arriving: on a mid-range phone a quarter of their frames dropped,
 * the words changed font halfway through rising, and the photo's slow settle zoomed its blurred
 * placeholder. This script, inline in the layout's <head>, holds them at their first frame until
 * what they show is ready:
 *
 * - `data-wait-fonts`: the opening words (`.hero-enter`) wait for the page's fonts, at most 0.7 s.
 * - `data-wait-photo`: the opening photo's settle (`.hero-photo-enter`) waits for the photo, at
 *   most 3 s.
 *
 * Only the start moves; the motion itself is unchanged (globals.css, "Page openings"). Without
 * JavaScript the attributes are never set, so everything plays at once as before. Pages opened by
 * a link inside the site load no new document, so this runs only on a fresh load; by then the
 * fonts are in place.
 */
export const FONT_WAIT_MS = 700;
export const PHOTO_WAIT_MS = 3000;

export const ENTRANCE_GATE_SCRIPT = `(function () {
  var root = document.documentElement;
  root.setAttribute("data-wait-fonts", "");
  root.setAttribute("data-wait-photo", "");
  function fontsReady() { root.removeAttribute("data-wait-fonts"); }
  function photoReady() { root.removeAttribute("data-wait-photo"); }
  setTimeout(fontsReady, ${FONT_WAIT_MS});
  setTimeout(photoReady, ${PHOTO_WAIT_MS});
  document.addEventListener("DOMContentLoaded", function () {
    // After the first layout the used fonts are loading, so fonts.ready waits for them.
    requestAnimationFrame(function () {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fontsReady, fontsReady);
      else fontsReady();
    });
    var photos = document.querySelectorAll(".hero-photo-enter");
    var left = photos.length;
    if (left === 0) return photoReady();
    function one() { left -= 1; if (left === 0) photoReady(); }
    for (var i = 0; i < photos.length; i += 1) {
      if (photos[i].complete) one();
      else {
        photos[i].addEventListener("load", one, { once: true });
        photos[i].addEventListener("error", one, { once: true });
      }
    }
  });
})();`;
