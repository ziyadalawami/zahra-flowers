# Contract: UI Components, Message Keys and Accessibility

**Feature**: `010-product-extras` | Extends `specs/005-shop-discovery/contracts/ui-discovery.md`
and `specs/008-admin-panel/contracts/ui-admin.md`.

## Components

### New

| Component | File | Kind | Props (summary) | Notes |
|---|---|---|---|---|
| `ListingSort` | `src/components/catalog/listing-sort.tsx` | client | `query: ShopQuery`, `basePath`, `idPrefix` | GET form, native `<select name="sort">`, hidden filter fields, "Apply" hidden after hydration. With JavaScript, `onChange` pushes inside `useShopTransition` (R12). |
| `ListingSummary` | `src/components/catalog/listing-summary.tsx` | server | `window: PageWindow`, `active: boolean` | `role="status"`, the page's only count. "Showing {start}–{end} of {total}" when there is more than one page; otherwise the existing `filters.resultCount` text when a search or filter is active (as today); otherwise empty. Numbers go through the formatter. |
| `ListingPagination` | `src/components/catalog/listing-pagination.tsx` | server | `basePath`, `query: ShopQuery`, `window: PageWindow` | `<nav aria-label>` with previous, numbers and gaps from `pageItems`, and next. Links go to `{basePath}{query}&page=n#results`. Renders nothing when `pageCount <= 1` (R9). |
| `ListingResultsBar` | `src/components/catalog/listing-results-bar.tsx` | server | `summary`, `sort` slots | The row above the grid: summary at the start, sort at the end. They wrap onto two rows below `sm`. |

### Changed

| Component | Change |
|---|---|
| `ShopView` | Takes `window`. Renders `ListingResultsBar` (summary + sort) above the grid, and `ListingPagination` below it. The results region gets `id="results"` and `tabIndex={-1}`. |
| `ActiveFilters` | "Clear all" keeps the sort (R11). Its count line moves to `ListingSummary` (the `resultCount` prop is removed), so the page shows one count. |
| `ShopFilters` | Hidden `sort` field; `queryFrom` copies `query.sort` (R11). |
| `MobileFilters` | Unchanged API. Its draft already carries `sort` because it starts from `query`. The count stays over `facets`. |
| `OccasionPage` (route) | Wraps the results in `ShopResultsShell`; renders `ListingResultsBar` (no filters), the grid and `ListingPagination`. |
| `ProductGallery` | Rebuilt as a scroll-snap strip with anchor thumbnails, previous/next buttons and an observer for the current photo (R4). Same props (`images: ImageView[]`). |
| `ProductCard` | Unchanged markup. `hoverImage` now comes from the `isHover` photo (data-model §3). |
| `PhotoManager` | Each card shows "Main"/"Hover" badges from state, not from its index. It adds `mainPhoto` and `hoverPhoto` radio groups (visible with and without JavaScript), the hover fallback preview and announcement, and the multi-file cap with a summary line (R3). `PhotoItemInput` gains `isHover?: boolean`. |

All new controls use theme tokens and the `label-caps` button style, with no hard-coded colors.
Native `<select>` and radios are styled like the existing native checkboxes and radios
(`accent-primary`, `min-h-11`) (see the plan's Complexity Tracking).

## Layout

- **Phones (from 360 px)**: the results bar has two rows. The "Filters" button and the sort sit
  side by side; the summary is underneath. The page links have previous and next on one row, and
  the numbers centred on the next row. Every target is at least 44 × 44 px.
- **`sm` and up**: the results bar is one row (summary at the start, sort at the end), and the
  page links are one centred row.
- **Gallery**:
  - Phones: the full-width strip, with thumbnails in a row below it (scrollable sideways when
    there are more than 5). The previous/next buttons sit over the photo's edges, 44 px,
    `bg-card/80`.
  - `lg` and up: the same layout in the left column.
  - The buttons are hidden while JavaScript is off (rendered only after hydration).
- **RTL**: logical classes only. The chevrons use `rtl:-scale-x-100`. "Previous" is always on the
  start side, so it is on the right in Arabic.

## Message keys (both `messages/en.json` and `messages/ar.json`)

| Key | English |
|---|---|
| `listing.sort.label` | Sort by |
| `listing.sort.apply` | Sort |
| `listing.sort.options.recommended` | Recommended |
| `listing.sort.options.priceAsc` | Price: low to high |
| `listing.sort.options.priceDesc` | Price: high to low |
| `listing.sort.options.newest` | Newest |
| `listing.sort.options.popular` | Most popular |
| `listing.summary.range` | Showing {start}–{end} of {total} |
| `listing.pagination.label` | Pages |
| `listing.pagination.previous` | Previous page |
| `listing.pagination.next` | Next page |
| `listing.pagination.page` | Page {page} |
| `listing.pagination.current` | Page {page}, current page |
| `product.gallery.previous` | Previous photo |
| `product.gallery.next` | Next photo |
| `product.gallery.strip` | Product photos, swipe or use the arrow keys |
| `admin.photos.mainChoice` | Use photo {n} as the main photo |
| `admin.photos.hoverChoice` | Use photo {n} as the hover photo |
| `admin.photos.rolesLegend` | Main and hover photos |
| `admin.photos.hoverMoved` | Photo {n} is now the hover photo. |
| `admin.photos.skipped` | {count, plural, one {# photo was not added} other {# photos were not added}}: a product can have at most {max}. |
| `admin.photos.countHint` (**changed**) | {min}–{max} photos. The main photo comes first and shows on cards; choose another photo to show on hover. Photos are cropped to 4:5. |

Translation keys are camelCase (`priceAsc`, `priceDesc`). `listing-sort.tsx` maps each URL value
to its key with a fixed `Record<ShopSort, MessageKey>`. Message keys never contain hyphens.

`product.gallery.showPhoto` and `product.gallery.position` are kept: the thumbnail link label and
the announcement.

## Accessibility checks (e2e with axe, both locales)

1. The sort `<select>` has a visible `<label>`, and its options are translated. Without
   JavaScript, the "Sort" button submits the form. With JavaScript, a change keeps focus on the
   select and marks the results `aria-busy` while loading.
2. The pagination `<nav>` has a translated name. The current page has `aria-current="page"`, and
   the gaps are `aria-hidden` text. Previous and next are links with text, not just icons.
3. After paging, the summary (`role="status"`) is announced, and the view starts at the results'
   top.
4. The gallery strip is focusable, with a translated name, and ArrowLeft/ArrowRight change the
   photo (mirrored in RTL). Every thumbnail link has a name ("Show photo 2 of 5"), and the
   current one has `aria-current="true"`. Photo changes made by the visitor are announced.
   Previous and next are `disabled` at the ends.
5. Gallery slides that are not the current photo stay in the accessibility tree with their alt
   text. They are not `inert` and are reachable by swiping. Only the hero slider makes slides
   `inert`, because its slides carry links.
6. Admin: each radio has a label naming the photo number. Each group is a `fieldset` with a
   legend (visually hidden on the cards, shown in the no-JS layout). Moving a card keeps focus on
   the control that moved it. Hover changes are announced politely.
7. `prefers-reduced-motion`: the gallery jumps instead of scrolling smoothly. There is no other
   new motion. Transitions stay at 150–200 ms.
