# Contract: Routes, Query String and Form Fields

**Feature**: `010-product-extras` | Extends `specs/005-shop-discovery/contracts/routes.md` and
`specs/008-admin-panel/contracts/routes.md`.

## Listing pages

| Route | Rendering | Change |
|---|---|---|
| `/{locale}/shop` | dynamic (unchanged) | + `sort`, `page` |
| `/{locale}/shop/{categorySlug}` | dynamic (unchanged) | + `sort`, `page` |
| `/{locale}/shop?q=…` (search) | dynamic (unchanged) | + `sort`, `page` |
| `/{locale}/occasions/{occasionSlug}` | **was prerendered (`revalidate = 300`), now dynamic** | + `sort`, `page`; reads the cached shop catalog (R10) |

None of these routes gets a `loading.tsx` (004 R15). Links into them keep `PendingLinkIndicator`.

### Query string

The canonical order is `q, occasion…, color…, min, max, sort, page`. Values left at their default
are omitted.

| Param | Values | Default (omitted) | Invalid value |
|---|---|---|---|
| `sort` | `price-asc`, `price-desc`, `newest`, `popular` | `recommended` | ignored → `recommended`, no error (FR-005) |
| `page` | whole number 2–9999 (Latin or Arabic-Indic digits) | `1` | ignored → page 1, no redirect (FR-010) |

The existing params (`q`, `occasion`, `color`, `min`, `max`) are unchanged on shop pages. On
occasion pages they are ignored.

### Responses

| Situation | Response |
|---|---|
| `page` ≤ last page | 200, that page |
| `page` > last page (and there is at least 1 match) | **307** to the same address with `page` = last page (omitted if the last page is 1) |
| No matches | 200, the existing empty or no-results state; `page` is ignored |
| Unknown category or occasion slug | 404 (unchanged) |

### Metadata

| View | Robots | Canonical |
|---|---|---|
| Plain path (no filters, default sort, page 1) | indexable (unchanged) | none (unchanged) |
| Any filter or search, **or** `sort` ≠ default, **or** `page` ≥ 2 | `noindex, follow` | the plain path in the same locale (`/shop`, `/shop/{category}`, `/occasions/{slug}`) |

hreflang alternates stay as they are: plain paths, built by `buildPageMetadata`.

### What each link keeps

The rules are in research R11. In short:
- Filters, chips, "Clear all", category links and sort changes keep the sort (or set the new one)
  and **drop `page`**.
- Page links keep everything and change `page`.
- The language switch keeps every param.
- The header search starts fresh.

Page links end in `#results`.

## Product page

`/{locale}/products/{productSlug}` stays prerendered (`revalidate = 300`) with no route change.
The gallery's slides carry `id="photo-{n}"` (1-based), and the thumbnails link to `#photo-{n}`
(R4). These fragments are not used for state: opening a link with `#photo-3` only scrolls the
strip.

## Admin product form (`/admin/products/new`, `/admin/products/{id}`)

New form fields, posted with the existing product form to the existing create and update Server
Actions:

| Field | Type | Meaning |
|---|---|---|
| `mainPhoto` | radio, value = submitted row index (`"0"`…`"7"`) | the photo to become main (moves to the front) |
| `hoverPhoto` | radio, value = submitted row index | the hover photo |

The existing fields are unchanged: `photos[n].imageId|fileId`, `photos[n].altEn|altAr`,
`photos[n].position` (no-JS), `photos[n].remove` (no-JS) and `version`.

### Server rules

These are `arrangePhotos` (research R2). Nothing here produces an error.

1. Removed rows are dropped, then the rest are sorted by typed position (stable).
2. If `mainPhoto` names a kept row, that row moves to position 1. Otherwise the first row is
   main.
3. If `hoverPhoto` names a kept row other than the main photo, that row is the hover. Otherwise
   the first row after the main photo is.
4. Rows are written as `position = index + 1`, with `isHover` on exactly one.

The rest is unchanged:
- Authorization: `authorizeAdminAction` first.
- Stale saves (`version`) are refused.
- Photo count errors (`photoCount`) and unavailable photos (`photoUnavailable`) are as before.
- After the save, `revalidateCatalog()` runs (so the cards update) and a log entry records ids
  only.

### Upload action

`uploadProductPhotoAction` is unchanged: one file per call. The browser caps how many files it
sends at once (research R3). The server's existing pending-upload limit
(`MAX_PENDING_UPLOADS = 40`) still applies.

## Caching

| Read | Cache | Invalidated by |
|---|---|---|
| `getShopCatalog(scope)` | 300 s, tag `catalog` (unchanged; rows gain `createdAtMs` and `images[].isHover`) | every admin catalog write (`revalidateCatalog`) |
| `getShopOccasions()` | 300 s, tag `catalog` (unchanged; now also used by occasion pages) | same |
| `getPopularity()` | **3600 s, tag `popularity`** (new) | `updateTag("popularity")` after placing an order and after an admin status change; otherwise time (FR-004 allows up to an hour of lag) |

## Logging

There are no new log events. The existing admin product save log (ids only) covers role changes.
