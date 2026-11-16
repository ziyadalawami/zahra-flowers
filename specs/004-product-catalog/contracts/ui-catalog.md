# UI Contract: Shop, Product Card, Product Page

Components live in `src/components/catalog/`. All are Server Components unless marked
"client". All text comes from the message files or, for product data, from the database through
`localize.ts`. Only logical direction utilities are used.

## Shop page (`/shop`, `/shop/{categorySlug}`)

```text
h1  Shop | {category name}
nav (aria-label = shop.categoriesLabel)
  All · Bouquets · Single flowers · Plants · Gift boxes
ul  product grid
```

### `CategoryNav`

- A `<nav>` with a translated `aria-label`, containing a wrapping row of `Link`s (never a
  sideways-scrolling strip; FR-008).
- Order: "all" (`shop.allProducts`), then categories by `position`.
- The current choice has `aria-current="page"` and a visible underline or filled style, so it
  does not rely on colour alone (FR-005).
- Each link is at least 44 px tall and uses the `label-caps` style.

### `ProductGrid`

- A `<ul>`; 2 columns from 360 px, 3 from `sm`, 4 from `lg`.
- Empty catalog: `shop.empty`. Empty category: `shop.emptyCategory` plus a link to `/shop`
  (`shop.backToAll`) (FR-009).

### `ProductCard`

| Part | Contract |
|------|----------|
| Root | One `Link` to `/products/{slug}` wrapping the whole card, with class `group` (FR-010) |
| Photo box | Fixed 4:5 ratio, `bg-muted`, `overflow-hidden`, `rounded-sm` |
| Main photo | `next/image`, `fill`, `object-cover`, translated `alt`, `sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"` |
| Hover photo | Stacked over the main photo, `alt=""` and `aria-hidden` (decorative duplicate), lazy; hidden unless `@media (hover: hover)`; `opacity-0` → `opacity-100` on `group-hover` and `group-focus-visible`; 200 ms; no transition under reduced motion (FR-011 to FR-013) |
| Name | `font-display`, wraps with `break-words` |
| Price | `<Price>` |
| Focus | Visible theme focus ring on the link |

Props: `product: ProductCardView`, `eager?: boolean` (true for the first two cards).

### `Price`

`<Price amountMinor={number} />` renders the amount in the store currency, formatted for the
current locale with Western digits. It is the only component that renders a price (FR-029).

## Product page (`/products/{productSlug}`)

```text
link   ← {category name}            (to /shop/{categorySlug}; arrow mirrors in RTL)
grid   lg: two columns; phone: stacked, gallery first
  ProductGallery
  div
    h1   name
    Price
    AddToCartButton
    description paragraphs
section FlowerInfo (h2)
```

The page leaves the gallery in its own column and the flower info as the last full-width
section, so a media gallery and a reviews area can be added later without rearranging it
(constitution Principle V). No placeholder for either is rendered.

### `ProductGallery` (client)

- Large photo in a 4:5 box; the first photo is server-rendered and loaded with high priority.
- Thumbnails: a `<ul>` of `<button>`s, each with `aria-label` = `product.gallery.showPhoto`
  (`{number}`, `{total}`) and `aria-current="true"` on the selected one. At least 44 px.
- A visually hidden `role="status"` region announces `product.gallery.position` when the
  selection changes (FR-017).
- Works with touch, mouse, and keyboard (Tab to a thumbnail, Enter or Space to select).

### `AddToCartButton` (client)

- `Button` (default variant, `lg`), label `product.addToCart`.
- On press: shows `product.addToCartUnavailable` in a `role="status"` line under the button. It
  stays visible. Nothing else happens: no request, no storage, no cart change (FR-019).

### `FlowerInfo`

A section with heading `flowerInfo.title` and a `<dl>` with four entries, always in this order
(FR-027):

| Term (label key) | Value |
|------------------|-------|
| `flowerInfo.scentLabel` | `flowerInfo.scent.{none,light,medium,strong}`, with three decorative dots (`aria-hidden`; none 0 filled, light 1, medium 2, strong 3) |
| `flowerInfo.meaningLabel` | Meaning text |
| `flowerInfo.careLabel` | `<ul>` of tips |
| `flowerInfo.lifespanLabel` | `flowerInfo.lifespan.single.*` or `flowerInfo.lifespan.range.*` |

Each entry has a Lucide line icon at `strokeWidth={1.25}` (`aria-hidden`). Two columns from
`sm`, one on phones.

## Loading and errors

| State | UI |
|-------|----|
| Loading | No skeleton: pages are prerendered and arrive complete (research R15, revised) |
| Error | Existing translated error page with "retry" |
| Not found | Existing translated 404 page with a link to the shop |

## Style guide

`/style-guide` gains a "Product card" sample and a "Flower info" sample (static sample data,
no database read), so both can be checked in English and Arabic.

## Translation keys added (both `en.json` and `ar.json`)

- `shop.*`: `categoriesLabel`, `allProducts`, `categoryDescription` (`{category}`), `empty`,
  `emptyCategory`, `backToAll`. `shop.body` (the placeholder text) is removed.
- `product.*`: `addToCart`, `addToCartUnavailable`, `backToCategory` (`{category}`),
  `gallery.label`, `gallery.showPhoto`, `gallery.position`, `descriptionHeading`.
- `flowerInfo.*`: `title`, `scentLabel`, `scent.{none,light,medium,strong}`, `meaningLabel`,
  `careLabel`, `lifespanLabel`, `lifespan.single.{day,week,month,year}`,
  `lifespan.range.{day,week,month,year}`.
- `styleGuide.*`: headings for the two new samples.
