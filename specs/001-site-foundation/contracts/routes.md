# Contract: Routes & Locale Handling

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-13

Public URL behaviour of the site. The e2e tests assert this table.

## Pages

`{locale}` ∈ `en`, `ar`.

| Path | Page | Status | Spec |
|------|------|--------|------|
| `/{locale}` | Home placeholder | 200 | FR-006 |
| `/{locale}/shop` | Shop placeholder | 200 | FR-006 |
| `/{locale}/about` | About placeholder | 200 | FR-006 |
| `/{locale}/contact` | Contact placeholder | 200 | FR-006 |
| `/{locale}/cart` | Cart "coming soon" | 200 | FR-005 |
| `/{locale}/login` | Login "coming soon" | 200 | FR-005 |
| `/{locale}/<anything else>` | Localized not-found page | **404** | FR-008 |

Every page above, including the 404 page, renders:

- `<html lang="{locale}" dir="{ltr|rtl}">` (FR-014, FR-016)
- the shared header and footer (FR-001)
- `<title>`: `{page title} | {storeName}` in the active language (FR-007)
- `<link rel="alternate" hreflang="en|ar">` pointing to the equivalent page (200 pages only)

## Redirects (addresses without a locale prefix)

`R` = the remembered locale from the `NEXT_LOCALE` cookie if it is valid; otherwise `en`.
`Accept-Language` is ignored.

| Request | Response | Spec |
|---------|----------|------|
| `/` | redirect → `/{R}` | FR-013 |
| `/shop`, `/about`, `/contact`, `/cart`, `/login` | redirect → `/{R}/<same path>` | Q3 / FR-013 |
| `/fr/shop` (unsupported code) | redirect → `/{R}/fr/shop` → **404** localized not-found | Q3 / FR-013 |
| `/unknown` | redirect → `/{R}/unknown` → **404** | FR-008 |

Redirects are temporary (307), because their target depends on the visitor.

Excluded from locale handling: `/_next/*`, `/_vercel/*`, and any path containing a file extension
(e.g. `/favicon.ico`).

## Language switch

| Action | Result |
|--------|--------|
| On `/{a}/{path}`, the visitor activates the language switch | Navigates to `/{b}/{path}` (b = the other locale); sets `NEXT_LOCALE=b`, max-age 1 year |
| On the 404 page `/{a}/{unknown}` | Navigates to `/{b}/{unknown}` (still 404, in the other language) |
