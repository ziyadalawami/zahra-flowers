# Contract: UI Components

New and changed components, their props, and the behavior tests rely on. Visible text comes from
the message keys listed under "Message keys" below, never from literals. All layout uses logical
utilities. Tests select elements through the `data-slot` attributes named here.

## Shared logic (pure, unit-tested)

| Module | Exports |
|--------|---------|
| `src/lib/catalog/search-text.ts` | `normalizeSearchText(text): string` |
| `src/lib/catalog/shop-query.ts` | `parseShopQuery(params)`, `toSearchParams(query)`, `matchesShopQuery(facets, query, currency)`, `isActive(query)`, `countActive(query)`, `toFacets(row)`, `EMPTY_QUERY` |
| `src/lib/catalog/colors.ts` | `PRODUCT_COLORS` (ordered `{ key, swatch }[]`), `ColorKey`, `isColorKey` |
| `src/lib/catalog/occasions.ts` | `OCCASION_SLUGS` (ordered tuple), `OccasionSlug`, `isOccasionSlug` |
| `src/lib/money.ts` | adds `majorToMinor(amountMajor, currency)` |
| `src/lib/catalog/price-input.ts` | `parseWholeAmount(raw): { value: number } \| { invalid: true } \| null` |

## Occasions

### `OccasionTile` (server), `data-slot="occasion-tile"`

Props: `{ occasion: OccasionView }`. The whole tile is one link to `/occasions/{slug}`. It shows
the illustration (`aria-hidden`) above the name, with a card background and a hover or focus lift
(150–200 ms). The link's accessible name is the occasion name.

### `OccasionGrid` (server), `data-slot="occasion-grid"`

Props: `{ occasions: OccasionView[], headingLevel? }`. Two columns from 360 px and four from `lg`.
Used by the overview page and the home page.

### `OccasionIllustration` (server)

Props: `{ slug: OccasionSlug, className? }`. Looks the drawing up in `OCCASION_ILLUSTRATIONS`.
Every drawing must exist for each slug in `OCCASION_SLUGS` (type-checked by `Record`).

### `OccasionHero` (server), `data-slot="occasion-hero"`

Props: `{ src: StaticImageData | string, alt: string }`. A large `next/image`: full width,
16:9 on phones and 21:8 from `lg`, `priority`, `object-cover`. It opens the overview (the
`hero/dark-bouquet.jpg` banner, alt `occasions.bannerAlt`) and every occasion page (the first
product's main photo with its alt text, or the banner when the occasion is empty). It is the
page's main visual (constitution VII, research R14).

### Occasion page body

Opens with `OccasionHero`, then uses the shared `PageSection` heading block. Below it comes `ProductGrid`, or
`data-slot="occasion-empty"` with `occasions.empty` and a link to the shop.

## Search

### `SearchBox` (client), `data-slot="search-box"`

Props: `{ variant: "inline" | "panel" }`.
- It is a GET `<form>` with an action pointing at the localized `/shop`. After hydration it
  submits through `router.push` in `startTransition` (research R8). It has one input
  `name="q"`: `type="search"`, `maxLength=100`, `enterKeyHint="search"`, `aria-label` set to
  `search.label`, placeholder `search.placeholder`.
- There is a submit button with a magnifier icon and `aria-label` set to `search.submit`. While
  the search is pending, the button shows a spinner and has `aria-busy="true"` (R18).
- The input is prefilled from `q` only on `/shop` paths.
- It sits inside `<Suspense>` in `SiteHeader`, with an identical empty form as the fallback.
- `inline`: shown in the header row at `lg+`.
- `panel`: inside `HeaderSearchToggle`.

### `HeaderSearchToggle` (server markup), `data-slot="search-toggle"`

A `<details>` element shown below `lg`.
- `<summary>` is a 44 px icon button whose accessible name is `search.open`.
- The open content is a full-width row under the header holding `SearchBox variant="panel"`. The
  row's input gets focus when it opens, through a small client effect; without JavaScript, the
  visitor taps the field instead.

## Shop filters

### `ShopView` (changed)

New props:
- `query: ShopQuery`
- `facets: ProductFacets[]`: all products of the current category, unfiltered.
- `resultCount: number`

The category links become `CategoryNav` with `preserveQuery`. Layout:
- `lg+`: a 16rem filter column at the inline start, results beside it.
- Below `lg`: the "Filters" trigger and the summary row above the grid.

### `ShopFilters` (client), `data-slot="shop-filters"`

Props: `{ query, facets, occasions: {slug,name}[], currency, basePath, mode: "instant" | "draft" }`.

A GET `<form action={basePath}>` with:
- a hidden `q` input when `query.qDisplay` is set;
- an occasion fieldset (`legend` set to `filters.occasion`) with one native checkbox per occasion,
  `name="occasion"`;
- a color fieldset (`legend` set to `filters.color`) with one native checkbox per color,
  `name="color"`, each label showing a swatch and the translated name;
- a price fieldset (`legend` set to `filters.price`) with `min` and `max` text inputs (research
  R5), labelled `filters.priceMin` and `filters.priceMax`, and an `aria-describedby` hint
  `filters.priceHint`. When the server reported a problem, the field has `aria-invalid` and shows
  `filters.priceInvalid`;
- `data-slot="filters-apply"`, a submit button labelled `filters.apply`. Visible until hydration;
  in `instant` mode it is hidden after hydration.

Modes:
- `instant` (desktop): each change pushes the new address (R6). Pending state: `aria-busy="true"`
  on `data-slot="shop-results"` and a dimmed grid.
- `draft` (phone sheet): changes update local state only. The footer button
  `data-slot="filters-show"` reads `filters.showCount` with `{count}` from `matchesShopQuery` over
  `facets`.

### `MobileFilters` (client), `data-slot="mobile-filters"`

Before hydration it renders a `<details>`: the `<summary>` is the trigger, and the content is
`ShopFilters` in `instant` mode, whose submit works without scripts. After hydration it renders
the same trigger as a `SheetTrigger`, and `Sheet` content holds `ShopFilters` in `draft` mode.
- The trigger is labelled `filters.open` with a count badge of `countActive(query)`.
- The sheet slides from the inline end and is titled `filters.title`.
- Closing with the close button (`filters.close`), Escape or the overlay throws the draft away.

### `ShopResultsShell` (client), `data-slot="shop-results"`

Props: `{ children }`. It provides the filter pending state through React context; `ShopFilters`
and `MobileFilters` start their transitions through the context, so the server-rendered results
passed in as `children` get `aria-busy` and a dimmed state with a thin progress bar while a
transition is pending. `ShopView` renders the filters and results inside it.

### `PendingLinkIndicator` (client)

Rendered inside a `Link` and reads `useLinkStatus()`. After a 100 ms delay it shows a thin
animated bar under the link text (respects `motion-reduce`). Used in `nav-link.tsx`,
`CategoryNav`, filter chips, "Clear all" and the home "view all" links (research R18).

### `ActiveFilters` (server), `data-slot="active-filters"`

Shown when `isActive(query)`:
- the result count, `filters.resultCount` (plural ICU), in a polite live region;
- one removable chip per active value, each a link to the address without that value, with an
  accessible name from `filters.remove` and `{label}`. The search chip reads `search.chip` with
  `{query}`; the price chip is formatted through `Price`;
- `data-slot="filters-clear"`, a link labelled `filters.clearAll` to `basePath`.

### Empty results

`data-slot="shop-no-results"`:
- When a search is active, it shows `search.noResults` with `{query}`.
- Otherwise it shows `filters.noResults`.
- Both include the "Clear all" link.

The existing `shop-empty` (empty catalog or category) is unchanged.

### `Sheet` (`src/components/ui/sheet.tsx`)

The shadcn sheet on `radix-ui` Dialog. Side `"end"`, mapped to `inset-inline-end`. The close
button's label comes in as a prop, because literal text is a lint error.

## Home page

### `FeaturedProducts` (server), `data-slot="home-featured"`

Props: `{ products: ProductCardView[] }`. Renders nothing when the list is empty. Otherwise it
shows the heading `home.featured.title`, the `ProductGrid`, and a link labelled
`home.featured.viewAll` to `/shop`.

### `ShopByOccasion` (server), `data-slot="home-occasions"`

Props: `{ occasions: OccasionView[] }`. Shows the heading `home.occasions.title`, the
`OccasionGrid`, and a link labelled `home.occasions.viewAll` to `/occasions`.

Order on the page: `HeroSlider`, `FeaturedProducts`, `ShopByOccasion`.

## Message keys (both `en.json` and `ar.json`)

- `nav.occasions`
- `occasions`:
  - `title`, `description`, `intro`, `bannerAlt`
  - `pageDescription` (with `{occasion}`)
  - `empty`, `backToShop`
- `search`:
  - `label`, `placeholder`, `submit`, `open`
  - `chip` (with `{query}`), `noResults` (with `{query}`)
- `filters`:
  - `open`, `title`, `close`, `apply`
  - `showCount` (plural)
  - `occasion`, `color`
  - `price`, `priceMin`, `priceMax`, `priceHint`, `priceInvalid`
  - `resultCount` (plural)
  - `remove` (with `{label}`), `clearAll`, `noResults`
- `catalog.colors.{white,pink,red,orange,yellow,purple,blue,green}`
- `home.featured`: `title` ("Featured bouquets"), `viewAll`
- `home.occasions`: `title`, `viewAll`
- Changed: `home.hero.slides.peoniesGreen.body`, with no birthdays.
