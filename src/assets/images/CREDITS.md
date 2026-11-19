# Image credits

Placeholder photos, to be replaced by the store's own photography. Every image follows
constitution Principle VII: people may appear, from hands to full bodies, but never facial
details, and there are no religious themes. Each was checked by eye before it was added.

## Hero, gallery and occasion photos (`hero/`, `gallery/`, `occasions/`)

Real-life photos (design polish 2026-11-19), cropped and resized by `npm run photos:prepare`
(originals in `design/photos-raw/`, brief: `design/photo-brief.md`). Each shows flowers or a
still life only, with no people, hands or faces, and no readable brand names.

| File | Source |
|------|--------|
| `hero/studio-morning.jpg` | Flower market buckets, Alisa Anton, CC0 1.0, https://commons.wikimedia.org/wiki/File:Flower_market_buckets_(Unsplash).jpg (its wrapping paper shows a wholesaler's printed name) |
| `hero/flower-shop.jpg` | Tulips in the flowermarket (Unsplash), Bianka Csenki, CC0 1.0, https://commons.wikimedia.org/wiki/File:Tulips_in_the_flowermarket_(Unsplash).jpg |
| `hero/wrapped-bouquet.jpg` | Tulips at an Amsterdam flower market (Unsplash), Alice Achterhof, CC0 1.0, https://commons.wikimedia.org/wiki/File:Tulips_at_an_Amsterdam_flower_market_(Unsplash).jpg |
| `gallery/market-stall.jpg` | Mother's Day flower sale (Unsplash), Erol Ahmed, CC0 1.0, https://commons.wikimedia.org/wiki/File:Mother%27s_Day_flower_sale_(Unsplash).jpg |
| `gallery/rose-basket.jpg` | Roman Kraft 2016 (Unsplash), Roman Kraft, CC0 1.0, https://commons.wikimedia.org/wiki/File:Roman_Kraft_2016_(Unsplash).jpg |
| `gallery/chalkboard.jpg` | Fresh flowers at the florist's (Unsplash), Ksenia Makagonova, CC0 1.0, https://commons.wikimedia.org/wiki/File:Fresh_flowers_at_the_florist%27s_(Unsplash).jpg |
| `gallery/workbench.jpg` | Table at the florist's (Unsplash), rawpixel.com, CC0 1.0, https://commons.wikimedia.org/wiki/File:Table_at_the_florist%27s_(Unsplash).jpg |
| `gallery/wrapped-on-linen.jpg` | Pink carnation bouquets (Unsplash), Lizzie, CC0 1.0, https://commons.wikimedia.org/wiki/File:Pink_carnation_bouquets_(Unsplash).jpg |
| `occasions/wedding.jpg` | Rawpixel.com 2017-04-27 (Unsplash FWOGqSKq Cs), rawpixel.com, CC0 1.0, https://commons.wikimedia.org/wiki/File:Rawpixel.com_2017-04-27_(Unsplash_FWOGqSKq_Cs).jpg |
| `occasions/new-home.jpg` | Roses (Unsplash PwWkzeJeJZE), Julia Janeta, CC0 1.0, https://commons.wikimedia.org/wiki/File:Roses_(Unsplash_PwWkzeJeJZE).jpg |
| `occasions/graduation.jpg` | Flower Vase (Unsplash), Math, CC0 1.0, https://commons.wikimedia.org/wiki/File:Flower_Vase_(Unsplash).jpg |
| `occasions/new-baby.jpg` | Ina Soulis 2017-03-23 (Unsplash), Ina Soulis, CC0 1.0, https://commons.wikimedia.org/wiki/File:Ina_Soulis_2017-03-23_(Unsplash).jpg |
| `occasions/get-well-soon.jpg` | Annie Spratt 2016-05-06 (Unsplash), Annie Spratt, CC0 1.0, https://commons.wikimedia.org/wiki/File:Annie_Spratt_2016-05-06_(Unsplash).jpg |
| `occasions/thank-you.jpg` | Flowers 1 (Unsplash), Alexandra Gorn, CC0 1.0, https://commons.wikimedia.org/wiki/File:Flowers_1_(Unsplash).jpg (cropped by hand in `scripts/prepare-photos.ts` to leave out a desk calendar and a cosmetics jar with a brand name) |
| `occasions/sympathy.jpg` | White peace (Unsplash), Hisu lee, CC0 1.0, https://commons.wikimedia.org/wiki/File:White_peace_(Unsplash).jpg |
| `occasions/just-because.jpg` | Diverse flower vase (Unsplash), Annie Spratt, CC0 1.0, https://commons.wikimedia.org/wiki/File:Diverse_flower_vase_(Unsplash).jpg |

When a photo is replaced, replace its row with the new source (for AI-generated images: the
tool and the date).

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
