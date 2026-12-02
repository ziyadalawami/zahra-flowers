# Image credits

Placeholder photos, to be replaced by the store's own photography. Every image follows
constitution Principle VII: people may appear, from hands to full bodies, but never facial
details, and there are no religious themes. Each was checked by eye before it was added.

## Hero, gallery, occasion, About and Contact photos (`hero/`, `gallery/`, `occasions/`, `about/`, `contact/`)

Real-life photos (design polish 2026-11-19), cropped and resized by `npm run photos:prepare`
(originals in `design/photos-raw/`, brief: `design/photo-brief.md`). Each shows flowers or a
still life only, with no people, hands or faces, and no readable brand names.

| File | Source |
|------|--------|
| `hero/florist-studio.jpg`, `hero/florist-studio-phone.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-12-02: a florist studio with a tinted window, wide and phone versions (home hero) |
| `hero/studio-morning.jpg` | Flower market buckets, Alisa Anton, CC0 1.0, https://commons.wikimedia.org/wiki/File:Flower_market_buckets_(Unsplash).jpg (its wrapping paper shows a wholesaler's printed name). Used only for the link-preview images below since 2026-12-02 |
| `public/images/og/zahra-{en,ar}.jpg` | Part of `hero/studio-morning.jpg` (same photo and licence, clear of the printed name) beside the logo, drawn by `npm run share:images` for link previews |
| `gallery/market-stall.jpg` | Mother's Day flower sale (Unsplash), Erol Ahmed, CC0 1.0, https://commons.wikimedia.org/wiki/File:Mother%27s_Day_flower_sale_(Unsplash).jpg |
| `gallery/rose-basket.jpg` | Roman Kraft 2016 (Unsplash), Roman Kraft, CC0 1.0, https://commons.wikimedia.org/wiki/File:Roman_Kraft_2016_(Unsplash).jpg |
| `gallery/chalkboard.jpg` | Fresh flowers at the florist's (Unsplash), Ksenia Makagonova, CC0 1.0, https://commons.wikimedia.org/wiki/File:Fresh_flowers_at_the_florist%27s_(Unsplash).jpg |
| `gallery/workbench.jpg` | Table at the florist's (Unsplash), rawpixel.com, CC0 1.0, https://commons.wikimedia.org/wiki/File:Table_at_the_florist%27s_(Unsplash).jpg |
| `gallery/wrapped-on-linen.jpg` | Pink carnation bouquets (Unsplash), Lizzie, CC0 1.0, https://commons.wikimedia.org/wiki/File:Pink_carnation_bouquets_(Unsplash).jpg |
| `occasions/wedding.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/new-home.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/graduation.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/new-baby.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/get-well-soon.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/thank-you.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/sympathy.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `occasions/just-because.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-20, from the occasion prompts in `design/photo-brief.md` |
| `about/intro.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |
| `about/journey-source.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |
| `about/journey-arrange.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |
| `about/journey-fresh.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |
| `about/journey-deliver.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |
| `contact/intro.jpg` | Generated with Google Gemini (image generation) by the store owner, 2026-11-25 |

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
