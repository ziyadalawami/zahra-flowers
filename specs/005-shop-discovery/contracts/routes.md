# Contract: Routes

Extends [004 contracts/routes.md](../../004-product-catalog/contracts/routes.md). Every path takes
the `/en` or `/ar` prefix. "Prerendered" means built at build time and refreshed every 300 seconds
(004 R6). "Dynamic" means rendered per request from cached catalog data (research R1).

| Path | Rendering | Content | Status |
|------|-----------|---------|--------|
| `/` | prerendered | hero slider, featured products (left out if none), occasion tiles | 200 |
| `/occasions` | prerendered | large flower photo banner, heading, intro, eight occasion tiles | 200 |
| `/occasions/{occasionSlug}` | prerendered (`generateStaticParams`) | large photo of its first product (or the banner), occasion heading, description, product grid or empty message | 200; 404 for a malformed or unknown slug |
| `/shop` | **dynamic** (was prerendered) | category links, filters, results | 200 |
| `/shop/{categorySlug}` | **dynamic** (was prerendered) | as `/shop`, category fixed by the path | 200; 404 for an unknown category |
| `/products/{productSlug}` | unchanged | — | unchanged |

No `loading.tsx` is added under `/shop`, `/occasions` or `/products` (004 R15).

## Shop query string (research R3)

| Parameter | Repeatable | Values | Invalid value |
|-----------|-----------|--------|---------------|
| `q` | no | any text; trimmed, then cut to 100 characters | — |
| `occasion` | yes | an occasion slug | dropped |
| `color` | yes | `white`, `pink`, `red`, `orange`, `yellow`, `purple`, `blue`, `green` | dropped |
| `min`, `max` | no | 1–7 digits, Latin or Arabic-Indic; whole major units | ignored, field hint shown |

Any other parameter is ignored. Unknown values never cause an error page (FR-028).

**Canonical form** (written by `toSearchParams`): the parameters in the order `q`, `occasion`,
`color`, `min`, `max`. Occasions and colors appear in their display order, without duplicates.
Empty values are left out. Example:

```text
/en/shop/bouquets?q=rose&occasion=anniversary&occasion=sympathy&color=pink&min=40&max=120
```

**Header search** submits `GET /{locale}/shop?q=…`, which always means all categories and no
other filters (FR-011).

## Metadata

| Path | Title | Robots | Canonical | Hreflang |
|------|-------|--------|-----------|----------|
| `/occasions` | `occasions.title` | index | — | both locales |
| `/occasions/{slug}` | occasion name | index | — | both locales, same slug |
| `/shop`, `/shop/{slug}` with no active query | as in 004 | index | — | both locales |
| `/shop`, `/shop/{slug}` with an active query | as in 004 | `noindex, follow` | the same path without the query | both locales, without the query |

## Navigation

`NAV_ITEMS` becomes Home, Shop, **Occasions** (`/occasions`, `labelKey: "occasions"`), About,
Contact. "Occasions" is current on `/occasions` and on every page below it (the existing
`isUnder` prefix rule). The mobile menu reads the same list.

## Language switch

The switch keeps the query string, so `/en/shop?color=pink` switches to `/ar/shop?color=pink`
(research R10). Occasion and product slugs are shared by both languages, so the path carries over
unchanged.
