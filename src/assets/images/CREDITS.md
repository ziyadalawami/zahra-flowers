# Image credits

Placeholder photos, to be replaced by the store's own photography. Every image here shows only
flowers, plants, or still life: no people, hands, or faces, and no religious themes
(constitution Principle VII). Each was checked by eye before it was added.

## Stand-ins until the studio set arrives (`hero/`, `studio/`, `occasions/`)

The site is being moved to one consistent studio photo set (brief: `design/photo-brief.md`,
processed by `npm run photos:prepare`). Until each photo arrives, its file holds a **stand-in**:
a crop of one of the CC0 photos listed in this file, so no new source is involved. The alt text
in the messages already describes the final studio photo, so replace the stand-ins before
launch.

| File | Stand-in cropped from |
|------|-----------------------|
| `hero/studio-morning.jpg` | Flower market buckets, Alisa Anton (Unsplash), CC0 1.0, https://commons.wikimedia.org/wiki/File:Flower_market_buckets_(Unsplash).jpg (its wrapping paper shows a wholesaler's printed name) |
| `hero/wrapped-bouquet.jpg` | Flowers and rowan berries, Kelly Jean (Unsplash), CC0 1.0, https://commons.wikimedia.org/wiki/File:Flowers_and_rowan_berries_(Unsplash).jpg |
| `hero/wedding-table.jpg` | Supple pink peonies, Kristine Weilert (Unsplash), CC0 1.0, https://commons.wikimedia.org/wiki/File:Supple_pink_peonies_(Unsplash).jpg |
| `hero/ready-to-deliver.jpg` | Pergine Valsugana hydrangeas, Simone Dalmeri (Unsplash), CC0 1.0, https://commons.wikimedia.org/wiki/File:Pergine_Valsugana,_Italy_(Unsplash_qVjIBN1P-co).jpg |
| `studio/note-band.jpg` | Botanicals, Annie Spratt (Unsplash), CC0 1.0, https://commons.wikimedia.org/wiki/File:Botanicals_(Unsplash).jpg |
| `studio/story-bench.jpg` | `vintage-rose-garden-2.jpg` (see the product table) |
| `studio/step-pick.jpg` | `ranunculus-stems-1.jpg` |
| `studio/step-arrange.jpg` | `blush-rose-posy-2.jpg` |
| `studio/step-wrap.jpg` | `ranunculus-harvest-basket-1.jpg` |
| `studio/step-deliver.jpg` | `keepsake-flower-box-1.jpg` |
| `occasions/wedding.jpg` | `vintage-rose-garden-1.jpg` |
| `occasions/new-home.jpg` | `evergreen-desk-plant-1.jpg` |
| `occasions/graduation.jpg` | `sunset-tulips-1.jpg` |
| `occasions/new-baby.jpg` | `ranunculus-stems-2.jpg` |
| `occasions/get-well-soon.jpg` | `tulip-carnival-1.jpg` |
| `occasions/thank-you.jpg` | `crimson-bloom-basket-1.jpg` |
| `occasions/sympathy.jpg` | `blush-rose-posy-1.jpg` |
| `occasions/just-because.jpg` | `coral-garden-rose-1.jpg` |

When a studio photo replaces a stand-in, replace its row with the photo's real source (for
AI-generated images: the tool and the date).

## Product photos (`public/images/products/`)

Placeholder photos for the sample products (specs/004-product-catalog FR-041, FR-046), to be
replaced by the store's own photography. They live under `public/` because product rows in the
database point at them by path. All are public-domain dedications (CC0 1.0) downloaded from
Wikimedia Commons on 2026-11-16. Each was checked by eye: no people, hands, or faces, and no
religious themes.

How they were prepared: cropped to 4:5 and resized to 1600 x 2000 px (JPEG, quality 80, metadata
removed), with no colour grading. For every product, photo 1 is the main crop and **photo 2 is a
closer view cut from the same original**, so both always show the same arrangement.

"Falls short of" lists where a photo misses constitution Principle VII's style rules (one
consistent style; bouquets in flat-lay). Replace those first.

| Files | Subject | Author | License | Source | Falls short of |
|-------|---------|--------|---------|--------|----------------|
| `tulip-carnival-1.jpg`, `tulip-carnival-2.jpg` | Mixed tulips from above | Gábor Juhász juhg | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Tulip-bouquet-vienna_(Unsplash).jpg | Bouquet is bunched upright and shot from above, not laid flat |
| `vintage-rose-garden-1.jpg`, `vintage-rose-garden-2.jpg` | Cream, mauve and blush roses from above | Jez Timms jeztimms | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Pastel_rose_bouquet_(Unsplash).jpg | Bouquet is shot from above but not laid flat; muted vintage grade |
| `blush-rose-posy-1.jpg`, `blush-rose-posy-2.jpg` | Pale pink roses with silver leaves | O.C. Gonzalez ocvisual | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Pink_Bouquet_(Unsplash).jpg | Not laid flat. Style: dark background, unlike the lighter photos in the set |
| `sunset-tulips-1.jpg`, `sunset-tulips-2.jpg` | Orange and plum tulips lying flat | Brigitte Tohm brigittetohm | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Tulips_from_a_lover_(Unsplash).jpg | None for the main photo; cropped from a wider flat-lay |
| `coral-garden-rose-1.jpg`, `coral-garden-rose-2.jpg` | Single coral rose from above | Alex Blăjan alexb | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Romantic_Rose_(Unsplash).jpg | Style: dark background, unlike the lighter photos in the set |
| `flame-tulip-1.jpg`, `flame-tulip-2.jpg` | Single orange tulip | Jeremy Bishop tidesinourveins | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Orange_tulip_on_black_(Unsplash).jpg | Style: dark background, unlike the lighter photos in the set |
| `ranunculus-stems-1.jpg`, `ranunculus-stems-2.jpg` | Cream and plum ranunculus stems | Anette Grolle lebenslustiger | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Ready_to_bloom_(Unsplash).jpg | Style: grey studio wall, side view |
| `zebra-haworthia-pot-1.jpg`, `zebra-haworthia-pot-2.jpg` | Zebra haworthia in a terracotta pot | Noom Peerapong imnoom | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Potted_Succulents_(Unsplash).jpg | Style: outdoor setting with other pots in view |
| `evergreen-desk-plant-1.jpg`, `evergreen-desk-plant-2.jpg` | Small green plant in a clay pot from above | Peter Žagar ortodummie | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Green_House_Plant_(Unsplash).jpg | None |
| `blooming-pincushion-cactus-1.jpg`, `blooming-pincushion-cactus-2.jpg` | Flowering cactus in a white pot from above | Tina Floersch tfloersch | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Colorful_House_Plants_(Unsplash).jpg | Cropped tightly from a two-plant photo; slightly soft |
| `keepsake-flower-box-1.jpg`, `keepsake-flower-box-2.jpg` | Black gift box with wooden flowers and a candle | Sindugab | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Decorative_candle_and_flowers.jpg | Wooden craft flowers, not fresh ones; hard daylight; lower resolution (1920 px source) |
| `ranunculus-harvest-basket-1.jpg`, `ranunculus-harvest-basket-2.jpg` | Pink and white ranunculus on a wooden basket | Alisa Anton alisaanton | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Rural_bouquet_(Unsplash).jpg | A basket, not a box; outdoor brick background |
| `crimson-bloom-basket-1.jpg`, `crimson-bloom-basket-2.jpg` | Crimson flowers in a straw basket | Ina Soulis ina_soulis | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Minimal_red_flower_basket_(Unsplash).jpg | A basket, not a box; flowers may be artificial |

The set as a whole does not share one style: backgrounds range from white to near-black and the
photos come from thirteen different photographers.

When adding an image, add a row here with its source and license.
