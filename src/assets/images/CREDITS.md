# Image credits

Placeholder photos, to be replaced by the store's own photography. Every image follows
constitution Principle VII: people may appear, from hands to full bodies, but never facial
details, and there are no religious themes. Each was checked by eye before it was added.

## Hero, gallery, occasion, About and Contact photos (`hero/`, `gallery/`, `occasions/`, `about/`, `contact/`)

Photos generated with Google Gemini by the store owner (since 2026-11-20), cropped and resized by `npm run photos:prepare`
(originals in `design/photos-raw/`, brief: `design/photo-brief.md`). Each shows flowers or a
still life only, with no people or faces, and no readable brand names. The one exception is
`about/journey-arrange.jpg`: a florist's hands and sleeves from above, with no face.

| File | Source |
|------|--------|
| `hero/florist-studio.jpg`, `hero/florist-studio-phone.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02: a florist studio with a tinted window, wide and phone versions (home hero) |
| `public/images/og/zahra-{en,ar}.jpg` | The hero photo `hero/florist-studio.jpg` (same source) with the logo and the store's line, drawn by `npm run share:images` for link previews (2026-12-02) |
| `gallery/bicycle.jpg`, `gallery/garden-bench.jpg`, `gallery/kitchen.jpg`, `gallery/window-seat.jpg`, `gallery/picnic.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-04 (replacing the 2026-12-02 set): flowers in everyday life, outdoors and at home, in golden side light (home gallery) |
| `occasions/wedding.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/new-home.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/graduation.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/new-baby.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/get-well-soon.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/thank-you.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/sympathy.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `occasions/just-because.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02 (warm home still lifes, replacing the 2026-11-20 set), from the prompts in `design/photo-brief.md` |
| `about/intro.jpg`, `about/journey-source.jpg`, `about/journey-arrange.jpg`, `about/journey-fresh.jpg`, `about/journey-deliver.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-04 (replacing the 2026-11-25 set): one peach and butter-yellow bouquet from the table to the door, in golden side light (About page) |
| `contact/intro.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-04 (replacing the 2026-11-25 photo): a posy of sweet peas beside a sealed envelope on sage linen, in golden side light (Contact page) |

When a photo is replaced, replace its row with the new source (for AI-generated images: the
tool and the date).

## Product photos (`public/images/products/`)

The sample products' photos, made for the store with Google Gemini (image generation) by the store owner on
2026-11-19 and 2026-11-20 from the prompts in `design/photo-brief.md` (direction A: the product
floats in front of a warm beige backdrop, nobody holding it). They live under `public/` because
product rows in the database point at them by path. Each was checked by eye: no people, hands or
faces, no text or logos, and no religious themes (constitution Principle VII).

How they were prepared: `npm run photos:prepare` crops the 928 x 1152 originals to 4:5
(920 x 1150, not enlarged) and saves them as JPEG (quality 82, metadata removed), with no colour
grading. Photo 1 is the whole product from the front; photo 2 is the same product from directly
above (for the single stems, a close-up looking down into the bloom).

| Files |
|-------|
| `tulip-carnival-1.jpg`, `tulip-carnival-2.jpg` |
| `coral-garden-rose-1.jpg`, `coral-garden-rose-2.jpg` |
| `keepsake-flower-box-1.jpg`, `keepsake-flower-box-2.jpg` |
| `vintage-rose-garden-1.jpg`, `vintage-rose-garden-2.jpg` |
| `zebra-haworthia-pot-1.jpg`, `zebra-haworthia-pot-2.jpg` |
| `blush-rose-posy-1.jpg`, `blush-rose-posy-2.jpg` |
| `flame-tulip-1.jpg`, `flame-tulip-2.jpg` |
| `ranunculus-harvest-basket-1.jpg`, `ranunculus-harvest-basket-2.jpg` |
| `evergreen-desk-plant-1.jpg`, `evergreen-desk-plant-2.jpg` |
| `sunset-tulips-1.jpg`, `sunset-tulips-2.jpg` |
| `ranunculus-stems-1.jpg`, `ranunculus-stems-2.jpg` |
| `crimson-bloom-basket-1.jpg`, `crimson-bloom-basket-2.jpg` |
| `blooming-pincushion-cactus-1.jpg`, `blooming-pincushion-cactus-2.jpg` |

## Email logo mark (`public/email/logo-mark.png`)

Original store artwork: the `BloomMark` from `src/components/brand/botanical-marks.tsx`, drawn by
`npm run email:logo` (specs/014-order-emails research R6) for the email header. A line-drawn flower
only, with no text, people or faces.

## Google "G" mark (`public/images/brand/google-g.svg`)

Google's own logo, used unaltered on the "Log in / Sign up with Google" button as Google's
sign-in branding guidelines require (https://developers.google.com/identity/branding-guidelines,
specs/021-google-login research R15). It is Google's trademark, used under those guidelines, and is
not store artwork. It shows no people or faces.

When adding an image, add a row here with its source and license.
